import { createFileRoute } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { AppTopbar } from "@/components/app/app-topbar";
import { Card, CardContent } from "@/components/ui/card";
import { KpiTile } from "@/components/ui/pro-patterns";
import { Button } from "@/components/ui/button";
import { ExpandableSearch } from "@/components/ui/expandable-search";
import { FiltersPopover, FilterField } from "@/components/ui/filters-popover";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import {
  Plus,
  ListTodo,
  Calendar as CalendarIcon,
  History,
  Settings2,
  Clock,
  AlertTriangle,
  CheckCircle2,
} from "lucide-react";
import {
  useSalesActivities,
  useRealtimeActivities,
  ACTIVITY_TYPE_META,
  type ActivityType,
  type SalesActivity,
  type ActivityFilters,
} from "@/hooks/use-sales-activities";
import { useAuth } from "@/hooks/use-auth";
import { ActivityFormDialog } from "@/components/app/activities/activity-form-dialog";
import { ActivityCard } from "@/components/app/activities/activity-card";
import { ActivityCalendar } from "@/components/app/activities/activity-calendar";
import { ActivityTimelineView } from "@/components/app/activities/activity-timeline-view";
import { CalendarAccountsPanel } from "@/components/app/activities/calendar-accounts-panel";
import { useTranslation } from "react-i18next";

export const Route = createFileRoute("/_authenticated/activities")({
  component: ActivitiesPage,
  staticData: { breadcrumb: "Activities" },
  head: () => ({
    meta: [
      { title: "Sales Activities" },
      {
        name: "description",
        content:
          "Plan calls, meetings, tasks, emails, and WhatsApp follow-ups with calendar, agenda, and daily/weekly/monthly planners.",
      },
    ],
  }),
});

type PlannerView = "day" | "week" | "month" | "agenda";

function ActivitiesPage() {
  const { t: tx } = useTranslation("features");
  const { user } = useAuth();
  useRealtimeActivities();

  const [search, setSearch] = useState("");
  const [typeFilter, setTypeFilter] = useState<ActivityType | "all">("all");
  const [assigneeFilter, setAssigneeFilter] = useState<"me" | "all">("me");
  const [tab, setTab] = useState<"planner" | "list" | "timeline" | "settings">("planner");
  const [plannerView, setPlannerView] = useState<PlannerView>("week");
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<SalesActivity | null>(null);
  const [defaults, setDefaults] = useState<Partial<SalesActivity> | undefined>();

  const filters: ActivityFilters = useMemo(
    () => ({
      types: typeFilter === "all" ? undefined : [typeFilter],
      assignee: assigneeFilter,
      search: search || undefined,
    }),
    [typeFilter, assigneeFilter, search],
  );

  const { data: activities = [], isLoading } = useSalesActivities(filters);

  const stats = useMemo(() => {
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const tomorrow = new Date(today);
    tomorrow.setDate(tomorrow.getDate() + 1);
    const inWeek = new Date(today);
    inWeek.setDate(inWeek.getDate() + 7);
    let todayCount = 0,
      overdue = 0,
      upcoming = 0,
      completedWeek = 0;
    for (const a of activities) {
      if (a.status === "completed") {
        if (a.completed_at && new Date(a.completed_at) >= today) completedWeek++;
        continue;
      }
      if (!a.start_at) continue;
      const d = new Date(a.start_at);
      if (d < today && (a.status === "planned" || a.status === "in_progress")) overdue++;
      else if (d >= today && d < tomorrow) todayCount++;
      else if (d >= tomorrow && d <= inWeek) upcoming++;
    }
    return { todayCount, overdue, upcoming, completedWeek };
  }, [activities]);

  const openCreate = (d?: Partial<SalesActivity>) => {
    setEditing(null);
    setDefaults(d);
    setFormOpen(true);
  };
  const openEdit = (a: SalesActivity) => {
    // strip synthetic id suffix from recurrence expansion
    const clean = a.id.includes("::") ? { ...a, id: a.id.split("::")[0] } : a;
    setEditing(clean);
    setDefaults(undefined);
    setFormOpen(true);
  };

  return (
    <>
      <AppTopbar
        title={tx("activitiesPage.salesActivities")}
        subtitle={tx("activitiesPage.planEveryTouchpointAcrossYour")}
        actions={
          <Button onClick={() => openCreate()} size="sm" className="gap-2 rounded-full">
            <Plus className="h-4 w-4" />
            {tx("activitiesPage.newActivity")}
          </Button>
        }
      />
      <div className="p-6 space-y-6 max-w-7xl w-full mx-auto">
        {/* KPI cards */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
          <StatCard
            label={tx("activitiesPage.today")}
            value={stats.todayCount}
            icon={<CalendarIcon className="h-4 w-4" />}
            tone="text-primary"
          />
          <StatCard
            label={tx("activitiesPage.overdue")}
            value={stats.overdue}
            icon={<AlertTriangle className="h-4 w-4" />}
            tone="text-red-500"
          />
          <StatCard
            label={tx("activitiesPage.next7Days")}
            value={stats.upcoming}
            icon={<Clock className="h-4 w-4" />}
            tone="text-blue-500"
          />
          <StatCard
            label={tx("activitiesPage.completedToday")}
            value={stats.completedWeek}
            icon={<CheckCircle2 className="h-4 w-4" />}
            tone="text-emerald-500"
          />
        </div>

        {/* Tabs */}
        <Tabs value={tab} onValueChange={(v) => setTab(v as typeof tab)}>
          {/* One toolbar row: view tabs left, search + filters right */}
          <div className="flex flex-wrap items-center gap-2">
            <TabsList>
              <TabsTrigger value="planner" className="gap-1.5">
                <CalendarIcon className="h-4 w-4" />
                {tx("activitiesPage.planner")}
              </TabsTrigger>
              <TabsTrigger value="list" className="gap-1.5">
                <ListTodo className="h-4 w-4" />
                {tx("activitiesPage.list")}
              </TabsTrigger>
              <TabsTrigger value="timeline" className="gap-1.5">
                <History className="h-4 w-4" />
                {tx("activitiesPage.timeline")}
              </TabsTrigger>
              <TabsTrigger value="settings" className="gap-1.5">
                <Settings2 className="h-4 w-4" />
                {tx("activitiesPage.sync")}
              </TabsTrigger>
            </TabsList>
            <div className="ml-auto flex items-center gap-2">
              <ExpandableSearch
                value={search}
                onChange={setSearch}
                placeholder={tx("activitiesPage.searchActivities")}
              />
              <FiltersPopover
                count={(typeFilter !== "all" ? 1 : 0) + (assigneeFilter !== "me" ? 1 : 0)}
                onClear={() => {
                  setTypeFilter("all");
                  setAssigneeFilter("me");
                }}
                label={tx("activitiesPage.filters", { defaultValue: "Filters" })}
                clearLabel={tx("activitiesPage.clearFilters", { defaultValue: "Clear filters" })}
              >
                <FilterField label={tx("activitiesPage.type", { defaultValue: "Type" })}>
                  <Select
                    value={typeFilter}
                    onValueChange={(v) => setTypeFilter(v as ActivityType | "all")}
                  >
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">{tx("activitiesPage.allTypes")}</SelectItem>
                      {(Object.keys(ACTIVITY_TYPE_META) as ActivityType[]).map((t) => (
                        <SelectItem key={t} value={t}>
                          {ACTIVITY_TYPE_META[t].label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </FilterField>
                <FilterField label={tx("activitiesPage.assignee", { defaultValue: "Assignee" })}>
                  <Select
                    value={assigneeFilter}
                    onValueChange={(v) => setAssigneeFilter(v as "me" | "all")}
                  >
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="me">{tx("activitiesPage.assignedToMe")}</SelectItem>
                      <SelectItem value="all">{tx("activitiesPage.everyone")}</SelectItem>
                    </SelectContent>
                  </Select>
                </FilterField>
              </FiltersPopover>
            </div>
          </div>

          <TabsContent value="planner" className="mt-3">
            <ActivityCalendar
              activities={activities}
              view={plannerView}
              onViewChange={setPlannerView}
              onSelectActivity={openEdit}
              onSelectSlot={(d) => openCreate({ start_at: d.toISOString(), type: "meeting" })}
            />
          </TabsContent>

          <TabsContent value="list" className="mt-3">
            {isLoading ? (
              <Card className="p-12 text-center text-muted-foreground">
                {tx("activitiesPage.loading")}
              </Card>
            ) : activities.length === 0 ? (
              <Card className="p-12 text-center">
                <p className="text-muted-foreground mb-4">
                  {tx("activitiesPage.noActivitiesMatchYourFilters")}
                </p>
                <Button onClick={() => openCreate()} variant="outline">
                  {tx("activitiesPage.createYourFirstActivity")}
                </Button>
              </Card>
            ) : (
              <div className="grid gap-2 md:grid-cols-2 xl:grid-cols-3">
                {activities.map((a) => (
                  <ActivityCard key={a.id} activity={a} onClick={openEdit} />
                ))}
              </div>
            )}
          </TabsContent>

          <TabsContent value="timeline" className="mt-3">
            <ActivityTimelineView activities={activities} onSelect={openEdit} />
          </TabsContent>

          <TabsContent value="settings" className="mt-3 space-y-4 max-w-2xl">
            <CalendarAccountsPanel />
            <Card>
              <CardContent className="p-4 text-base space-y-2">
                <p className="font-medium">{tx("activitiesPage.calendarSyncArchitecture")}</p>
                <ul className="text-muted-foreground space-y-1 list-disc pl-5">
                  <li>
                    {tx("activitiesPage.everyActivityHas")}{" "}
                    <code className="text-xs">external_provider</code>,{" "}
                    <code className="text-xs">external_calendar_id</code>
                    {tx("activitiesPage.and")} <code className="text-xs">external_event_id</code>{" "}
                    {tx("activitiesPage.columnsForTwoWayMapping")}
                  </li>
                  <li>{tx("activitiesPage.perUserCalendarAccountsHold")}</li>
                  <li>{tx("activitiesPage.backgroundWorkersPollChangesAnd")}</li>
                  <li>{tx("activitiesPage.recurringActivitiesExpandClientSide")}</li>
                </ul>
              </CardContent>
            </Card>
          </TabsContent>
        </Tabs>

        {user && (
          <ActivityFormDialog
            open={formOpen}
            onOpenChange={setFormOpen}
            activity={editing}
            defaults={defaults}
          />
        )}
      </div>
    </>
  );
}

function StatCard({
  label,
  value,
  icon,
  tone,
}: {
  label: string;
  value: number;
  icon: React.ReactNode;
  tone: string;
}) {
  const kpiTone = tone.includes("red")
    ? "rose"
    : tone.includes("blue")
      ? "blue"
      : tone.includes("emerald")
        ? "emerald"
        : "brand";
  return <KpiTile className="p-4" label={label} value={value} icon={icon} tone={kpiTone} />;
}
