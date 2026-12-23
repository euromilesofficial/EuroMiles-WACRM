import { useState } from "react";
import { View, Pressable, ScrollView, RefreshControl, Alert } from "react-native";
import { Text } from "@/components/AppText";
import { useQuery } from "@tanstack/react-query";
import { Stack, useLocalSearchParams, router } from "expo-router";
import * as Haptics from "expo-haptics";
import { Screen } from "@/components/Screen";
import { Button } from "@/components/Button";
import { Input } from "@/components/Input";
import { ListRow, ProgressRow, SectionCard } from "@/components/DashboardKit";
import { useTheme } from "@/theme/ThemeProvider";
import {
  Badge,
  Card,
  EmptyState,
  FilterDropdown,
  Icon,
  IconBadge,
  InlineButton,
  Surface,
  statusTone,
  type FilterOption,
} from "@/components/ui";
import { useAuth } from "@/auth/AuthProvider";
import { useRealtimeTable } from "@/realtime/useRealtimeTable";
import { queryClient } from "@/api/queryClient";
import {
  getDeal,
  listStages,
  listQuotes,
  listInvoices,
  listAppointments,
  moveDealToStage,
  createFollowUpTask,
  formatCurrency,
} from "@/api/sales";
import { listTasks, listNotes, addNote, completeTask } from "@/api/crm";

export default function DealDetail() {
  const t = useTheme();
  const { user } = useAuth();
  const { id } = useLocalSearchParams<{ id: string }>();
  const dealId = String(id);
  const [noteBody, setNoteBody] = useState("");
  const [savingNote, setSavingNote] = useState(false);

  useRealtimeTable("deals", ["sales", "deal", dealId], `id=eq.${dealId}`);
  useRealtimeTable("tasks", ["crm", "tasks", dealId], `deal_id=eq.${dealId}`);
  useRealtimeTable("notes", ["crm", "notes", dealId], `deal_id=eq.${dealId}`);
  useRealtimeTable("quotes", ["sales", "quotes", dealId], `deal_id=eq.${dealId}`);
  useRealtimeTable("invoices", ["sales", "invoices", dealId], `deal_id=eq.${dealId}`);

  const deal = useQuery({ queryKey: ["sales", "deal", dealId], queryFn: () => getDeal(dealId) });
  const stages = useQuery({
    queryKey: ["sales", "stages", deal.data?.pipeline_id],
    queryFn: () => (deal.data?.pipeline_id ? listStages(deal.data.pipeline_id) : Promise.resolve([])),
    enabled: !!deal.data?.pipeline_id,
  });
  const tasks = useQuery({
    queryKey: ["crm", "tasks", dealId],
    queryFn: () => listTasks({ dealId }),
  });
  const notes = useQuery({
    queryKey: ["crm", "notes", dealId],
    queryFn: () => listNotes({ dealId }),
  });
  const quotes = useQuery({
    queryKey: ["sales", "quotes", dealId],
    queryFn: () => listQuotes({ dealId }),
  });
  const invoices = useQuery({
    queryKey: ["sales", "invoices", dealId],
    queryFn: () => listInvoices({ dealId }),
  });
  const appts = useQuery({
    queryKey: ["sales", "appts", dealId],
    queryFn: () =>
      listAppointments({
        from: new Date(Date.now() - 30 * 864e5).toISOString(),
        to: new Date(Date.now() + 60 * 864e5).toISOString(),
      }),
  });

  if (deal.isLoading) {
    return (
      <Screen>
        <EmptyState loading text="Loading deal…" />
      </Screen>
    );
  }
  if (deal.isError) {
    return (
      <Screen>
        <EmptyState
          icon="alert-circle-outline"
          text="Could not load deal"
          subtitle={deal.error instanceof Error ? deal.error.message : "Pull down or tap retry."}
          actionLabel="Retry"
          onAction={() => {
            void deal.refetch();
          }}
        />
      </Screen>
    );
  }
  if (!deal.data) {
    return (
      <Screen>
        <EmptyState
          icon="briefcase-outline"
          text="Deal not found"
          actionLabel="Go back"
          onAction={() => router.back()}
        />
      </Screen>
    );
  }

  const d = deal.data;
  const stageList = stages.data ?? [];
  const currentStage = stageList.find((s) => s.id === d.stage_id);
  const rawProb = Number(currentStage?.probability ?? d.probability ?? 0);
  const stageProb = Number.isFinite(rawProb)
    ? Math.max(0, Math.min(100, Math.round(rawProb)))
    : 0;
  const stageOptions: FilterOption<string>[] = stageList.map((s) => ({
    key: s.id,
    label: s.name,
    subtitle: `${Math.round(Number(s.probability ?? 0))}% win probability`,
    icon: s.is_won
      ? "checkmark-circle-outline"
      : s.is_lost
        ? "close-circle-outline"
        : "git-branch-outline",
  }));
  const matchingAppts = (appts.data ?? []).filter((a) => a.contact_id === d.contact_id).slice(0, 3);
  const quoteList = (quotes.data ?? []).slice(0, 3);
  const invoiceList = (invoices.data ?? []).slice(0, 3);
  const taskList = tasks.data ?? [];
  const noteList = notes.data ?? [];
  const refreshing =
    (deal.isFetching && !deal.isPending) ||
    (tasks.isFetching && !tasks.isPending) ||
    (notes.isFetching && !notes.isPending);

  const refreshAll = () => {
    void Promise.all([
      deal.refetch(),
      stages.refetch(),
      tasks.refetch(),
      notes.refetch(),
      quotes.refetch(),
      invoices.refetch(),
      appts.refetch(),
    ]);
  };

  const changeStage = async (stageId: string) => {
    if (!stageId || stageId === d.stage_id) return;
    Haptics.selectionAsync().catch(() => {});
    const prev = d;
    queryClient.setQueryData(["sales", "deal", dealId], { ...d, stage_id: stageId });
    try {
      await moveDealToStage(dealId, stageId);
      queryClient.invalidateQueries({ queryKey: ["sales"] });
    } catch (e) {
      queryClient.setQueryData(["sales", "deal", dealId], prev);
      Alert.alert(
        "Could not update stage",
        e instanceof Error ? e.message : "Please try again.",
      );
    }
  };

  const addFollowUp = async (days: number) => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    const due = new Date(Date.now() + days * 864e5).toISOString();
    try {
      const res = await createFollowUpTask({
        title: `Follow up on ${d.name}`,
        due_date: due,
        deal_id: dealId,
        contact_id: d.contact_id,
        assignee_id: user?.id ?? null, // mapped to tasks.assigned_to in buildTaskInsert
        priority: "normal",
      });
      queryClient.invalidateQueries({ queryKey: ["crm", "tasks", dealId] });
      Alert.alert(
        res.queued ? "Follow-up saved offline" : "Follow-up scheduled",
        `Reminder set for ${new Date(due).toLocaleDateString()}`,
      );
    } catch (e) {
      Alert.alert(
        "Could not schedule follow-up",
        e instanceof Error ? e.message : "Please try again.",
      );
    }
  };

  const saveNote = async () => {
    const body = noteBody.trim();
    if (!body || savingNote) return;
    setSavingNote(true);
    setNoteBody("");
    try {
      const res = await addNote({
        body,
        deal_id: dealId,
        contact_id: d.contact_id,
        author_id: user?.id ?? null,
      });
      queryClient.invalidateQueries({ queryKey: ["crm", "notes", dealId] });
      if (res.queued) {
        Alert.alert("Saved offline", "Note will sync when you reconnect.");
      }
    } catch (e) {
      setNoteBody(body);
      Alert.alert("Could not save note", e instanceof Error ? e.message : "Please try again.");
    } finally {
      setSavingNote(false);
    }
  };

  return (
    <Screen style={{ padding: 0 }}>
      <Stack.Screen options={{ title: d.name }} />
      <ScrollView
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ padding: t.spacing.lg, paddingBottom: 40, gap: t.spacing.md }}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={refreshAll}
            tintColor={t.colors.primary}
          />
        }
      >
        {/* Hero summary inside Surface level 1 */}
        <Surface level={1} padded style={{ gap: t.spacing.sm }}>
          <Card padded style={{ gap: 10 }}>
            <View style={{ flexDirection: "row", alignItems: "flex-start", gap: 12 }}>
              <IconBadge icon="briefcase-outline" tone="emerald" size={40} />
              <View style={{ flex: 1, minWidth: 0, gap: 4 }}>
                <Text style={[t.typography.h2, { color: t.colors.foreground }]} numberOfLines={2}>
                  {d.name}
                </Text>
                <View style={{ flexDirection: "row", alignItems: "center", flexWrap: "wrap", gap: 8 }}>
                  <Text style={[t.typography.h2, t.tabularNums, { color: t.colors.primary }]}>
                    {formatCurrency(d.amount, d.currency)}
                  </Text>
                  {currentStage ? (
                    <Badge
                      label={`${currentStage.name} · ${Math.round(Number(currentStage.probability ?? 0))}%`}
                      tone="primary"
                      dot
                      size="xs"
                    />
                  ) : null}
                </View>
                {d.expected_close_date ? (
                  <Text
                    style={[t.typography.small, t.tabularNums, { color: t.colors.mutedFg }]}
                    numberOfLines={1}
                  >
                    Expected close {new Date(d.expected_close_date).toLocaleDateString()}
                  </Text>
                ) : null}
              </View>
            </View>
            {currentStage || d.probability != null ? (
              <ProgressRow
                label="Win probability"
                value={stageProb}
                max={100}
                valueLabel={`${stageProb}%`}
                tone={stageProb >= 70 ? "emerald" : stageProb >= 40 ? "brand" : "amber"}
              />
            ) : null}
          </Card>
        </Surface>

        {/* Stage selector */}
        <SectionCard title="Stage">
          {stages.isError ? (
            <EmptyState
              compact
              icon="alert-circle-outline"
              text="Could not load stages"
              actionLabel="Retry"
              onAction={() => {
                void stages.refetch();
              }}
            />
          ) : stages.isLoading && stageOptions.length === 0 ? (
            <Text style={[t.typography.small, { color: t.colors.mutedFg }]}>Loading stages…</Text>
          ) : stageOptions.length === 0 ? (
            <Text style={[t.typography.small, { color: t.colors.mutedFg }]}>
              No stages configured for this pipeline.
            </Text>
          ) : (
            <View style={{ flexDirection: "row", alignItems: "center", minWidth: 0 }}>
              <FilterDropdown
                title="Move stage"
                value={d.stage_id ?? ""}
                placeholder="Select stage"
                options={stageOptions}
                onChange={(stageId) => {
                  void changeStage(stageId);
                }}
                isDefault={false}
                icon="git-branch-outline"
                iconColor={t.colors.primary}
                trailingIcon="chevron"
                height={40}
                fullWidth
              />
            </View>
          )}
        </SectionCard>

        {/* Follow-ups */}
        <SectionCard title="Quick follow-up">
          <View style={{ flexDirection: "row", gap: 8, flexWrap: "wrap" }}>
            {[1, 3, 7, 14].map((d2) => (
              <InlineButton
                key={d2}
                title={`+${d2}d`}
                icon="alarm-outline"
                onPress={() => {
                  void addFollowUp(d2);
                }}
              />
            ))}
          </View>
        </SectionCard>

        {/* Tasks */}
        <SectionCard title={`Tasks (${taskList.length})`}>
          {tasks.isError ? (
            <EmptyState
              compact
              icon="alert-circle-outline"
              text="Could not load tasks"
              actionLabel="Retry"
              onAction={() => {
                void tasks.refetch();
              }}
            />
          ) : taskList.length === 0 ? (
            <EmptyState compact icon="checkbox-outline" text="No tasks yet." />
          ) : (
            taskList.map((task, idx, arr) => {
              const done = task.status === "completed";
              return (
                <Pressable
                  key={task.id}
                  onPress={async () => {
                    if (done) return;
                    Haptics.selectionAsync().catch(() => {});
                    try {
                      await completeTask(task.id);
                      queryClient.invalidateQueries({ queryKey: ["crm", "tasks", dealId] });
                    } catch (e) {
                      Alert.alert(
                        "Could not complete task",
                        e instanceof Error ? e.message : "Please try again.",
                      );
                    }
                  }}
                  style={({ pressed }) => ({
                    flexDirection: "row",
                    alignItems: "center",
                    paddingVertical: 10,
                    paddingHorizontal: 4,
                    borderRadius: t.radius.sm,
                    backgroundColor: pressed ? t.colors.muted : "transparent",
                    borderBottomWidth: idx === arr.length - 1 ? 0 : 1,
                    borderBottomColor: t.colors.hairline,
                    gap: 10,
                  })}
                >
                  <View style={{ flexShrink: 0 }}>
                    <Icon
                      name={done ? "checkbox" : "square-outline"}
                      size="md"
                      color={done ? t.colors.primary : t.colors.mutedFg}
                    />
                  </View>
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Text
                      style={[
                        t.typography.body,
                        {
                          color: t.colors.foreground,
                          textDecorationLine: done ? "line-through" : "none",
                          opacity: done ? 0.6 : 1,
                        },
                      ]}
                      numberOfLines={2}
                    >
                      {task.title}
                    </Text>
                    {task.due_date ? (
                      <Text
                        style={[t.typography.small, t.tabularNums, { color: t.colors.mutedFg }]}
                        numberOfLines={1}
                      >
                        Due {new Date(task.due_date).toLocaleString()}
                      </Text>
                    ) : null}
                  </View>
                </Pressable>
              );
            })
          )}
        </SectionCard>

        {/* Quotes */}
        <SectionCard
          title={`Quotes (${(quotes.data ?? []).length})`}
          action={
            <Pressable onPress={() => router.push("/sales/quotes")} hitSlop={8}>
              <Text style={[t.typography.label, { color: t.colors.primary }]}>View all</Text>
            </Pressable>
          }
        >
          {quotes.isError ? (
            <EmptyState
              compact
              icon="alert-circle-outline"
              text="Could not load quotes"
              actionLabel="Retry"
              onAction={() => {
                void quotes.refetch();
              }}
            />
          ) : quoteList.length === 0 ? (
            <Text style={[t.typography.small, { color: t.colors.mutedFg }]}>No quotes.</Text>
          ) : (
            quoteList.map((q, idx) => (
              <ListRow
                key={q.id}
                last={idx === quoteList.length - 1}
                left={<IconBadge icon="document-text-outline" tone="blue" size={32} />}
                title={`#${q.quote_number} · ${q.title}`}
                subtitle={formatCurrency(q.total, q.currency)}
                right={<Badge label={q.status} tone={statusTone(q.status)} dot size="xs" />}
              />
            ))
          )}
        </SectionCard>

        {/* Invoices */}
        <SectionCard
          title={`Invoices (${(invoices.data ?? []).length})`}
          action={
            <Pressable onPress={() => router.push("/sales/invoices")} hitSlop={8}>
              <Text style={[t.typography.label, { color: t.colors.primary }]}>View all</Text>
            </Pressable>
          }
        >
          {invoices.isError ? (
            <EmptyState
              compact
              icon="alert-circle-outline"
              text="Could not load invoices"
              actionLabel="Retry"
              onAction={() => {
                void invoices.refetch();
              }}
            />
          ) : invoiceList.length === 0 ? (
            <Text style={[t.typography.small, { color: t.colors.mutedFg }]}>No invoices.</Text>
          ) : (
            invoiceList.map((i, idx) => (
              <ListRow
                key={i.id}
                last={idx === invoiceList.length - 1}
                left={
                  <IconBadge
                    icon="receipt-outline"
                    tone={i.amount_due > 0 ? "amber" : "emerald"}
                    size={32}
                  />
                }
                title={`#${i.invoice_number}`}
                subtitle={`${formatCurrency(i.total, i.currency)} · due ${formatCurrency(i.amount_due, i.currency)}`}
                right={<Badge label={i.status} tone={statusTone(i.status)} dot size="xs" />}
              />
            ))
          )}
        </SectionCard>

        {/* Meetings */}
        <SectionCard title="Meetings">
          {appts.isError ? (
            <EmptyState
              compact
              icon="alert-circle-outline"
              text="Could not load meetings"
              actionLabel="Retry"
              onAction={() => {
                void appts.refetch();
              }}
            />
          ) : matchingAppts.length === 0 ? (
            <Text style={[t.typography.small, { color: t.colors.mutedFg }]}>No meetings.</Text>
          ) : (
            matchingAppts.map((a, idx) => (
              <ListRow
                key={a.id}
                last={idx === matchingAppts.length - 1}
                left={<IconBadge icon="calendar-outline" tone="purple" size={32} />}
                title={a.customer_name}
                subtitle={a.join_url ? `${a.status} · Join link ready` : a.status}
                right={
                  <Text
                    style={[
                      t.typography.small,
                      t.tabularNums,
                      { color: t.colors.mutedFg, flexShrink: 0 },
                    ]}
                    numberOfLines={1}
                  >
                    {new Date(a.start_at).toLocaleString([], {
                      month: "short",
                      day: "numeric",
                      hour: "2-digit",
                      minute: "2-digit",
                    })}
                  </Text>
                }
              />
            ))
          )}
        </SectionCard>

        {/* Notes */}
        <SectionCard title={`Notes (${noteList.length})`}>
          <Input
            placeholder="Add an internal note"
            value={noteBody}
            onChangeText={setNoteBody}
            multiline
            style={{ minHeight: 72 }}
          />
          <View style={{ alignSelf: "flex-end" }}>
            <Button
              title="Save note"
              size="sm"
              pill
              icon="save-outline"
              onPress={() => {
                void saveNote();
              }}
              loading={savingNote}
              disabled={!noteBody.trim()}
            />
          </View>
          {notes.isError ? (
            <EmptyState
              compact
              icon="alert-circle-outline"
              text="Could not load notes"
              actionLabel="Retry"
              onAction={() => {
                void notes.refetch();
              }}
            />
          ) : noteList.length === 0 ? (
            <Text style={[t.typography.small, { color: t.colors.mutedFg }]}>
              No internal notes yet.
            </Text>
          ) : (
            noteList.map((n, idx) => (
              <View
                key={n.id}
                style={{
                  minWidth: 0,
                  borderTopWidth: idx === 0 ? 1 : 0,
                  borderBottomWidth: idx === noteList.length - 1 ? 0 : 1,
                  borderColor: t.colors.hairline,
                  paddingVertical: 8,
                  gap: 2,
                }}
              >
                <Text style={[t.typography.body, { color: t.colors.foreground }]}>{n.body}</Text>
                <Text
                  style={[t.typography.caption, t.tabularNums, { color: t.colors.mutedFg }]}
                  numberOfLines={1}
                >
                  {new Date(n.created_at).toLocaleString()}
                </Text>
              </View>
            ))
          )}
        </SectionCard>
      </ScrollView>
    </Screen>
  );
}
