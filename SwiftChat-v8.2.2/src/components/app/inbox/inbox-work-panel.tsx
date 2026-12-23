import { useMemo, useState, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { Link } from "@tanstack/react-router";
import { CalendarClock, CheckSquare2, KanbanSquare, Megaphone, Workflow, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { ScrollArea } from "@/components/ui/scroll-area";
import { useConversationTasks } from "@/hooks/use-conversation-tasks";
import { useTenantTimezone } from "@/hooks/use-timezone";
import { formatInTimezone } from "@/lib/datetime/timezone";
import { usePmProjects, usePmTasks } from "@/lib/project-management/client";
import { collectInboxDeadlines } from "@/lib/inbox/work-deadlines";
import { ProjectAutoUpdateDialog, useProjectAutoUpdateRule } from "./project-auto-update-dialog";

type Props = {
  conversationId: string;
  workspaceId: string;
  channel: string;
  recipient: string;
  onClose?: () => void;
};

function todayInTimezone(timezone: string | null | undefined) {
  const options: Intl.DateTimeFormatOptions = {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  };
  let parts: Intl.DateTimeFormatPart[];
  try {
    parts = new Intl.DateTimeFormat("en-US", {
      ...options,
      timeZone: timezone || "UTC",
    }).formatToParts(new Date());
  } catch {
    parts = new Intl.DateTimeFormat("en-US", { ...options, timeZone: "UTC" }).formatToParts(
      new Date(),
    );
  }
  const part = (kind: string) => parts.find((item) => item.type === kind)?.value ?? "00";
  return `${part("year")}-${part("month")}-${part("day")}`;
}

function formatWeekday(dayOfWeek: number, locale: string): string {
  const normalized = ((Math.trunc(dayOfWeek) % 7) + 7) % 7;
  return new Intl.DateTimeFormat(locale, { weekday: "long", timeZone: "UTC" }).format(
    new Date(Date.UTC(2024, 0, 7 + normalized)),
  );
}

export function InboxWorkPanel({
  conversationId,
  workspaceId,
  channel,
  recipient,
  onClose,
}: Props) {
  const { t, i18n } = useTranslation(["inbox", "common"]);
  const locale = i18n.language || "en";
  const [autoUpdateOpen, setAutoUpdateOpen] = useState(false);
  const autoUpdate = useProjectAutoUpdateRule(workspaceId, conversationId, channel === "email");
  const timezone = useTenantTimezone();
  const projects = usePmProjects(workspaceId);
  const projectTasks = usePmTasks(workspaceId);
  const crmTasks = useConversationTasks(conversationId);
  const deadlines = useMemo(
    () =>
      collectInboxDeadlines(
        projectTasks.data ?? [],
        projects.data ?? [],
        crmTasks.data ?? [],
        todayInTimezone(timezone),
        new Date().toISOString(),
      ),
    [projectTasks.data, projects.data, crmTasks.data, timezone],
  );
  const overdue = deadlines.filter((item) => item.overdue);
  const upcoming = deadlines.filter((item) => !item.overdue);

  return (
    <aside
      className="flex min-h-0 w-full flex-col border-l border-border"
      aria-label={t("workPanel.ariaLabel")}
    >
      <div className="flex h-12 shrink-0 items-center justify-between border-b border-border px-4">
        <div className="flex items-center gap-2 text-base font-semibold">
          <CalendarClock className="h-4 w-4 text-primary" />
          {t("workPanel.title")}
        </div>
        {onClose && (
          <Button
            variant="close"
            size="iconXS"
            onClick={onClose}
            aria-label={t("workPanel.closeAriaLabel")}
          >
            <X className="h-4 w-4" />
          </Button>
        )}
      </div>
      <ScrollArea className="flex-1">
        <div className="space-y-5 p-4">
          <section aria-label={t("workPanel.deadlines.ariaLabel")} className="space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="font-semibold uppercase text-[11px] text-muted-foreground">
                {t("workPanel.deadlines.title")}
              </h3>
              <Badge variant="secondary">
                {new Intl.NumberFormat(locale).format(deadlines.length)}
              </Badge>
            </div>
            {(projects.isLoading || projectTasks.isLoading || crmTasks.isLoading) && (
              <p className="text-xs text-muted-foreground">{t("workPanel.deadlines.loading")}</p>
            )}
            {(projects.isError || projectTasks.isError) && (
              <p className="text-xs text-destructive">
                {t("workPanel.deadlines.projectLoadError")}
              </p>
            )}
            {crmTasks.isError && (
              <p className="text-xs text-destructive">
                {t("workPanel.deadlines.conversationLoadError")}
              </p>
            )}
            {!projects.isLoading &&
              !projectTasks.isLoading &&
              !crmTasks.isLoading &&
              deadlines.length === 0 && (
                <p className="rounded-control border border-dashed border-border p-3 text-xs text-muted-foreground">
                  {t("workPanel.deadlines.empty")}
                </p>
              )}
            {overdue.length > 0 && (
              <DeadlineGroup
                title={t("workPanel.deadlines.overdue")}
                items={overdue}
                timezone={timezone}
              />
            )}
            {upcoming.length > 0 && (
              <DeadlineGroup
                title={t("workPanel.deadlines.upcoming")}
                items={upcoming.slice(0, 12)}
                timezone={timezone}
              />
            )}
          </section>

          <section
            className="space-y-2 border-t border-border pt-4"
            aria-label={t("workPanel.reminders.ariaLabel")}
          >
            <h3 className="font-semibold uppercase text-[11px] text-muted-foreground">
              {t("workPanel.reminders.title")}
            </h3>
            <p className="text-xs leading-5 text-muted-foreground">
              {t("workPanel.reminders.description")}
            </p>
            <Button asChild size="sm" variant="outline" className="w-full justify-start gap-2">
              <Link to="/settings/task-reminders">
                <CalendarClock className="h-4 w-4" />
                {t("workPanel.reminders.configure")}
              </Link>
            </Button>
          </section>

          <section
            className="space-y-2 border-t border-border pt-4"
            aria-label={t("workPanel.clientUpdates.ariaLabel")}
          >
            <h3 className="font-semibold uppercase text-[11px] text-muted-foreground">
              {t("workPanel.clientUpdates.title")}
            </h3>
            {channel === "email" ? (
              <>
                <p className="text-xs leading-5 text-muted-foreground">
                  {t("workPanel.clientUpdates.description")}
                </p>
                {autoUpdate.isLoading && (
                  <p className="text-xs text-muted-foreground">
                    {t("workPanel.clientUpdates.loading")}
                  </p>
                )}
                {autoUpdate.isError && (
                  <p className="text-xs text-destructive">
                    {t("workPanel.clientUpdates.loadError")}
                  </p>
                )}
                {autoUpdate.data && (
                  <p className="text-xs font-medium">
                    {t("workPanel.clientUpdates.scheduleSummary", {
                      status: autoUpdate.data.enabled
                        ? t("common:status.enabled")
                        : t("workPanel.clientUpdates.paused"),
                      project: autoUpdate.data.project_id
                        ? ((projects.data ?? []).find(
                            (project) => project.id === autoUpdate.data?.project_id,
                          )?.name ?? t("workPanel.clientUpdates.projectFallback"))
                        : t("workPanel.clientUpdates.projectFallback"),
                      weekday: formatWeekday(autoUpdate.data.day_of_week, locale),
                      time: `${String(autoUpdate.data.hour_utc).padStart(2, "0")}:00 UTC`,
                    })}
                  </p>
                )}
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  className="w-full justify-start gap-2"
                  onClick={() => setAutoUpdateOpen(true)}
                >
                  <CalendarClock className="h-4 w-4" />
                  {autoUpdate.data
                    ? t("workPanel.clientUpdates.manage")
                    : t("workPanel.clientUpdates.setup")}
                </Button>
              </>
            ) : (
              <p className="text-xs leading-5 text-muted-foreground">
                {t("workPanel.clientUpdates.nonEmailHint")}
              </p>
            )}
          </section>

          <section
            className="space-y-2 border-t border-border pt-4"
            aria-label={t("workPanel.tools.ariaLabel")}
          >
            <h3 className="font-semibold uppercase text-[11px] text-muted-foreground">
              {t("workPanel.tools.title")}
            </h3>
            <ToolLink
              to="/projects"
              icon={<KanbanSquare className="h-4 w-4" />}
              label={t("workPanel.tools.projects")}
            />
            <ToolLink
              to="/projects/tasks"
              icon={<CheckSquare2 className="h-4 w-4" />}
              label={t("workPanel.tools.projectTasks")}
            />
            <ToolLink
              to="/tasks"
              icon={<CheckSquare2 className="h-4 w-4" />}
              label={t("workPanel.tools.crmTasks")}
            />
            <ToolLink
              to="/campaigns"
              icon={<Megaphone className="h-4 w-4" />}
              label={t("workPanel.tools.marketingCampaigns")}
            />
            <ToolLink
              to="/automations"
              icon={<Workflow className="h-4 w-4" />}
              label={t("workPanel.tools.automations")}
            />
          </section>
        </div>
      </ScrollArea>
      {channel === "email" && (
        <ProjectAutoUpdateDialog
          open={autoUpdateOpen}
          onOpenChange={setAutoUpdateOpen}
          workspaceId={workspaceId}
          conversationId={conversationId}
          recipient={recipient}
        />
      )}
    </aside>
  );
}

function DeadlineGroup({
  title,
  items,
  timezone,
}: {
  title: string;
  items: ReturnType<typeof collectInboxDeadlines>;
  timezone: string | null | undefined;
}) {
  const { t, i18n } = useTranslation("inbox");
  const locale = i18n.language || "en";
  return (
    <div className="space-y-1.5">
      <h4 className="text-xs font-medium">{title}</h4>
      {items.map((item) => (
        <Link
          key={`${item.kind}-${item.id}`}
          to={item.kind === "project" ? "/projects/$projectId" : "/tasks"}
          params={item.kind === "project" ? { projectId: item.projectId! } : undefined}
          search={{ taskId: undefined }}
          className="block layer-2 control-focus px-3 py-2 text-xs transition-colors hover:bg-[var(--bg-row-hover)]"
        >
          <span className="block truncate font-medium text-foreground">{item.title}</span>
          <span className="mt-0.5 block truncate text-muted-foreground">
            {item.projectName ?? t("workPanel.deadlines.crmFollowUp")} ·{" "}
            {item.kind === "project"
              ? item.due
              : formatInTimezone(
                  item.due,
                  timezone,
                  { dateStyle: "medium", timeStyle: "short" },
                  locale,
                )}
          </span>
        </Link>
      ))}
    </div>
  );
}

function ToolLink({
  to,
  icon,
  label,
}: {
  to: "/projects" | "/projects/tasks" | "/tasks" | "/campaigns" | "/automations";
  icon: ReactNode;
  label: string;
}) {
  return (
    <Button asChild variant="ghost" size="sm" className="w-full justify-start gap-2 text-xs">
      <Link to={to}>
        {icon}
        {label}
      </Link>
    </Button>
  );
}
