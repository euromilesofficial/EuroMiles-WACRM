/**
 * Dashboard aggregators. Every query is RLS-scoped: the API only ever returns
 * rows the caller is allowed to see, so agents get personal metrics and
 * admins/owners get workspace-wide numbers with the same query shape.
 */
import { supabase } from './supabase';

export type PersonalKpis = {
  tasksOpen: number;
  tasksOverdue: number;
  appointmentsToday: number;
  unreadConversations: number;
  dealsOpen: number;
  dealsWonThisMonth: number;
  dealsWonAmount: number;
};

const startOfToday = () => {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  return d.toISOString();
};
const endOfToday = () => {
  const d = new Date();
  d.setHours(23, 59, 59, 999);
  return d.toISOString();
};
const startOfMonth = () => {
  const d = new Date();
  d.setDate(1);
  d.setHours(0, 0, 0, 0);
  return d.toISOString();
};

export async function fetchPersonalKpis(workspaceId: string, userId: string): Promise<PersonalKpis> {
  const nowIso = new Date().toISOString();

  const [tasksOpen, tasksOverdue, appts, convos, dealsOpen, dealsWon] = await Promise.all([
    supabase
      .from('tasks')
      .select('id', { count: 'exact', head: true })
      .eq('workspace_id', workspaceId)
      .eq('assigned_to', userId)
      .in('status', ['open', 'in_progress']),
    supabase
      .from('tasks')
      .select('id', { count: 'exact', head: true })
      .eq('workspace_id', workspaceId)
      .eq('assigned_to', userId)
      .in('status', ['open', 'in_progress'])
      .lt('due_at', nowIso),
    supabase
      .from('booking_appointments')
      .select('id', { count: 'exact', head: true })
      .eq('workspace_id', workspaceId)
      .gte('start_at', startOfToday())
      .lte('start_at', endOfToday()),
    supabase
      .from('conversations')
      .select('id', { count: 'exact', head: true })
      .eq('workspace_id', workspaceId)
      .gt('unread_count', 0),
    supabase
      .from('deals')
      .select('id', { count: 'exact', head: true })
      .eq('workspace_id', workspaceId)
      .not('status', 'in', '("won","lost")'),
    supabase
      .from('deals')
      .select('amount')
      .eq('workspace_id', workspaceId)
      .eq('status', 'won')
      .gte('actual_close_date', startOfMonth()),
  ]);

  const won = (dealsWon.data ?? []) as Array<{ amount: number | null }>;
  return {
    tasksOpen: tasksOpen.count ?? 0,
    tasksOverdue: tasksOverdue.count ?? 0,
    appointmentsToday: appts.count ?? 0,
    unreadConversations: convos.count ?? 0,
    dealsOpen: dealsOpen.count ?? 0,
    dealsWonThisMonth: won.length,
    dealsWonAmount: won.reduce((s, d) => s + Number(d.amount ?? 0), 0),
  };
}

export async function fetchMyTasks(workspaceId: string, userId: string, limit = 25) {
  const { data } = await supabase
    .from('tasks')
    .select('id, title, status, priority, due_date:due_at')
    .eq('workspace_id', workspaceId)
    .eq('assigned_to', userId)
    .in('status', ['open', 'in_progress'])
    .order('due_at', { ascending: true, nullsFirst: false })
    .limit(limit);
  return data ?? [];
}

export async function fetchUpcomingAppointments(workspaceId: string, days = 7) {
  const now = new Date();
  const end = new Date(Date.now() + days * 86_400_000);
  const { data } = await supabase
    .from('booking_appointments')
    .select('id, title:customer_name, start_at, end_at, status, customer_name')
    .eq('workspace_id', workspaceId)
    .gte('start_at', now.toISOString())
    .lte('start_at', end.toISOString())
    .order('start_at', { ascending: true })
    .limit(50);
  return data ?? [];
}

export async function fetchConversationAnalytics(workspaceId: string) {
  const since = new Date(Date.now() - 7 * 86_400_000).toISOString();
  const [byStatus, byChannel, unread] = await Promise.all([
    supabase.from('conversations').select('status').eq('workspace_id', workspaceId).gte('created_at', since),
    supabase.from('conversations').select('channel').eq('workspace_id', workspaceId).gte('created_at', since),
    supabase
      .from('conversations')
      .select('id', { count: 'exact', head: true })
      .eq('workspace_id', workspaceId)
      .gt('unread_count', 0),
  ]);
  const count = (rows: any[] | null, key: string) =>
    (rows ?? []).reduce<Record<string, number>>((acc, r) => {
      const k = r[key] ?? 'unknown';
      acc[k] = (acc[k] ?? 0) + 1;
      return acc;
    }, {});
  return {
    total: (byStatus.data ?? []).length,
    unread: unread.count ?? 0,
    byStatus: count(byStatus.data, 'status'),
    byChannel: count(byChannel.data, 'channel'),
  };
}

export async function fetchSalesAnalytics(workspaceId: string) {
  const since = startOfMonth();
  const [pipeline, won, lost] = await Promise.all([
    supabase.from('deals').select('amount, stage_id').eq('workspace_id', workspaceId).not('status', 'in', '("won","lost")'),
    supabase.from('deals').select('amount').eq('workspace_id', workspaceId).eq('status', 'won').gte('actual_close_date', since),
    supabase.from('deals').select('amount').eq('workspace_id', workspaceId).eq('status', 'lost').gte('actual_close_date', since),
  ]);
  const sum = (rows: any[] | null) => (rows ?? []).reduce((s, r) => s + Number(r.amount ?? 0), 0);
  return {
    pipelineValue: sum(pipeline.data),
    pipelineCount: (pipeline.data ?? []).length,
    wonAmount: sum(won.data),
    wonCount: (won.data ?? []).length,
    lostAmount: sum(lost.data),
    lostCount: (lost.data ?? []).length,
    winRate:
      (won.data?.length ?? 0) + (lost.data?.length ?? 0) === 0
        ? 0
        : ((won.data?.length ?? 0) / ((won.data?.length ?? 0) + (lost.data?.length ?? 0))) * 100,
  };
}

export async function fetchPerformance(workspaceId: string, userId: string) {
  const since = new Date(Date.now() - 30 * 86_400_000).toISOString();
  const [messagesSent, tasksDone, dealsClosed, csat] = await Promise.all([
    supabase
      .from('messages')
      .select('id', { count: 'exact', head: true })
      .eq('workspace_id', workspaceId)
      .eq('sent_by', userId)
      .gte('created_at', since),
    supabase
      .from('tasks')
      .select('id', { count: 'exact', head: true })
      .eq('workspace_id', workspaceId)
      .eq('assigned_to', userId)
      .eq('status', 'completed')
      .gte('completed_at', since),
    supabase
      .from('deals')
      .select('id', { count: 'exact', head: true })
      .eq('workspace_id', workspaceId)
      .eq('owner_id', userId)
      .in('status', ['won', 'lost'])
      .gte('actual_close_date', since),
    supabase.from('csat_responses').select('score').eq('workspace_id', workspaceId).gte('created_at', since),
  ]);
  const scores = ((csat.data ?? []) as Array<{ score: number }>).map((r) => Number(r.score));
  return {
    messagesSent: messagesSent.count ?? 0,
    tasksDone: tasksDone.count ?? 0,
    dealsClosed: dealsClosed.count ?? 0,
    csatAvg: scores.length ? scores.reduce((a, b) => a + b, 0) / scores.length : null,
    csatCount: scores.length,
  };
}

// ---------- Web dashboard parity (src/hooks/use-dashboard*.ts on the web) ----------

export type OverviewTask = { id: string; title: string; status: string; priority: string | null; due_at: string };
export type OverviewConvo = { id: string; status: string; unread_count: number | null; last_message_at: string | null; name: string };
export type OverviewPerson = { id: string; name: string; sub: string | null; created_at: string };
export type DashboardOverview = {
  newLeads7d: number;
  assignedLeads: number;
  customers: { total: number; active: number; atRisk: number };
  openPipeline: { amount: number; currency: string | null; count: number };
  upcomingTasks: number;
  overdueTasks: number;
  tasks: OverviewTask[];
  conversations: OverviewConvo[];
  contacts: OverviewPerson[];
  leads: OverviewPerson[];
};

const sb = supabase as any;
const personName = (r: any) =>
  r?.display_name || r?.full_name || [r?.first_name, r?.last_name].filter(Boolean).join(' ') || r?.email || 'Unknown';

/** The same numbers and lists as the web dashboard's stat cards and sections. */
export async function fetchDashboardOverview(workspaceId: string, userId: string): Promise<DashboardOverview> {
  const nowIso = new Date().toISOString();
  const weekAgo = new Date(Date.now() - 7 * 864e5).toISOString();
  const count = async (q: any) => {
    const { count: c, error } = await q;
    if (error) throw error;
    return c ?? 0;
  };
  const customers = (status?: 'active' | 'at_risk') => {
    let q = sb.from('contacts').select('id', { count: 'exact', head: true }).eq('workspace_id', workspaceId).eq('lifecycle_stage', 'customer').is('deleted_at', null);
    if (status === 'at_risk') q = q.or('customer_status.eq.at_risk,customer_health_score.lt.40');
    else if (status) q = q.eq('customer_status', status);
    return count(q);
  };
  // One failing section must not blank the whole dashboard.
  const soft = <T,>(p: Promise<T>, fallback: T) => p.catch(() => fallback);

  // Project tasks count too, like the web dashboard card (CRM · Proj · overdue).
  const d = new Date();
  const today = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  const PM_OPEN = ['backlog', 'todo', 'in_progress', 'review'];
  const [newLeads7d, assignedLeads, total, active, atRisk, deals, upcoming, overdueTasks, convos, contacts, leads, pmUpcoming, pmOverdue] = await Promise.all([
    soft(count(sb.from('leads').select('id', { count: 'exact', head: true }).eq('workspace_id', workspaceId).is('deleted_at', null).gte('created_at', weekAgo)), 0),
    soft(count(sb.from('leads').select('id', { count: 'exact', head: true }).eq('workspace_id', workspaceId).eq('owner_id', userId).is('deleted_at', null).not('status', 'in', '(converted,disqualified,unqualified)')), 0),
    soft(customers(), 0),
    soft(customers('active'), 0),
    soft(customers('at_risk'), 0),
    sb.from('deals').select('amount, currency, deal_stages:stage_id(is_won,is_lost)').eq('workspace_id', workspaceId).is('deleted_at', null).limit(1000),
    sb.from('tasks').select('id,title,status,priority,due_at', { count: 'exact' }).eq('workspace_id', workspaceId).is('deleted_at', null).in('status', ['open', 'in_progress']).gte('due_at', nowIso).order('due_at', { ascending: true }).limit(5),
    soft(count(sb.from('tasks').select('id', { count: 'exact', head: true }).eq('workspace_id', workspaceId).is('deleted_at', null).in('status', ['open', 'in_progress']).lt('due_at', nowIso)), 0),
    sb.from('conversations').select('id, status, unread_count, last_message_at, contact:contacts(display_name, first_name, last_name, email)').eq('workspace_id', workspaceId).order('last_message_at', { ascending: false, nullsFirst: false }).limit(5),
    sb.from('contacts').select('id, first_name, last_name, display_name, email, job_title, created_at').eq('workspace_id', workspaceId).is('deleted_at', null).order('created_at', { ascending: false }).limit(5),
    sb.from('leads').select('id, full_name, first_name, last_name, email, company_name, created_at').eq('workspace_id', workspaceId).is('deleted_at', null).gte('created_at', weekAgo).order('created_at', { ascending: false }).limit(5),
    soft(count(sb.from('pm_tasks').select('id', { count: 'exact', head: true }).eq('workspace_id', workspaceId).in('status', PM_OPEN).gte('due_date', today)), 0),
    soft(count(sb.from('pm_tasks').select('id', { count: 'exact', head: true }).eq('workspace_id', workspaceId).in('status', PM_OPEN).lt('due_date', today)), 0),
  ]);

  const open = ((deals.data ?? []) as any[]).filter((d) => !d.deal_stages?.is_won && !d.deal_stages?.is_lost);
  return {
    newLeads7d,
    assignedLeads,
    customers: { total, active, atRisk },
    openPipeline: { amount: open.reduce((s, d) => s + Number(d.amount ?? 0), 0), currency: open[0]?.currency ?? null, count: open.length },
    upcomingTasks: (upcoming.count ?? 0) + pmUpcoming,
    overdueTasks: overdueTasks + pmOverdue,
    tasks: (upcoming.data ?? []) as OverviewTask[],
    conversations: ((convos.data ?? []) as any[]).map((c) => ({ id: c.id, status: c.status, unread_count: c.unread_count, last_message_at: c.last_message_at, name: personName(c.contact) })),
    contacts: ((contacts.data ?? []) as any[]).map((c) => ({ id: c.id, name: personName(c), sub: c.job_title || c.email || null, created_at: c.created_at })),
    leads: ((leads.data ?? []) as any[]).map((l) => ({ id: l.id, name: personName(l), sub: l.company_name || l.email || null, created_at: l.created_at })),
  };
}
