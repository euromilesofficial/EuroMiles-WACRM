/**
 * CRM data layer for mobile. All reads hit Supabase directly; mutations go
 * through the offline outbox when the device is offline, and are flushed by
 * NetworkGate on reconnect. Tables mirror the web platform 1:1 — RLS enforces
 * per-workspace access.
 */
import { supabase } from "@/api/supabase";
import { enqueue } from "@/offline/outbox";
import { useAppStore } from "@/stores/appStore";
import { inActiveWorkspace } from "@/api/scope";

// ---------- Types ----------

export type ContactRow = {
  id: string;
  display_name: string | null;
  first_name: string | null;
  last_name: string | null;
  name?: string | null;
  email: string | null;
  phone: string | null;
  whatsapp?: string | null;
  job_title?: string | null;
  department?: string | null;
  timezone?: string | null;
  locale?: string | null;
  status?: string | null;
  customer_status?: string | null;
  lead_status?: string | null;
  customer_lifetime_value?: number | null;
  customer_health_score?: number | null;
  tags?: string[] | null;
  address?: Record<string, unknown> | null;
  do_not_contact?: boolean | null;
  last_seen_at?: string | null;
  updated_at?: string | null;
  company_id: string | null;
  company_name?: string | null;
  company?: {
    id: string;
    name: string | null;
    industry?: string | null;
    website?: string | null;
  } | null;
  avatar_url: string | null;
  lifecycle_stage: string | null;
  owner_id: string | null;
  assigned_agent_id?: string | null;
  owner_name?: string | null;
  agent_name?: string | null;
  created_at: string;
};

export type CompanyRow = {
  id: string;
  name: string;
  industry: string | null;
  website: string | null;
  size: string | null;
  city: string | null;
  country: string | null;
  owner_id: string | null;
};

export type LeadRow = {
  id: string;
  name: string | null;
  email: string | null;
  phone: string | null;
  source: string | null;
  status: string | null;
  score: number | null;
  owner_id: string | null;
  created_at: string;
};

export type DealRow = {
  id: string;
  name: string;
  amount: number | null;
  currency: string | null;
  stage_id: string | null;
  pipeline_id: string | null;
  probability: number | null;
  expected_close_date: string | null;
  owner_id: string | null;
  contact_id: string | null;
  company_id: string | null;
};

export type TaskRow = {
  id: string;
  title: string;
  description: string | null;
  due_date: string | null;
  status: string | null;
  priority: string | null;
  assignee_id: string | null;
  contact_id: string | null;
  deal_id: string | null;
};

export type NoteRow = {
  id: string;
  body: string | null;
  created_at: string;
  author_id: string | null;
  contact_id: string | null;
  deal_id: string | null;
};

export type ActivityRow = {
  id: string;
  type: string | null;
  subject: string | null;
  body: string | null;
  created_at: string;
  contact_id: string | null;
  deal_id: string | null;
};

// ---------- Helpers ----------

/** Active workspace (resolved on sign-in by ensureActiveWorkspace). Inserts need it. */
async function requireWorkspaceId(): Promise<{ workspaceId: string; userId: string | null }> {
  const { data } = await supabase.auth.getUser();
  const userId = data.user?.id ?? null;
  let workspaceId = useAppStore.getState().activeWorkspace;
  if (!workspaceId && userId) {
    const { ensureActiveWorkspace } = await import("@/auth/workspaces");
    workspaceId = await ensureActiveWorkspace(userId);
  }
  if (!workspaceId) throw new Error("No active workspace");
  return { workspaceId, userId };
}

// ---------- Reads ----------

export async function listContacts(q?: string, owner?: "me" | null, meId?: string) {
  let query = supabase
    .from("contacts")
    .select(
      "id, display_name, first_name, last_name, email, phone, company_id, avatar_url, lifecycle_stage, owner_id, created_at, company:company_id (name)",
    )
    .is("deleted_at", null)
    .order("display_name", { ascending: true, nullsFirst: false })
    .limit(200);
  if (q && q.trim())
    query = query.or(`display_name.ilike.%${q}%,email.ilike.%${q}%,phone.ilike.%${q}%`);
  if (owner === "me" && meId) query = query.eq("owner_id", meId);
  query = inActiveWorkspace(query);
  const { data, error } = await query;
  if (error) throw error;
  return (data ?? []).map((r: any): ContactRow => ({
    ...r,
    company_name: r.company?.name ?? null,
  }));
}

export async function getContact(id: string) {
  const { data, error } = await supabase
    .from("contacts")
    .select("*, company:company_id (id, name, industry, website)")
    .eq("id", id)
    .maybeSingle();
  if (error) throw error;
  if (!data) return null;
  const ids = Array.from(
    new Set(
      [data.owner_id, data.assigned_agent_id].filter(
        (v): v is string => typeof v === "string" && v.length > 0,
      ),
    ),
  );
  let profilesById: Record<string, string | null> = {};
  if (ids.length > 0) {
    const { data: profs } = await supabase
      .from("profiles")
      .select("id, display_name")
      .in("id", ids);
    profilesById = Object.fromEntries(
      ((profs ?? []) as Array<{ id: string; display_name: string | null }>).map((p) => [
        p.id,
        p.display_name,
      ]),
    );
  }
  return {
    ...data,
    company_name: (data as any).company?.name ?? null,
    owner_name: data.owner_id ? (profilesById[data.owner_id] ?? null) : null,
    agent_name: data.assigned_agent_id ? (profilesById[data.assigned_agent_id] ?? null) : null,
  } as ContactRow;
}

export async function listCompanies(q?: string) {
  let query = supabase
    .from("companies")
    .select("*")
    .is("deleted_at", null)
    .order("name")
    .limit(200);
  if (q && q.trim()) query = query.ilike("name", `%${q}%`);
  query = inActiveWorkspace(query);
  const { data, error } = await query;
  if (error) throw error;
  return (data ?? []) as CompanyRow[];
}

export async function listLeads(q?: string) {
  let query = supabase
    .from("leads")
    .select("*")
    .is("deleted_at", null)
    .order("created_at", { ascending: false })
    .limit(200);
  // leads has full_name / first_name / last_name, not `name`.
  if (q && q.trim())
    query = query.or(`full_name.ilike.%${q}%,email.ilike.%${q}%,phone.ilike.%${q}%`);
  query = inActiveWorkspace(query);
  const { data, error } = await query;
  if (error) throw error;
  return (data ?? []).map((r: any): LeadRow => ({
    ...r,
    name:
      r.full_name ||
      [r.first_name, r.last_name].filter(Boolean).join(" ") ||
      r.email ||
      r.phone ||
      null,
  }));
}

export async function listDeals(q?: string) {
  let query = supabase
    .from("deals")
    .select("*")
    .is("deleted_at", null)
    .order("expected_close_date", { ascending: true, nullsFirst: false })
    .limit(200);
  // deals use `title`; DealRow keeps `name` for the screens.
  if (q && q.trim()) query = query.ilike("title", `%${q}%`);
  query = inActiveWorkspace(query);
  const { data, error } = await query;
  if (error) throw error;
  return (data ?? []).map((r: any): DealRow => ({ ...r, name: r.title }));
}

// The real `tasks` table links a task to a record through entity_type/entity_id and
// uses due_at / assigned_to (see the web's customer-notes-tasks-panel). TaskRow keeps the
// field names the screens already render; these helpers translate in both directions.
const TASK_SELECT =
  "id, title, description, status, priority, due_at, assigned_to, entity_type, entity_id";

function toTaskRow(r: any): TaskRow {
  return {
    id: r.id,
    title: r.title,
    description: r.description ?? null,
    due_date: r.due_at ?? null,
    status: r.status ?? null,
    priority: r.priority ?? null,
    assignee_id: r.assigned_to ?? null,
    contact_id: r.entity_type === "contact" ? r.entity_id : null,
    deal_id: r.entity_type === "deal" ? r.entity_id : null,
  };
}

export async function listTasks(scope?: { contactId?: string; dealId?: string }) {
  let query = supabase
    .from("tasks")
    .select(TASK_SELECT)
    .is("deleted_at", null)
    .order("due_at", { ascending: true, nullsFirst: false })
    .limit(200);
  if (scope?.contactId) query = query.eq("entity_type", "contact").eq("entity_id", scope.contactId);
  if (scope?.dealId) query = query.eq("entity_type", "deal").eq("entity_id", scope.dealId);
  query = inActiveWorkspace(query);
  const { data, error } = await query;
  if (error) throw error;
  return (data ?? []).map(toTaskRow);
}

/** Build a `tasks` insert row the same way the web does (workspace from the linked record). */
export async function buildTaskInsert(t: {
  title: string;
  description?: string | null;
  due_date?: string | null;
  priority?: string | null;
  status?: string | null;
  assignee_id?: string | null;
  contact_id?: string | null;
  deal_id?: string | null;
}) {
  const entity = t.deal_id
    ? { entity_type: "deal", entity_id: t.deal_id, table: "deals" }
    : t.contact_id
      ? { entity_type: "contact", entity_id: t.contact_id, table: "contacts" }
      : null;
  if (!entity) throw new Error("A task must belong to a contact or a deal");
  const [{ data: rec, error }, { data: auth }] = await Promise.all([
    supabase.from(entity.table).select("workspace_id").eq("id", entity.entity_id).single(),
    supabase.auth.getUser(),
  ]);
  if (error) throw error;
  const userId = auth.user?.id ?? null;
  return {
    workspace_id: (rec as any).workspace_id as string,
    created_by: userId,
    owner_id: userId,
    entity_type: entity.entity_type,
    entity_id: entity.entity_id,
    title: t.title,
    description: t.description ?? null,
    priority: t.priority ?? "normal",
    status: t.status ?? "open",
    due_at: t.due_date ?? null,
    assigned_to: t.assignee_id ?? userId,
  };
}

// notes link to a record via entity_type/entity_id, like tasks.
export async function listNotes(scope: { contactId?: string; dealId?: string }) {
  let query = supabase
    .from("notes")
    .select("id, body, created_at, author_id, entity_type, entity_id")
    .is("deleted_at", null)
    .order("created_at", { ascending: false })
    .limit(200);
  if (scope.dealId) query = query.eq("entity_type", "deal").eq("entity_id", scope.dealId);
  else if (scope.contactId)
    query = query.eq("entity_type", "contact").eq("entity_id", scope.contactId);
  const { data, error } = await query;
  if (error) throw error;
  return (data ?? []).map((r: any): NoteRow => ({
    id: r.id,
    body: r.body,
    created_at: r.created_at,
    author_id: r.author_id,
    contact_id: r.entity_type === "contact" ? r.entity_id : null,
    deal_id: r.entity_type === "deal" ? r.entity_id : null,
  }));
}

// activities is an event log (verb/summary on object_* or target_*), same query as the web profile.
export async function listActivities(contactId: string) {
  const { data, error } = await supabase
    .from("activities")
    .select("id, verb, summary, data, created_at, object_type, object_id")
    .or(
      `and(object_type.eq.contact,object_id.eq.${contactId}),and(target_type.eq.contact,target_id.eq.${contactId})`,
    )
    .order("created_at", { ascending: false })
    .limit(200);
  if (error) throw error;
  return (data ?? []).map((r: any): ActivityRow => ({
    id: r.id,
    type: r.verb,
    subject: r.summary,
    body: typeof r.data?.body === "string" ? r.data.body : null,
    created_at: r.created_at,
    contact_id: contactId,
    deal_id: null,
  }));
}

/** Fetch the "Customer 360" bundle in one round-trip. */
export async function fetchCustomer360(contactId: string) {
  // One failing section must not blank the whole profile; only the contact itself is required.
  const soft = <T>(p: Promise<T>, fallback: T) => p.catch(() => fallback);
  const [contact, activities, notes, tasks, deals, conversations] = await Promise.all([
    getContact(contactId),
    soft(listActivities(contactId), [] as ActivityRow[]),
    soft(listNotes({ contactId }), [] as NoteRow[]),
    soft(listTasks({ contactId }), [] as TaskRow[]),
    supabase
      .from("deals")
      .select("id, name:title, amount, currency, stage_id, expected_close_date")
      .eq("contact_id", contactId)
      .is("deleted_at", null)
      .limit(50),
    supabase
      .from("conversations")
      .select(
        "id, subject, channel, status, priority, unread_count, last_message_preview, last_message_at",
      )
      .eq("contact_id", contactId)
      .is("deleted_at", null)
      .order("last_message_at", { ascending: false })
      .limit(50),
  ]);
  return {
    contact,
    activities,
    notes,
    tasks,
    deals: (deals.data ?? []) as any[],
    conversations: (conversations.data ?? []) as any[],
  };
}

// ---------- Writes (offline-safe) ----------

/**
 * Attempts a mutation; if the device is offline OR the request throws a
 * network error, the mutation is queued in the outbox and replayed later.
 * Returns `{ queued: true }` when deferred.
 */
async function mutateOrQueue(
  op: "insert" | "update" | "delete",
  table: string,
  payload: any,
  match?: any,
) {
  const online = useAppStore.getState().networkOnline;
  if (!online) {
    enqueue({ op, table, payload, match });
    return { queued: true } as const;
  }
  try {
    const t = supabase.from(table);
    let error: any = null;
    if (op === "insert") ({ error } = await t.insert(payload));
    else if (op === "update") ({ error } = await t.update(payload).match(match ?? {}));
    else ({ error } = await t.delete().match(match ?? {}));
    if (error) throw error;
    return { queued: false } as const;
  } catch (e: any) {
    // Treat fetch/network failures as offline; anything else re-throws.
    if (String(e?.message ?? "").match(/Network request failed|fetch/i)) {
      enqueue({ op, table, payload, match });
      return { queued: true } as const;
    }
    throw e;
  }
}

export async function createContact(payload: Partial<ContactRow>) {
  const { workspaceId, userId } = await requireWorkspaceId();
  const { company_name: _c, ...rest } = payload;
  return mutateOrQueue("insert", "contacts", {
    ...rest,
    workspace_id: workspaceId,
    owner_id: rest.owner_id ?? userId,
  });
}
export function updateContact(id: string, payload: Partial<ContactRow>) {
  return mutateOrQueue("update", "contacts", payload, { id });
}
export async function createCompany(payload: Partial<CompanyRow>) {
  const { workspaceId, userId } = await requireWorkspaceId();
  return mutateOrQueue("insert", "companies", {
    ...payload,
    workspace_id: workspaceId,
    owner_id: payload.owner_id ?? userId,
    created_by: userId,
  });
}
export async function createLead(payload: Partial<LeadRow>) {
  const { workspaceId, userId } = await requireWorkspaceId();
  const { name, ...rest } = payload;
  return mutateOrQueue("insert", "leads", {
    ...rest,
    full_name: name ?? null,
    workspace_id: workspaceId,
    owner_id: rest.owner_id ?? userId,
    created_by: userId,
  });
}
export function updateDealStage(id: string, stage_id: string) {
  return mutateOrQueue("update", "deals", { stage_id }, { id });
}
export async function createTask(payload: Parameters<typeof buildTaskInsert>[0]) {
  return mutateOrQueue("insert", "tasks", await buildTaskInsert(payload));
}
export function completeTask(id: string) {
  return mutateOrQueue(
    "update",
    "tasks",
    { status: "completed", completed_at: new Date().toISOString() },
    { id },
  );
}
export async function addNote(payload: Partial<NoteRow>) {
  const { workspaceId, userId } = await requireWorkspaceId();
  const entity = payload.deal_id
    ? { entity_type: "deal", entity_id: payload.deal_id }
    : payload.contact_id
      ? { entity_type: "contact", entity_id: payload.contact_id }
      : null;
  if (!entity) throw new Error("A note must belong to a contact or a deal");
  return mutateOrQueue("insert", "notes", {
    workspace_id: workspaceId,
    author_id: payload.author_id ?? userId,
    ...entity,
    body: payload.body ?? "",
  });
}
export async function logActivity(payload: Partial<ActivityRow>) {
  const { workspaceId, userId } = await requireWorkspaceId();
  return mutateOrQueue("insert", "activities", {
    workspace_id: workspaceId,
    actor_id: userId,
    verb: payload.type ?? "note",
    summary: payload.subject ?? null,
    object_type: payload.deal_id ? "deal" : "contact",
    object_id: payload.deal_id ?? payload.contact_id,
    data: payload.body ? { body: payload.body } : {},
  });
}
