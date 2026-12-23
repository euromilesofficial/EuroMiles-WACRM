import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import { AppTopbar } from "@/components/app/app-topbar";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import {
  Users,
  Target,
  Building2,
  Heart,
  DollarSign,
  Activity,
  Clock,
  Handshake,
  MessagesSquare,
  Sparkles,
  Plus,
  ArrowRight,
  TrendingUp,
  AlertTriangle,
  CheckCircle2,
  Calendar,
  Zap,
  Flame,
} from "lucide-react";
import { StatCard } from "@/shared/components/stat-card";
import { useDashboardData } from "@/hooks/use-dashboard";
import { useDashboardTasks } from "@/hooks/use-dashboard-tasks";
import { useDashboardPipeline, type DashboardPipelineData } from "@/hooks/use-dashboard-pipeline";
import { useCurrentWorkspace } from "@/hooks/use-workspace";
import { useZonedDateFormatter } from "@/hooks/use-timezone";
import { useTenantCurrency } from "@/hooks/use-currency";
import { formatMoney } from "@/lib/currency/format";
const leadDisplayName = (
  l: {
    first_name: string | null;
    last_name: string | null;
    email: string | null;
    company_name: string | null;
  },
  fallback: string,
) =>
  [l.first_name, l.last_name].filter(Boolean).join(" ").trim() ||
  l.email ||
  l.company_name ||
  fallback;
import { contactDisplayName, contactInitials } from "@/hooks/use-contacts";
import { companyInitials } from "@/hooks/use-companies";
import { customerInitials } from "@/hooks/use-customers";

export const Route = createFileRoute("/_authenticated/dashboard")({
  head: () => ({
    meta: [
      { title: "CRM Dashboard — Live Overview" },
      {
        name: "description",
        content: "Real-time overview of leads, customers, deals, tasks and conversations.",
      },
    ],
  }),
  component: DashboardPage,
});

function DashboardPage() {
  const { t, i18n } = useTranslation(["dashboard", "common"]);
  const locale = i18n.language || "en";
  const unnamedLead = t("crmDashboard.unnamedLead");
  const unknownContact = t("crmDashboard.unknownContact");
  const nav = useNavigate();
  const { active } = useCurrentWorkspace();
  const d = useDashboardData();
  const tasks = useDashboardTasks();
  const pipeline = useDashboardPipeline(active?.id);
  const fmtZoned = useZonedDateFormatter();

  const newLeadsCount = d.newLeadsCount.data ?? 0;
  const cust = d.activeCustomers.data;
  const upcoming = tasks.data?.items ?? [];
  const overdue = tasks.data?.overdueCount ?? 0;
  const taskCardTo =
    tasks.data?.crmUpcomingCount && !tasks.data.projectUpcomingCount
      ? "/tasks"
      : tasks.data?.projectUpcomingCount && !tasks.data.crmUpcomingCount
        ? "/projects/tasks"
        : undefined;
  const tenantCurrency = useTenantCurrency();
  const pipelineTotals = pipeline.data?.totals ?? [];
  const pipelineMoney = (value: number, currency: string) =>
    formatMoney(Math.round(value), currency, { maximumFractionDigits: 0 });
  const pipelineValue = pipelineTotals.length
    ? pipelineTotals.map((total) => pipelineMoney(total.amount, total.currency)).join(" · ")
    : pipelineMoney(0, tenantCurrency);
  const weighted = pipelineTotals
    .map((total) => pipelineMoney(total.weighted, total.currency))
    .join(" · ");

  const upcomingTasksCard = (
    <StatCard
      icon={<Calendar className="h-4.5 w-4.5" />}
      tone="warning"
      label={t("crmDashboard.cards.upcomingTasks.label")}
      value={
        tasks.isError ? (
          <span className="text-base text-destructive">{t("crmDashboard.couldNotLoad")}</span>
        ) : (
          String(tasks.data?.upcomingCount ?? 0)
        )
      }
      timeframe={
        tasks.data
          ? `${t("crmDashboard.cards.upcomingTasks.crmCount", { count: tasks.data.crmUpcomingCount })} · ${t("crmDashboard.cards.upcomingTasks.projectCount", { count: tasks.data.projectUpcomingCount })}${
              overdue ? t("crmDashboard.cards.upcomingTasks.overdueSuffix", { count: overdue }) : ""
            }`
          : ""
      }
      loading={tasks.isPending}
    />
  );

  return (
    <>
      <AppTopbar title={t("crmDashboard.title")} subtitle={t("crmDashboard.subtitle")} />
      <main
        className="dashboard-page p-6 space-y-6 max-w-7xl w-full mx-auto"
        style={{ backgroundColor: "var(--dashboard-background, transparent)" }}
      >
        {/* Quick Actions */}
        <div className="flex flex-wrap gap-2">
          <QuickAction
            icon={Target}
            label={t("crmDashboard.quickActions.newLead")}
            onClick={() => nav({ to: "/leads" })}
          />
          <QuickAction
            icon={Users}
            label={t("crmDashboard.quickActions.newContact")}
            onClick={() => nav({ to: "/contacts" })}
          />
          <QuickAction
            icon={Building2}
            label={t("crmDashboard.quickActions.newCompany")}
            onClick={() => nav({ to: "/companies" })}
          />
          <QuickAction
            icon={Handshake}
            label={t("crmDashboard.quickActions.newDeal")}
            onClick={() => nav({ to: "/deals" })}
          />
          <QuickAction
            icon={Calendar}
            label={t("crmDashboard.quickActions.newTask")}
            onClick={() => nav({ to: "/tasks", search: { taskId: undefined } })}
          />
          <QuickAction
            icon={MessagesSquare}
            label={t("crmDashboard.quickActions.openInbox")}
            onClick={() => nav({ to: "/inbox" })}
          />
          <QuickAction
            icon={Sparkles}
            label={t("crmDashboard.quickActions.aiStudio")}
            onClick={() => nav({ to: "/ai-studio" })}
          />
        </div>

        {/* Top stat row */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <Link to="/leads" hash="new-7d">
            <StatCard
              icon={<Target className="h-4.5 w-4.5" />}
              tone="brand"
              label={t("crmDashboard.cards.newLeads.label")}
              value={
                d.newLeadsCount.isError ? (
                  <span className="text-base text-destructive">{t("crmDashboard.couldNotLoad")}</span>
                ) : (
                  String(newLeadsCount)
                )
              }
              timeframe={
                d.assignedLeadsCount.isError
                  ? t("crmDashboard.cards.newLeads.assignedUnavailable")
                  : t("crmDashboard.cards.newLeads.assignedToYou", {
                      count: d.assignedLeadsCount.data ?? 0,
                    })
              }
              loading={d.newLeadsCount.isPending}
            />
          </Link>
          <Link to="/customers" hash="active">
            <StatCard
              icon={<Heart className="h-4.5 w-4.5" />}
              tone="danger"
              label={t("crmDashboard.cards.activeCustomers.label")}
              value={
                d.activeCustomers.isError ? (
                  <span className="text-base text-destructive">{t("crmDashboard.couldNotLoad")}</span>
                ) : (
                  String(cust?.active ?? 0)
                )
              }
              timeframe={t("crmDashboard.cards.activeCustomers.timeframe", {
                total: cust?.total ?? 0,
                atRisk: cust?.atRisk ?? 0,
              })}
              loading={d.activeCustomers.isPending}
            />
          </Link>
          <button
            type="button"
            className="w-full text-left"
            onClick={() =>
              document
                .getElementById("dashboard-pipeline-summary")
                ?.scrollIntoView({ behavior: "smooth", block: "start" })
            }
          >
            <StatCard
              icon={<DollarSign className="h-4.5 w-4.5" />}
              tone="success"
              label={t("crmDashboard.cards.openPipeline.label")}
              value={
                pipeline.isError ? (
                  <span className="text-base text-destructive">{t("crmDashboard.couldNotLoad")}</span>
                ) : pipeline.data?.state === "no_pipeline" ||
                  pipeline.data?.state === "no_stages" ? (
                  "—"
                ) : pipelineTotals.length > 1 ? (
                  <span className="block truncate text-[16px] leading-tight">{pipelineValue}</span>
                ) : (
                  pipelineValue
                )
              }
              timeframe={
                pipeline.data?.state === "no_pipeline"
                  ? t("crmDashboard.cards.openPipeline.noPipeline")
                  : pipeline.data?.state === "no_stages"
                    ? t("crmDashboard.cards.openPipeline.noStages")
                    : pipeline.data?.state === "no_open_deals"
                      ? t("crmDashboard.cards.openPipeline.noOpenDeals")
                      : weighted
                        ? t("crmDashboard.cards.openPipeline.weighted", { amount: weighted })
                        : ""
              }
              loading={pipeline.isPending}
            />
          </button>
          {taskCardTo ? (
            <Link to={taskCardTo}>{upcomingTasksCard}</Link>
          ) : tasks.data?.crmUpcomingCount && tasks.data.projectUpcomingCount ? (
            <button
              type="button"
              className="w-full text-left"
              onClick={() =>
                document
                  .getElementById("dashboard-upcoming-tasks")
                  ?.scrollIntoView({ behavior: "smooth", block: "start" })
              }
            >
              {upcomingTasksCard}
            </button>
          ) : (
            upcomingTasksCard
          )}
        </div>

        {/* Row: pipeline + AI insights */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div id="dashboard-pipeline-summary" className="lg:col-span-2">
            <PipelineSummary
              data={pipeline.data}
              loading={pipeline.isPending}
              error={pipeline.isError}
              onRetry={() => void pipeline.refetch()}
              tenantCurrency={tenantCurrency}
            />
          </div>
          <AIInsights
            newLeads={newLeadsCount}
            atRisk={cust?.atRisk ?? 0}
            overdue={overdue}
            pipelineTotals={pipelineTotals}
            loading={
              d.newLeadsCount.isPending ||
              d.activeCustomers.isPending ||
              tasks.isPending ||
              pipeline.isPending
            }
            error={
              d.newLeadsCount.isError ||
              d.activeCustomers.isError ||
              tasks.isError ||
              pipeline.isError
            }
            onRetry={() => {
              void d.newLeadsCount.refetch();
              void d.activeCustomers.refetch();
              void tasks.refetch();
              void pipeline.refetch();
            }}
          />
        </div>

        {/* Row: New Leads + Assigned Leads */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <Widget
            title={t("crmDashboard.widgets.newLeads.title")}
            subtitle={t("crmDashboard.widgets.newLeads.subtitle")}
            icon={Target}
            to="/leads"
            hash="new-7d"
          >
            {d.newLeads.isPending ? (
              <Loading />
            ) : d.newLeads.isError ? (
              <LoadError onRetry={() => void d.newLeads.refetch()} />
            ) : d.newLeads.data?.length ? (
              <ul className="divide-y divide-border/60">
                {d.newLeads.data.slice(0, 6).map((l) => (
                  <li key={l.id}>
                    <Link
                      to="/leads/$leadId"
                      params={{ leadId: l.id }}
                      className="flex items-center gap-3 px-4 py-2.5 hover:bg-muted/40 transition"
                    >
                      <div className="w-9 h-9 rounded-full bg-(--brand-soft) grid place-items-center text-xs font-semibold text-accent shrink-0">
                        {(leadDisplayName(l, unnamedLead).match(/\b\w/g) || [])
                          .slice(0, 2)
                          .join("")
                          .toUpperCase()}
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="text-base font-medium truncate">
                          {leadDisplayName(l, unnamedLead)}
                        </div>
                        <div className="text-xs text-muted-foreground truncate">
                          {l.company_name || l.email || "—"}
                          {l.source ? ` · ${l.source}` : ""}
                        </div>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        {l.rating === "hot" && <Flame className="w-3.5 h-3.5 text-orange-500" />}
                        {typeof l.score === "number" && (
                          <Badge variant="outline" className="text-xs">
                            {l.score}
                          </Badge>
                        )}
                        <LeadStatusBadge status={l.status} />
                      </div>
                    </Link>
                  </li>
                ))}
              </ul>
            ) : (
              <Empty text={t("crmDashboard.widgets.newLeads.empty")} />
            )}
          </Widget>

          <Widget
            title={t("crmDashboard.widgets.assignedToMe.title")}
            subtitle={t("crmDashboard.widgets.assignedToMe.subtitle")}
            icon={Zap}
            to="/leads"
          >
            {d.assignedLeads.isPending ? (
              <Loading />
            ) : d.assignedLeads.isError ? (
              <LoadError onRetry={() => void d.assignedLeads.refetch()} />
            ) : d.assignedLeads.data?.length ? (
              <ul className="divide-y divide-border/60">
                {d.assignedLeads.data.slice(0, 6).map((l) => (
                  <li key={l.id}>
                    <Link
                      to="/leads/$leadId"
                      params={{ leadId: l.id }}
                      className="flex items-center gap-3 px-4 py-2.5 hover:bg-muted/40 transition"
                    >
                      <div className="w-9 h-9 rounded-full bg-primary/10 grid place-items-center text-xs font-semibold text-primary shrink-0">
                        {(leadDisplayName(l, unnamedLead).match(/\b\w/g) || [])
                          .slice(0, 2)
                          .join("")
                          .toUpperCase()}
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="text-base font-medium truncate">
                          {leadDisplayName(l, unnamedLead)}
                        </div>
                        <div className="text-xs text-muted-foreground truncate">
                          {l.company_name || l.email || "—"}
                        </div>
                      </div>
                      <LeadStatusBadge status={l.status} />
                    </Link>
                  </li>
                ))}
              </ul>
            ) : (
              <Empty text={t("crmDashboard.widgets.assignedToMe.empty")} />
            )}
          </Widget>
        </div>

        {/* Row: Recent Contacts + Recent Companies */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <Widget
            title={t("crmDashboard.widgets.recentContacts.title")}
            subtitle={t("crmDashboard.widgets.recentContacts.subtitle")}
            icon={Users}
            to="/contacts"
          >
            {d.recentContacts.isPending ? (
              <Loading />
            ) : d.recentContacts.isError ? (
              <LoadError onRetry={() => void d.recentContacts.refetch()} />
            ) : d.recentContacts.data?.length ? (
              <ul className="divide-y divide-border/60">
                {d.recentContacts.data.slice(0, 6).map((c) => (
                  <li key={c.id}>
                    <Link
                      to="/contacts/$contactId"
                      params={{ contactId: c.id }}
                      className="flex items-center gap-3 px-4 py-2.5 hover:bg-muted/40 transition"
                    >
                      <Avatar className="w-9 h-9 shrink-0">
                        {c.avatar_url ? <AvatarImage src={c.avatar_url} /> : null}
                        <AvatarFallback className="text-xs bg-(--brand-soft) text-accent">
                          {contactInitials(c)}
                        </AvatarFallback>
                      </Avatar>
                      <div className="flex-1 min-w-0">
                        <div className="text-base font-medium truncate">
                          {contactDisplayName(c)}
                        </div>
                        <div className="text-xs text-muted-foreground truncate">
                          {c.job_title || c.email || "—"}
                        </div>
                      </div>
                      <span className="text-xs text-muted-foreground shrink-0">
                        {timeAgo(c.created_at, locale)}
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            ) : (
              <Empty text={t("crmDashboard.widgets.recentContacts.empty")} />
            )}
          </Widget>

          <Widget
            title={t("crmDashboard.widgets.recentCompanies.title")}
            subtitle={t("crmDashboard.widgets.recentCompanies.subtitle")}
            icon={Building2}
            to="/companies"
          >
            {d.recentCompanies.isPending ? (
              <Loading />
            ) : d.recentCompanies.isError ? (
              <LoadError onRetry={() => void d.recentCompanies.refetch()} />
            ) : d.recentCompanies.data?.length ? (
              <ul className="divide-y divide-border/60">
                {d.recentCompanies.data.slice(0, 6).map((c) => (
                  <li key={c.id}>
                    <Link
                      to="/companies/$companyId"
                      params={{ companyId: c.id }}
                      className="flex items-center gap-3 px-4 py-2.5 hover:bg-muted/40 transition"
                    >
                      <div className="w-9 h-9 bg-muted grid place-items-center overflow-hidden shrink-0">
                        {c.logo_url ? (
                          <img src={c.logo_url} alt="" className="w-full h-full object-cover" />
                        ) : (
                          <span className="text-xs font-semibold">{companyInitials(c)}</span>
                        )}
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="text-base font-medium truncate">{c.name}</div>
                        <div className="text-xs text-muted-foreground truncate">
                          {c.industry || "—"}
                        </div>
                      </div>
                      <span className="text-xs text-muted-foreground shrink-0">
                        {timeAgo(c.created_at, locale)}
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            ) : (
              <Empty text={t("crmDashboard.widgets.recentCompanies.empty")} />
            )}
          </Widget>
        </div>

        {/* Row: Today's activities + Upcoming tasks */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <Widget
            title={t("crmDashboard.widgets.todaysActivities.title")}
            subtitle={t("crmDashboard.widgets.todaysActivities.subtitle")}
            icon={Activity}
          >
            {d.todaysActivities.isPending ? (
              <Loading />
            ) : d.todaysActivities.isError ? (
              <LoadError onRetry={() => void d.todaysActivities.refetch()} />
            ) : d.todaysActivities.data?.length ? (
              <ol className="p-4 space-y-3 relative before:absolute before:left-[22px] before:top-2 before:bottom-2 before:w-px before:bg-border">
                {d.todaysActivities.data.slice(0, 10).map((a) => (
                  <li key={a.id} className="flex items-start gap-3 relative">
                    <div className="w-3 h-3 rounded-full bg-accent mt-1.5 ring-4 ring-surface z-10 shrink-0" />
                    <div className="flex-1 min-w-0">
                      <div className="text-base truncate">
                        {a.summary || a.verb.replace(/[._]/g, " ")}
                      </div>
                      <div className="text-xs text-muted-foreground">
                        <span className="capitalize">{a.verb.replace(/[._]/g, " ")}</span>
                        {a.object_type ? ` · ${a.object_type}` : ""} ·{" "}
                        {fmtZoned(new Date(a.created_at), {
                          hour: "2-digit",
                          minute: "2-digit",
                        })}
                      </div>
                    </div>
                  </li>
                ))}
              </ol>
            ) : (
              <Empty text={t("crmDashboard.widgets.todaysActivities.empty")} />
            )}
          </Widget>

          <div id="dashboard-upcoming-tasks">
            <Widget
              title={t("crmDashboard.widgets.upcomingTasks.title")}
              subtitle={t("crmDashboard.widgets.upcomingTasks.subtitle")}
              icon={Calendar}
            >
              <div className="flex flex-wrap gap-3 border-b border-border/60 px-4 py-2 text-xs">
                {!!tasks.data?.crmUpcomingCount && (
                  <Link
                    to="/tasks"
                    search={{ taskId: undefined }}
                    className="text-accent hover:underline"
                  >
                    {t("crmDashboard.widgets.upcomingTasks.viewCrmTasks", {
                      count: tasks.data.crmUpcomingCount,
                    })}
                  </Link>
                )}
                {!!tasks.data?.projectUpcomingCount && (
                  <Link to="/projects/tasks" className="text-accent hover:underline">
                    {t("crmDashboard.widgets.upcomingTasks.viewProjectTasks", {
                      count: tasks.data.projectUpcomingCount,
                    })}
                  </Link>
                )}
                <Link to="/settings/task-reminders" className="text-accent hover:underline">
                  {t("crmDashboard.widgets.upcomingTasks.reminderSettings")}
                </Link>
              </div>
              {tasks.data && overdue > 0 && (
                <div className="border-b border-border/60 px-4 py-2 text-xs text-amber-700 dark:text-amber-400">
                  {t("crmDashboard.widgets.upcomingTasks.overdueSummary", {
                    count: overdue,
                    crm: tasks.data.crmOverdueCount,
                    project: tasks.data.projectOverdueCount,
                  })}
                </div>
              )}
              {tasks.isPending ? (
                <Loading />
              ) : tasks.isError ? (
                <LoadError onRetry={() => void tasks.refetch()} />
              ) : upcoming.length ? (
                <ul className="divide-y divide-border/60">
                  {upcoming.slice(0, 8).map((task) => (
                    <li
                      key={`${task.source}:${task.id}`}
                      className="flex items-center gap-3 px-4 py-2.5"
                    >
                      <div
                        className={`w-2 h-2 rounded-full shrink-0 ${task.priority === "high" || task.priority === "urgent" ? "bg-destructive" : task.priority === "medium" ? "bg-amber-500" : "bg-muted-foreground/60"}`}
                      />
                      <Link to={task.to} className="flex-1 min-w-0 hover:underline">
                        <div className="text-base font-medium truncate">{task.title}</div>
                        <div className="text-xs text-muted-foreground">
                          {task.dueAt
                            ? fmtZoned(new Date(task.dueAt), {
                                month: "short",
                                day: "numeric",
                                hour: "2-digit",
                                minute: "2-digit",
                              })
                            : task.dueDate
                              ? formatProjectDueDate(task.dueDate, locale)
                              : t("crmDashboard.widgets.upcomingTasks.noDate")}
                        </div>
                      </Link>
                      <Badge variant="secondary" className="text-xs shrink-0">
                        {String(task.source).toLowerCase() === "crm"
                          ? t("crmDashboard.widgets.upcomingTasks.sourceCrm")
                          : String(task.source).toLowerCase() === "project"
                            ? t("crmDashboard.widgets.upcomingTasks.sourceProject")
                            : task.source}
                      </Badge>
                      <Badge variant="outline" className="text-xs capitalize shrink-0">
                        {task.status}
                      </Badge>
                    </li>
                  ))}
                </ul>
              ) : (
                <Empty text={t("crmDashboard.widgets.upcomingTasks.empty")} />
              )}
            </Widget>
          </div>
        </div>

        {/* Recent conversations */}
        <Widget
          title={t("crmDashboard.widgets.recentConversations.title")}
          subtitle={t("crmDashboard.widgets.recentConversations.subtitle")}
          icon={MessagesSquare}
          to="/inbox"
        >
          {d.recentConversations.isPending ? (
            <Loading />
          ) : d.recentConversations.isError ? (
            <LoadError onRetry={() => void d.recentConversations.refetch()} />
          ) : d.recentConversations.data?.length ? (
            <ul className="divide-y divide-border/60">
              {d.recentConversations.data.map((c) => {
                const name =
                  c.contact?.display_name ||
                  [c.contact?.first_name, c.contact?.last_name].filter(Boolean).join(" ") ||
                  unknownContact;
                const initials = name
                  .split(/\s+/)
                  .map((w) => w[0])
                  .slice(0, 2)
                  .join("")
                  .toUpperCase();
                return (
                  <li
                    key={c.id}
                    className="flex items-center gap-3 px-4 py-2.5 hover:bg-muted/40 transition"
                  >
                    <Avatar className="w-9 h-9 shrink-0">
                      {c.contact?.avatar_url ? <AvatarImage src={c.contact.avatar_url} /> : null}
                      <AvatarFallback className="text-xs bg-(--brand-soft) text-emerald-600">
                        {initials || "??"}
                      </AvatarFallback>
                    </Avatar>
                    <div className="flex-1 min-w-0">
                      <div className="text-base font-medium truncate">{name}</div>
                      <div className="text-xs text-muted-foreground truncate">
                        {c.ai_summary ||
                          t("crmDashboard.widgets.recentConversations.statusPrefix", {
                            status: c.status,
                          })}
                      </div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      {c.unread_count > 0 && (
                        <span className="text-xs font-semibold px-1.5 py-0.5 rounded bg-accent text-accent-foreground">
                          {c.unread_count}
                        </span>
                      )}
                      {c.last_message_at && (
                        <span className="text-xs text-muted-foreground">
                          {timeAgo(c.last_message_at, locale)}
                        </span>
                      )}
                    </div>
                  </li>
                );
              })}
            </ul>
          ) : (
            <Empty text={t("crmDashboard.widgets.recentConversations.empty")} />
          )}
        </Widget>
      </main>
    </>
  );
}

/* ---------------- Reusable pieces ---------------- */

function QuickAction({
  icon: Icon,
  label,
  onClick,
}: {
  icon: typeof Plus;
  label: string;
  onClick: () => void;
}) {
  return (
    <Button variant="outline" size="sm" onClick={onClick} className="gap-1.5">
      <Icon className="w-4 h-4" /> {label}
    </Button>
  );
}

function Widget({
  title,
  subtitle,
  icon: Icon,
  children,
  to,
  hash,
}: {
  title: string;
  subtitle?: string;
  icon: typeof Users;
  children: React.ReactNode;
  to?: string;
  hash?: string;
}) {
  const { t } = useTranslation("dashboard");
  return (
    <section className="layer-2 overflow-hidden">
      <header className="px-4 py-3 border-b border-border flex items-center justify-between gap-3">
        <div className="flex items-center gap-2 min-w-0">
          <Icon className="w-6 h-6 text-muted-foreground shrink-0" />
          <div className="min-w-0">
            <h3 className="font-display font-semibold text-base truncate">{title}</h3>
            {subtitle && <p className="text-xs text-muted-foreground truncate">{subtitle}</p>}
          </div>
        </div>
        {to && (
          <Link
            to={to}
            hash={hash}
            className="text-[11px] text-accent uppercase font-semibold hover:underline shrink-0 inline-flex items-center gap-1"
          >
            {t("crmDashboard.viewAll")} <ArrowRight className="w-3 h-3" />
          </Link>
        )}
      </header>
      {children}
    </section>
  );
}

function Empty({ text }: { text: string }) {
  return <div className="p-8 text-center text-base text-muted-foreground">{text}</div>;
}

function Loading() {
  const { t } = useTranslation("common");
  return (
    <div className="p-8 text-center text-base text-muted-foreground animate-pulse">
      {t("actions.loading")}
    </div>
  );
}

function LoadError({ onRetry }: { onRetry: () => void }) {
  const { t } = useTranslation(["dashboard", "common"]);
  return (
    <div className="p-6 text-center text-base text-destructive">
      <p>{t("crmDashboard.couldNotLoadData")}</p>
      <Button type="button" variant="outline" size="sm" className="mt-2" onClick={onRetry}>
        {t("common:actions.retry")}
      </Button>
    </div>
  );
}

function formatProjectDueDate(date: string, locale = "en") {
  return new Intl.DateTimeFormat(locale, {
    month: "short",
    day: "numeric",
    timeZone: "UTC",
  }).format(new Date(`${date}T00:00:00Z`));
}

const LEAD_STATUS_KEY_MAP = {
  new: "crmDashboard.leadStatuses.new",
  contacted: "crmDashboard.leadStatuses.contacted",
  working: "crmDashboard.leadStatuses.working",
  qualified: "crmDashboard.leadStatuses.qualified",
  nurturing: "crmDashboard.leadStatuses.nurturing",
  converted: "crmDashboard.leadStatuses.converted",
  disqualified: "crmDashboard.leadStatuses.disqualified",
  unqualified: "crmDashboard.leadStatuses.unqualified",
} as const;

function LeadStatusBadge({ status }: { status: string }) {
  const { t } = useTranslation("dashboard");
  const variant =
    (
      {
        new: "info",
        contacted: "purple",
        working: "warning",
        qualified: "success",
        nurturing: "info",
        converted: "brand",
        disqualified: "neutral",
        unqualified: "neutral",
      } as const
    )[status as "new"] ?? "neutral";
  const labelKey = LEAD_STATUS_KEY_MAP[status as keyof typeof LEAD_STATUS_KEY_MAP];
  return (
    <Badge variant={variant} className="capitalize">
      {labelKey ? t(labelKey) : status}
    </Badge>
  );
}

function PipelineSummary({
  data,
  loading,
  error,
  onRetry,
  tenantCurrency,
}: {
  data?: DashboardPipelineData;
  loading: boolean;
  error: boolean;
  onRetry: () => void;
  tenantCurrency: string;
}) {
  const { t } = useTranslation("dashboard");
  const stages = data?.stages ?? [];
  const max = Math.max(...stages.map((stage) => stage.count), 1);

  return (
    <Widget
      title={t("crmDashboard.widgets.pipelineSummary.title")}
      subtitle={t("crmDashboard.widgets.pipelineSummary.subtitle")}
      icon={Handshake}
      to="/deals"
    >
      {loading ? (
        <Loading />
      ) : error ? (
        <LoadError onRetry={onRetry} />
      ) : data?.state === "no_pipeline" ? (
        <Empty text={t("crmDashboard.widgets.pipelineSummary.noPipeline")} />
      ) : data?.state === "no_stages" ? (
        <Empty text={t("crmDashboard.widgets.pipelineSummary.noStages")} />
      ) : data ? (
        <div className="p-4 space-y-3">
          {data.state === "no_open_deals" && (
            <p className="text-base text-muted-foreground">
              {t("crmDashboard.widgets.pipelineSummary.noOpenDeals")}
            </p>
          )}
          {stages.map((s) => (
            <div key={s.id}>
              <div className="flex items-center justify-between text-xs mb-1">
                <span className="font-medium flex items-center gap-2">
                  <span
                    className="w-2 h-2 rounded-full"
                    style={{ background: s.color || "hsl(var(--accent))" }}
                  />
                  {data.pipelines.length > 1 ? `${s.pipelineName} · ${s.name}` : s.name}
                </span>
                <span className="text-muted-foreground text-right">
                  {s.count} ·{" "}
                  {s.totals.length
                    ? s.totals
                        .map((total) =>
                          formatMoney(Math.round(total.amount), total.currency, {
                            maximumFractionDigits: 0,
                          }),
                        )
                        .join(" · ")
                    : formatMoney(0, tenantCurrency, { maximumFractionDigits: 0 })}
                </span>
              </div>
              <div className="h-2 rounded-full bg-muted overflow-hidden">
                <div
                  className="h-full bg-gradient-to-r from-accent to-primary transition-all"
                  style={{ width: `${(s.count / max) * 100}%` }}
                />
              </div>
            </div>
          ))}
          {data.unassignedDeals > 0 && (
            <p className="text-xs text-muted-foreground">
              {t("crmDashboard.widgets.pipelineSummary.unassignedDeals", {
                count: data.unassignedDeals,
              })}
            </p>
          )}
        </div>
      ) : (
        <Empty text={t("crmDashboard.widgets.pipelineSummary.noData")} />
      )}
    </Widget>
  );
}

function AIInsights({
  newLeads,
  atRisk,
  overdue,
  pipelineTotals,
  loading,
  error,
  onRetry,
}: {
  newLeads: number;
  atRisk: number;
  overdue: number;
  pipelineTotals: DashboardPipelineData["totals"];
  loading: boolean;
  error: boolean;
  onRetry: () => void;
}) {
  const { t } = useTranslation("dashboard");
  const insights: Array<{ icon: typeof Sparkles; tone: string; title: string; body: string }> = [];
  if (newLeads > 0)
    insights.push({
      icon: TrendingUp,
      tone: "text-emerald-600 bg-(--brand-soft)",
      title: t("crmDashboard.aiInsights.freshLeadsTitle", { count: newLeads }),
      body: t("crmDashboard.aiInsights.freshLeadsBody"),
    });
  if (atRisk > 0)
    insights.push({
      icon: AlertTriangle,
      tone: "text-rose-600 bg-rose-500/10",
      title: t("crmDashboard.aiInsights.atRiskTitle", { count: atRisk }),
      body: t("crmDashboard.aiInsights.atRiskBody"),
    });
  if (overdue > 0)
    insights.push({
      icon: Clock,
      tone: "text-amber-600 bg-amber-500/10",
      title: t("crmDashboard.aiInsights.overdueTitle", { count: overdue }),
      body: t("crmDashboard.aiInsights.overdueBody"),
    });
  if (pipelineTotals.length > 0)
    insights.push({
      icon: DollarSign,
      tone: "text-primary bg-primary/10",
      title: t("crmDashboard.aiInsights.weightedPipelineTitle", {
        amount: pipelineTotals
          .map((total) =>
            formatMoney(Math.round(total.weighted), total.currency, { maximumFractionDigits: 0 }),
          )
          .join(" · "),
      }),
      body: t("crmDashboard.aiInsights.weightedPipelineBody", {
        amount: pipelineTotals
          .map((total) =>
            formatMoney(Math.round(total.amount), total.currency, { maximumFractionDigits: 0 }),
          )
          .join(" · "),
      }),
    });
  if (!insights.length)
    insights.push({
      icon: CheckCircle2,
      tone: "text-emerald-600 bg-(--brand-soft)",
      title: t("crmDashboard.aiInsights.allCaughtUpTitle"),
      body: t("crmDashboard.aiInsights.allCaughtUpBody"),
    });

  return (
    <section className="layer-2 overflow-hidden">
      <header className="px-4 py-3 border-b border-border flex items-center gap-2">
        <div className="w-7 h-7 rounded-control bg-gradient-to-br from-accent to-primary grid place-items-center">
          <Sparkles className="w-3.5 h-3.5 text-white" />
        </div>
        <div>
          <h3 className="font-display font-semibold text-base">
            {t("crmDashboard.aiInsights.title")}
          </h3>
          <p className="text-xs text-muted-foreground">
            {t("crmDashboard.aiInsights.subtitle")}
          </p>
        </div>
      </header>
      {loading ? (
        <Loading />
      ) : error ? (
        <LoadError onRetry={onRetry} />
      ) : (
        <ul className="p-3 space-y-2">
          {insights.map((i, idx) => (
            <li
              key={idx}
              className="flex items-start gap-3 p-3 rounded-control hover:bg-muted/40 transition"
            >
              <div className={`w-8 h-8 rounded-control grid place-items-center shrink-0 ${i.tone}`}>
                <i.icon className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <div className="text-base font-semibold">{i.title}</div>
                <div className="text-xs text-muted-foreground">{i.body}</div>
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function timeAgo(iso: string, locale = "en"): string {
  const s = Math.max(1, Math.floor((Date.now() - new Date(iso).getTime()) / 1000));
  const rtf = new Intl.RelativeTimeFormat(locale, { numeric: "auto", style: "narrow" });
  if (s < 60) return rtf.format(-s, "second");
  const m = Math.floor(s / 60);
  if (m < 60) return rtf.format(-m, "minute");
  const h = Math.floor(m / 60);
  if (h < 24) return rtf.format(-h, "hour");
  const dd = Math.floor(h / 24);
  if (dd < 7) return rtf.format(-dd, "day");
  return new Date(iso).toLocaleDateString(locale, { month: "short", day: "numeric" });
}

// silence unused-import lint for icons imported for type refs only
void Plus;
void customerInitials;
