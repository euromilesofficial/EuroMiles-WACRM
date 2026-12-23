import { useMemo, useState } from "react";
import { RefreshControl, ScrollView, View } from "react-native";
import { Stack } from "expo-router";
import { useQuery } from "@tanstack/react-query";
import { Screen } from "@/components/Screen";
import { ListRow, MetricCard, SectionCard } from "@/components/DashboardKit";
import {
  Badge,
  Card,
  EmptyState,
  FilterDropdown,
  IconBadge,
  SectionHeader,
  Surface,
  type FilterOption,
} from "@/components/ui";
import { useTheme } from "@/theme/ThemeProvider";
import { useAuth } from "@/auth/AuthProvider";
import { useAppStore } from "@/stores/appStore";
import { fetchMyTasks } from "@/api/dashboard";

type TaskFilter = "all" | "overdue" | "high";

type TaskItem = {
  id: string;
  title: string;
  status?: string | null;
  priority?: string | null;
  due_date?: string | null;
};

const FILTER_OPTIONS: FilterOption<TaskFilter>[] = [
  { key: "all", label: "All open tasks", icon: "checkbox-outline" },
  { key: "overdue", label: "Overdue only", icon: "alert-circle-outline" },
  { key: "high", label: "High priority", icon: "flame-outline" },
];

const SECTION_TITLE: Record<TaskFilter, string> = {
  all: "Open tasks",
  overdue: "Overdue tasks",
  high: "High priority",
};

function isTaskOverdue(dueDate?: string | null): boolean {
  if (!dueDate) return false;
  const ms = new Date(dueDate).getTime();
  return !Number.isNaN(ms) && ms < Date.now();
}

function isHighPriority(priority?: string | null): boolean {
  const p = (priority ?? "").toLowerCase();
  return p === "high" || p === "urgent";
}

export default function TasksDashboard() {
  const t = useTheme();
  const { user } = useAuth();
  const wid = useAppStore((s) => s.activeWorkspace);
  const [filter, setFilter] = useState<TaskFilter>("all");

  const q = useQuery({
    queryKey: ["dashboard", "tasks", wid, user?.id],
    queryFn: () => fetchMyTasks(wid!, user!.id),
    enabled: Boolean(wid && user),
  });

  const items = useMemo(() => (q.data ?? []) as TaskItem[], [q.data]);
  const overdueCount = useMemo(
    () => items.filter((item) => isTaskOverdue(item.due_date)).length,
    [items],
  );
  const highCount = useMemo(
    () => items.filter((item) => isHighPriority(item.priority)).length,
    [items],
  );

  const filtered = useMemo(() => {
    if (filter === "overdue") return items.filter((item) => isTaskOverdue(item.due_date));
    if (filter === "high") return items.filter((item) => isHighPriority(item.priority));
    return items;
  }, [items, filter]);

  return (
    <Screen style={{ padding: 0 }}>
      <Stack.Screen
        options={{
          title: "My tasks",
          headerStyle: { backgroundColor: t.surfaces.header.background },
          headerShadowVisible: false,
        }}
      />

      <View
        style={{
          backgroundColor: t.surfaces.header.background,
          borderBottomWidth: 1,
          borderBottomColor: t.colors.hairline,
          paddingHorizontal: 12,
          paddingVertical: 10,
          flexDirection: "row",
          alignItems: "center",
          gap: 8,
        }}
      >
        <FilterDropdown
          title="Filter tasks"
          value={filter}
          options={FILTER_OPTIONS}
          onChange={setFilter}
          isDefault={filter === "all"}
          iconColor={t.colors.primary}
          trailingIcon="chevron"
          height={38}
          rightBadge={filtered.length > 0 ? filtered.length : undefined}
          fullWidth
        />
      </View>

      <ScrollView
        style={{ flex: 1, backgroundColor: t.colors.background }}
        contentContainerStyle={{ padding: t.spacing.lg, gap: t.spacing.lg, paddingBottom: 32 }}
        refreshControl={
          <RefreshControl
            refreshing={q.isFetching && !q.isPending}
            onRefresh={() => void q.refetch()}
            tintColor={t.colors.primary}
          />
        }
      >
        <SectionHeader title="Task summary" subtitle="Assigned to you" />

        <Surface level={1} padded>
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: t.spacing.sm, minWidth: 0 }}>
            <MetricCard
              label="Open tasks"
              icon="checkbox-outline"
              tone="brand"
              loading={q.isPending}
              value={items.length}
              hint={highCount > 0 ? `${highCount} high priority` : "All caught up"}
            />
            <MetricCard
              label="Overdue"
              icon="alert-circle-outline"
              tone={overdueCount > 0 ? "rose" : "emerald"}
              hintTone={overdueCount > 0 ? "down" : "muted"}
              hint={overdueCount > 0 ? "Needs attention" : "On schedule"}
              loading={q.isPending}
              value={overdueCount}
            />
          </View>
        </Surface>

        {q.isError ? (
          <Card>
            <EmptyState
              compact
              icon="alert-circle-outline"
              text="Could not load tasks"
              subtitle={q.error instanceof Error ? q.error.message : "Pull down or tap retry."}
              actionLabel="Retry"
              onAction={() => {
                void q.refetch();
              }}
            />
          </Card>
        ) : (
          <SectionCard
            title={SECTION_TITLE[filter]}
            subtitle={`${filtered.length} ${filtered.length === 1 ? "task" : "tasks"}`}
          >
            {q.isPending || filtered.length === 0 ? (
              <EmptyState
                compact
                icon="checkmark-done-outline"
                loading={q.isPending}
                text={
                  q.isPending
                    ? "Loading tasks…"
                    : filter === "overdue"
                      ? "No overdue tasks"
                      : filter === "high"
                        ? "No high-priority tasks"
                        : "Nothing due — enjoy the calm."
                }
                actionLabel={!q.isPending && filter !== "all" ? "Show all tasks" : undefined}
                onAction={!q.isPending && filter !== "all" ? () => setFilter("all") : undefined}
              />
            ) : (
              filtered.map((task, idx) => {
                const due = task.due_date ? new Date(task.due_date) : null;
                const validDue = Boolean(due && !Number.isNaN(due.getTime()));
                const overdue = isTaskOverdue(task.due_date);
                const priorityTone = isHighPriority(task.priority) ? "warning" : "neutral";
                return (
                  <ListRow
                    key={task.id}
                    last={idx === filtered.length - 1}
                    left={
                      <IconBadge
                        icon="checkbox-outline"
                        tone={overdue ? "rose" : priorityTone === "warning" ? "amber" : "brand"}
                        size={32}
                      />
                    }
                    title={task.title}
                    subtitle={validDue && due ? `Due ${due.toLocaleDateString()}` : "No due date"}
                    right={
                      <View style={{ flexDirection: "row", gap: 6, flexShrink: 0 }}>
                        {task.priority ? (
                          <Badge label={task.priority} tone={priorityTone} dot size="xs" />
                        ) : null}
                        {overdue ? (
                          <Badge label="Overdue" tone="destructive" dot size="xs" />
                        ) : null}
                      </View>
                    }
                  />
                );
              })
            )}
          </SectionCard>
        )}
      </ScrollView>
    </Screen>
  );
}
