import { useEffect, useState } from "react";
import { View, ScrollView, Linking, Alert, RefreshControl, Pressable } from "react-native";
import { Image } from "expo-image";
import { Text } from "@/components/AppText";
import { Stack, useLocalSearchParams, router } from "expo-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import * as Haptics from "expo-haptics";
import { Screen } from "@/components/Screen";
import { Button } from "@/components/Button";
import { Input } from "@/components/Input";
import { useTheme } from "@/theme/ThemeProvider";
import { SectionCard } from "@/components/DashboardKit";
import { Switch } from "react-native";
import {
  Badge,
  Card,
  EmptyState,
  IconBadge,
  ItemCard,
  ItemLine,
  Segmented,
  SheetModal,
  SmallButton,
  Surface,
  statusTone,
  type IconBadgeTone,
  type IconName,
} from "@/components/ui";
import { useRealtimeTable } from "@/realtime/useRealtimeTable";
import { formatCurrency } from "@/api/sales";
import { fetchCustomer360, updateContact, addNote, createTask, logActivity } from "@/api/crm";

export default function ContactDetail() {
  const t = useTheme();
  const { id } = useLocalSearchParams<{ id: string }>();
  const contactId = String(id);
  const qc = useQueryClient();
  const [tab, setTab] = useState<"timeline" | "chats" | "notes" | "tasks" | "deals">("timeline");
  const [editOpen, setEditOpen] = useState(false);
  const [noteOpen, setNoteOpen] = useState(false);
  const [taskOpen, setTaskOpen] = useState(false);

  const query = useQuery({
    queryKey: ["crm", "customer360", contactId],
    queryFn: () => fetchCustomer360(contactId),
  });
  useRealtimeTable("activities", ["crm", "customer360", contactId], `contact_id=eq.${contactId}`);
  useRealtimeTable("notes", ["crm", "customer360", contactId], `contact_id=eq.${contactId}`);
  useRealtimeTable("tasks", ["crm", "customer360", contactId], `contact_id=eq.${contactId}`);

  const data = query.data;
  const c = data?.contact;
  const name =
    c?.display_name ??
    ([c?.first_name, c?.last_name].filter(Boolean).join(" ") || c?.name || c?.email || "Contact");
  const roleLine = [c?.job_title, c?.department].filter(Boolean).join(" · ");
  const contactMeta = [roleLine, c?.company_name ?? c?.company?.name, c?.email, c?.phone]
    .filter(Boolean)
    .join(" · ");
  const waPhone = (c?.whatsapp ?? c?.phone ?? "").replace(/[^\d]/g, "");
  const locationText = formatContactLocation(c?.address);
  const convList = data?.conversations ?? [];
  const openConvCount = convList.filter(
    (cv: { status?: string | null }) => cv.status !== "resolved",
  ).length;
  const dealsList = data?.deals ?? [];
  const totalDealValue = dealsList.reduce(
    (sum: number, d: { amount?: number | null }) => sum + Number(d.amount ?? 0),
    0,
  );

  const refresh = () => qc.invalidateQueries({ queryKey: ["crm", "customer360", contactId] });

  const quickActions: Array<{
    label: string;
    icon: IconName;
    tone: IconBadgeTone;
    disabled?: boolean;
    onPress: () => void | Promise<void>;
  }> = c
    ? [
        {
          label: "Call",
          icon: "call-outline",
          tone: "emerald",
          disabled: !c.phone,
          onPress: async () => {
            if (!c.phone) return;
            Haptics.selectionAsync().catch(() => {});
            Linking.openURL(`tel:${c.phone}`).catch(() => {});
            // Logging is best-effort: the call itself has already started.
            await logActivity({
              contact_id: contactId,
              type: "call",
              subject: "Called customer",
              body: c.phone,
            }).catch(() => {});
            refresh();
          },
        },
        {
          label: "WhatsApp",
          icon: "logo-whatsapp",
          tone: "brand",
          disabled: !waPhone,
          onPress: () => {
            if (waPhone) Linking.openURL(`https://wa.me/${waPhone}`).catch(() => {});
          },
        },
        {
          label: "Email",
          icon: "mail-outline",
          tone: "blue",
          disabled: !c.email,
          onPress: () => {
            if (c.email) Linking.openURL(`mailto:${c.email}`).catch(() => {});
          },
        },
        {
          label: "SMS",
          icon: "chatbox-outline",
          tone: "amber",
          disabled: !c.phone,
          onPress: () => {
            if (c.phone) Linking.openURL(`sms:${c.phone}`).catch(() => {});
          },
        },
        {
          label: "Open chat",
          icon: "chatbubbles-outline",
          tone: "purple",
          onPress: () => {
            const conv = data?.conversations?.[0];
            if (conv) router.push({ pathname: "/conversation/[id]", params: { id: conv.id } });
            else Alert.alert("No conversation", "Start a new conversation from the inbox.");
          },
        },
      ]
    : [];

  return (
    <Screen style={{ padding: 0 }}>
      <Stack.Screen
        options={{
          title: name,
          headerRight: c
            ? () => (
                <SmallButton
                  title="Edit"
                  icon="create-outline"
                  variant="outline"
                  onPress={() => setEditOpen(true)}
                />
              )
            : undefined,
        }}
      />

      {query.isLoading ? (
        <EmptyState loading text="Loading contact…" />
      ) : query.isError ? (
        <EmptyState
          icon="alert-circle-outline"
          text="Could not load contact"
          subtitle={(query.error as Error)?.message ?? "Pull down or tap retry."}
          actionLabel="Retry"
          onAction={() => {
            void query.refetch();
          }}
        />
      ) : !c ? (
        <EmptyState
          icon="person-outline"
          text="Contact not found"
          actionLabel="Go back"
          onAction={() => router.back()}
        />
      ) : (
        <ScrollView
          contentContainerStyle={{ padding: t.spacing.lg, paddingBottom: 80, gap: t.spacing.md }}
          refreshControl={
            <RefreshControl
              refreshing={query.isFetching && !query.isPending}
              onRefresh={() => void refresh()}
              tintColor={t.colors.primary}
            />
          }
        >
          {/* Header card */}
          <Card padded style={{ gap: t.spacing.md }}>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
              <ContactAvatar name={name} avatarUrl={c.avatar_url} />
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={[t.typography.h2, { color: t.colors.foreground }]} numberOfLines={1}>
                  {name}
                </Text>
                <Text
                  style={[t.typography.small, { color: t.colors.mutedFg, marginTop: 2 }]}
                  numberOfLines={2}
                >
                  {contactMeta || "No email, phone or company"}
                </Text>
              </View>
              <View style={{ alignItems: "flex-end", gap: 4 }}>
                {c.lifecycle_stage ? (
                  <Badge label={c.lifecycle_stage} tone="neutral" dot size="xs" />
                ) : null}
                {c.customer_status || c.status ? (
                  <Badge
                    label={c.customer_status ?? c.status ?? "active"}
                    tone={statusTone(c.customer_status ?? c.status)}
                    size="xs"
                  />
                ) : null}
                {c.do_not_contact ? (
                  <Badge label="Do not contact" tone="destructive" size="xs" />
                ) : null}
              </View>
            </View>

            {Array.isArray(c.tags) && c.tags.length > 0 ? (
              <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
                {c.tags.map((tag: string) => (
                  <Badge key={tag} label={tag} tone="primary" size="xs" rawLabel />
                ))}
              </View>
            ) : null}

            {/* Quick actions inside Surface level 1 */}
            <Surface level={1} padded style={{ gap: 8 }}>
              <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
                {quickActions.map((act) => (
                  <Pressable
                    key={act.label}
                    accessibilityRole="button"
                    accessibilityLabel={act.label}
                    disabled={act.disabled}
                    onPress={() => void act.onPress()}
                    style={({ pressed }) => [
                      t.card,
                      {
                        flexGrow: 1,
                        flexBasis: "45%",
                        minWidth: 118,
                        flexDirection: "row",
                        alignItems: "center",
                        gap: 10,
                        paddingHorizontal: 12,
                        paddingVertical: 10,
                        backgroundColor: pressed ? t.colors.muted : t.colors.card,
                        opacity: act.disabled ? t.disabledOpacity : 1,
                      },
                    ]}
                  >
                    <IconBadge icon={act.icon} tone={act.tone} size={32} />
                    <Text
                      style={[
                        t.typography.label,
                        { color: t.colors.foreground, flex: 1, minWidth: 0 },
                      ]}
                      numberOfLines={1}
                    >
                      {act.label}
                    </Text>
                  </Pressable>
                ))}
              </View>
            </Surface>
          </Card>

          {/* Customer metrics & profile details */}
          <SectionCard title="Customer details">
            <DetailRow
              label="Email"
              value={c.email}
              onPress={
                c.email ? () => Linking.openURL(`mailto:${c.email}`).catch(() => {}) : undefined
              }
            />
            <DetailRow
              label="Phone"
              value={c.phone}
              onPress={
                c.phone ? () => Linking.openURL(`tel:${c.phone}`).catch(() => {}) : undefined
              }
            />
            <DetailRow
              label="WhatsApp"
              value={c.whatsapp ?? c.phone}
              onPress={
                waPhone
                  ? () => Linking.openURL(`https://wa.me/${waPhone}`).catch(() => {})
                  : undefined
              }
            />
            <DetailRow
              label="Company"
              value={
                [c.company_name ?? c.company?.name, c.company?.industry]
                  .filter(Boolean)
                  .join(" · ") || null
              }
              onPress={
                c.company?.website
                  ? () =>
                      Linking.openURL(
                        c.company!.website!.startsWith("http")
                          ? c.company!.website!
                          : `https://${c.company!.website}`,
                      ).catch(() => {})
                  : undefined
              }
            />
            <DetailRow label="Role & Dept" value={roleLine || null} />
            <DetailRow label="Location" value={locationText} />
            <DetailRow
              label="Timezone / Locale"
              value={[c.timezone, c.locale].filter(Boolean).join(" · ") || null}
            />
            <DetailRow
              label="Owner / Agent"
              value={
                [
                  c.owner_name ? `Owner: ${c.owner_name}` : null,
                  c.agent_name ? `Agent: ${c.agent_name}` : null,
                ]
                  .filter(Boolean)
                  .join(" · ") || null
              }
            />
            <DetailRow
              label="Conversations"
              value={`${convList.length} total (${openConvCount} open)`}
            />
            <DetailRow
              label="Value & Health"
              value={
                [
                  c.customer_lifetime_value != null
                    ? `LTV ${formatCurrency(c.customer_lifetime_value, dealsList[0]?.currency ?? "USD")}`
                    : totalDealValue > 0
                      ? `Deals ${formatCurrency(totalDealValue, dealsList[0]?.currency ?? "USD")}`
                      : null,
                  c.customer_health_score != null ? `Health ${c.customer_health_score}/100` : null,
                ]
                  .filter(Boolean)
                  .join(" · ") || null
              }
            />
            <DetailRow
              label="Last seen"
              value={c.last_seen_at ? new Date(c.last_seen_at).toLocaleString() : null}
              last
            />
          </SectionCard>

          {/* Tabs */}
          <View style={{ minWidth: 0 }}>
            <Segmented
              scrollable
              options={[
                { key: "timeline", label: "Timeline" },
                { key: "chats", label: `Chats (${convList.length})` },
                { key: "notes", label: `Notes (${data?.notes?.length ?? 0})` },
                { key: "tasks", label: `Tasks (${data?.tasks?.length ?? 0})` },
                { key: "deals", label: `Deals (${dealsList.length})` },
              ]}
              value={tab}
              onChange={setTab}
            />
          </View>

          {tab === "timeline" ? <Timeline data={data} /> : null}
          {tab === "chats" ? <ConversationsList conversations={convList} /> : null}
          {tab === "notes" ? (
            <NotesList notes={data?.notes ?? []} onAdd={() => setNoteOpen(true)} />
          ) : null}
          {tab === "tasks" ? (
            <TasksList tasks={data?.tasks ?? []} onAdd={() => setTaskOpen(true)} />
          ) : null}
          {tab === "deals" ? <DealsList deals={dealsList} /> : null}
        </ScrollView>
      )}

      <EditContactModal
        open={editOpen}
        contact={c}
        onClose={() => setEditOpen(false)}
        onSaved={() => {
          setEditOpen(false);
          refresh();
        }}
      />
      <ComposeModal
        open={noteOpen}
        title="Add note"
        placeholder="Write a note (customer won't see this)"
        onClose={() => setNoteOpen(false)}
        onSubmit={async (body) => {
          try {
            const res = await addNote({ contact_id: contactId, body });
            setNoteOpen(false);
            refresh();
            if (res.queued) Alert.alert("Saved offline", "Note will sync when you reconnect.");
          } catch (e) {
            Alert.alert("Could not save note", e instanceof Error ? e.message : "Unknown error");
          }
        }}
      />
      <ComposeModal
        open={taskOpen}
        title="Add task"
        placeholder="Task title"
        onClose={() => setTaskOpen(false)}
        onSubmit={async (title) => {
          try {
            const res = await createTask({ contact_id: contactId, title, status: "open" });
            setTaskOpen(false);
            refresh();
            if (res.queued) Alert.alert("Saved offline", "Task will sync when you reconnect.");
          } catch (e) {
            Alert.alert("Could not save task", e instanceof Error ? e.message : "Unknown error");
          }
        }}
      />
    </Screen>
  );
}

function ContactAvatar({ name, avatarUrl }: { name: string; avatarUrl?: string | null }) {
  const t = useTheme();
  const [imgFailed, setImgFailed] = useState(false);

  useEffect(() => {
    setImgFailed(false);
  }, [avatarUrl]);

  const trimmedUrl = avatarUrl?.trim();
  if (trimmedUrl && !imgFailed) {
    return (
      <View
        style={{
          width: 48,
          height: 48,
          borderRadius: 24,
          overflow: "hidden",
          borderWidth: 1,
          borderColor: t.colors.brandBorder,
          backgroundColor: t.colors.surfaceLevel1,
          flexShrink: 0,
        }}
      >
        <Image
          source={{ uri: trimmedUrl }}
          style={{ width: 48, height: 48 }}
          contentFit="cover"
          transition={150}
          onError={() => setImgFailed(true)}
        />
      </View>
    );
  }

  const trimmedName = name.trim();
  const initials =
    trimmedName.startsWith("+") || /^\d/.test(trimmedName)
      ? trimmedName.replace(/[^\d]/g, "").slice(-2) || "?"
      : trimmedName
          .split(/\s+/)
          .filter(Boolean)
          .slice(0, 2)
          .map((p: string) => p[0]?.toUpperCase() ?? "")
          .join("") || "?";

  return (
    <View
      style={{
        width: 48,
        height: 48,
        borderRadius: 24,
        backgroundColor: t.colors.primaryMuted,
        borderWidth: 1,
        borderColor: t.colors.brandBorder,
        alignItems: "center",
        justifyContent: "center",
        flexShrink: 0,
      }}
    >
      <Text style={[t.typography.title, { color: t.colors.primary }]}>{initials}</Text>
    </View>
  );
}

function timelineKindMeta(kind: string, type?: string): { icon: IconName; tone: IconBadgeTone } {
  if (kind === "note") return { icon: "document-text-outline", tone: "amber" };
  if (kind === "conversation") return { icon: "chatbubbles-outline", tone: "brand" };
  if (type === "call") return { icon: "call-outline", tone: "emerald" };
  if (type === "email") return { icon: "mail-outline", tone: "blue" };
  return { icon: "pulse-outline", tone: "purple" };
}

type TimelineActivity = {
  id: string;
  type?: string | null;
  subject?: string | null;
  body?: string | null;
  created_at?: string | null;
};
type TimelineNote = { id: string; body: string | null; created_at: string };
type TimelineConv = {
  id: string;
  channel?: string | null;
  last_message_at?: string | null;
};
type TimelineTask = {
  id: string;
  title: string;
  status?: string | null;
  due_date?: string | null;
};
type TimelineDeal = {
  id: string;
  name: string;
  amount?: number | null;
  currency?: string | null;
  expected_close_date?: string | null;
};
type Customer360Data = {
  activities?: TimelineActivity[];
  notes?: TimelineNote[];
  conversations?: TimelineConv[];
};

function Timeline({ data }: { data: Customer360Data | undefined }) {
  const t = useTheme();
  type Entry = {
    id: string;
    _kind: "activity" | "note" | "conversation";
    type?: string | null;
    subject?: string | null;
    body?: string | null;
    name?: string | null;
    channel?: string | null;
    created_at?: string | null;
  };
  const merged: Entry[] = [
    ...(data?.activities ?? []).map((a) => ({ ...a, _kind: "activity" as const })),
    ...(data?.notes ?? []).map((n) => ({ ...n, _kind: "note" as const })),
    ...(data?.conversations ?? []).map((c) => ({
      ...c,
      _kind: "conversation" as const,
      created_at: c.last_message_at,
    })),
  ].sort((a, b) => new Date(b.created_at ?? 0).getTime() - new Date(a.created_at ?? 0).getTime());

  if (!merged.length) {
    return (
      <Card>
        <EmptyState compact icon="time-outline" text="No activity yet" />
      </Card>
    );
  }

  return (
    <View style={{ gap: t.spacing.sm }}>
      {merged.map((e) => {
        const meta = timelineKindMeta(e._kind, e.type ?? undefined);
        return (
          <Card key={`${e._kind}-${e.id}`} padded style={{ flexDirection: "row", gap: 12 }}>
            <IconBadge icon={meta.icon} tone={meta.tone} size={32} />
            <View style={{ flex: 1, minWidth: 0, gap: 6 }}>
              <View
                style={{
                  flexDirection: "row",
                  alignItems: "center",
                  justifyContent: "space-between",
                  gap: 8,
                }}
              >
                <Badge
                  label={e._kind === "activity" ? (e.type ?? "activity") : e._kind}
                  tone="neutral"
                  dot
                  size="xs"
                />
                <Text
                  style={[
                    t.typography.caption,
                    t.tabularNums,
                    { color: t.colors.mutedFg, flexShrink: 0, letterSpacing: 0 },
                  ]}
                  numberOfLines={1}
                >
                  {e.created_at ? new Date(e.created_at).toLocaleString() : ""}
                </Text>
              </View>
              <Text style={[t.typography.body, { color: t.colors.foreground }]} numberOfLines={4}>
                {e.subject ?? e.body ?? e.name ?? e.channel ?? ""}
              </Text>
            </View>
          </Card>
        );
      })}
    </View>
  );
}

function NotesList({ notes, onAdd }: { notes: TimelineNote[]; onAdd: () => void }) {
  const t = useTheme();
  return (
    <View style={{ gap: t.spacing.sm }}>
      <Button title="Add note" icon="add-outline" onPress={onAdd} variant="outline" size="sm" />
      {notes.length === 0 ? (
        <Card>
          <EmptyState compact icon="document-text-outline" text="No notes yet" />
        </Card>
      ) : (
        notes.map((n) => (
          <View
            key={n.id}
            style={{
              padding: t.spacing.md,
              backgroundColor: t.colors.note,
              borderColor: t.colors.noteBorder,
              borderWidth: 1,
              borderRadius: t.radius.lg,
              flexDirection: "row",
              gap: 10,
            }}
          >
            <IconBadge icon="document-text-outline" tone="amber" size={32} />
            <View style={{ flex: 1, minWidth: 0, gap: 4 }}>
              <Text style={[t.typography.body, { color: t.colors.noteFg }]}>{n.body}</Text>
              <Text
                style={[
                  t.typography.caption,
                  t.tabularNums,
                  { color: t.colors.noteFg, opacity: 0.7, letterSpacing: 0 },
                ]}
                numberOfLines={1}
              >
                {new Date(n.created_at).toLocaleString()}
              </Text>
            </View>
          </View>
        ))
      )}
    </View>
  );
}

function TasksList({ tasks, onAdd }: { tasks: TimelineTask[]; onAdd: () => void }) {
  const t = useTheme();
  return (
    <View style={{ gap: t.spacing.sm }}>
      <Button title="Add task" icon="add-outline" onPress={onAdd} variant="outline" size="sm" />
      {tasks.length === 0 ? (
        <Card>
          <EmptyState compact icon="checkbox-outline" text="No tasks yet" />
        </Card>
      ) : (
        tasks.map((tk) => (
          <ItemCard
            key={tk.id}
            title={tk.title}
            right={<Badge label={tk.status ?? "open"} tone={statusTone(tk.status)} dot size="xs" />}
          >
            <ItemLine
              muted
              left={
                tk.due_date ? `Due ${new Date(tk.due_date).toLocaleDateString()}` : "No due date"
              }
            />
          </ItemCard>
        ))
      )}
    </View>
  );
}

function DealsList({ deals }: { deals: TimelineDeal[] }) {
  const t = useTheme();
  if (deals.length === 0) {
    return (
      <Card>
        <EmptyState compact icon="briefcase-outline" text="No deals yet" />
      </Card>
    );
  }
  return (
    <View style={{ gap: t.spacing.sm }}>
      {deals.map((d) => (
        <ItemCard
          key={d.id}
          title={d.name}
          onPress={() => router.push(`/sales/deal/${d.id}`)}
          right={
            <Text
              style={[
                t.typography.title,
                t.tabularNums,
                { color: t.colors.primary, flexShrink: 0 },
              ]}
            >
              {d.amount != null ? formatCurrency(d.amount, d.currency ?? "USD") : "—"}
            </Text>
          }
        >
          {d.expected_close_date ? (
            <ItemLine
              muted
              left={`Close ${new Date(d.expected_close_date).toLocaleDateString()}`}
            />
          ) : null}
        </ItemCard>
      ))}
    </View>
  );
}

function formatContactLocation(address?: Record<string, unknown> | null): string | null {
  if (!address || typeof address !== "object") return null;
  const parts = [address.city, address.state, address.country]
    .map((v) => (typeof v === "string" ? v.trim() : ""))
    .filter(Boolean);
  return parts.length > 0 ? parts.join(", ") : null;
}

function DetailRow({
  label,
  value,
  onPress,
  last = false,
}: {
  label: string;
  value?: string | null;
  onPress?: () => void;
  last?: boolean;
}) {
  const t = useTheme();
  const content = (
    <View
      style={{
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "space-between",
        gap: 12,
        paddingVertical: 9,
        borderBottomWidth: last ? 0 : 1,
        borderBottomColor: t.colors.hairline,
      }}
    >
      <Text style={[t.typography.small, { color: t.colors.mutedFg, flexShrink: 0 }]}>{label}</Text>
      <Text
        style={[
          t.typography.small,
          {
            color: onPress && value ? t.colors.primary : t.colors.foreground,
            fontWeight: "500",
            flex: 1,
            textAlign: "right",
          },
        ]}
        numberOfLines={2}
      >
        {value?.trim() ? value : "—"}
      </Text>
    </View>
  );
  if (onPress && value) {
    return (
      <Pressable onPress={onPress} style={({ pressed }) => ({ opacity: pressed ? 0.75 : 1 })}>
        {content}
      </Pressable>
    );
  }
  return content;
}

function ConversationsList({
  conversations,
}: {
  conversations: Array<{
    id: string;
    subject?: string | null;
    channel?: string | null;
    status?: string | null;
    last_message_preview?: string | null;
    last_message_at?: string | null;
    unread_count?: number | null;
  }>;
}) {
  const t = useTheme();
  if (conversations.length === 0) {
    return (
      <Card>
        <EmptyState compact icon="chatbubbles-outline" text="No conversations yet" />
      </Card>
    );
  }
  return (
    <View style={{ gap: t.spacing.sm }}>
      {conversations.map((cv) => (
        <ItemCard
          key={cv.id}
          title={cv.subject?.trim() || `${cv.channel ?? "Chat"} conversation`}
          onPress={() => router.push({ pathname: "/conversation/[id]", params: { id: cv.id } })}
          right={
            <View style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
              {cv.channel ? <Badge label={cv.channel} tone="neutral" size="xs" /> : null}
              {cv.status ? (
                <Badge label={cv.status} tone={statusTone(cv.status)} dot size="xs" />
              ) : null}
            </View>
          }
        >
          <ItemLine
            muted
            left={cv.last_message_preview?.trim() || "Open conversation"}
            right={
              cv.last_message_at ? new Date(cv.last_message_at).toLocaleDateString() : undefined
            }
          />
        </ItemCard>
      ))}
    </View>
  );
}

function EditContactModal({
  open,
  contact,
  onClose,
  onSaved,
}: {
  open: boolean;
  contact:
    | {
        id: string;
        first_name?: string | null;
        last_name?: string | null;
        email?: string | null;
        phone?: string | null;
        whatsapp?: string | null;
        job_title?: string | null;
        department?: string | null;
        lifecycle_stage?: string | null;
        tags?: string[] | null;
        do_not_contact?: boolean | null;
      }
    | null
    | undefined;
  onClose: () => void;
  onSaved: () => void;
}) {
  const t = useTheme();
  const [values, setValues] = useState<Record<string, string>>({});
  const [doNotContact, setDoNotContact] = useState(false);
  const [saving, setSaving] = useState(false);
  const set = (k: string) => (v: string) => setValues((cur) => ({ ...cur, [k]: v }));

  useEffect(() => {
    if (open) {
      setValues({
        first_name: contact?.first_name ?? "",
        last_name: contact?.last_name ?? "",
        email: contact?.email ?? "",
        phone: contact?.phone ?? "",
        whatsapp: contact?.whatsapp ?? "",
        job_title: contact?.job_title ?? "",
        department: contact?.department ?? "",
        lifecycle_stage: contact?.lifecycle_stage ?? "",
        tags: Array.isArray(contact?.tags) ? contact.tags.join(", ") : "",
      });
      setDoNotContact(Boolean(contact?.do_not_contact));
    }
  }, [open, contact]);

  return (
    <SheetModal visible={open} onClose={onClose} title="Edit contact">
      <ScrollView
        style={{ maxHeight: 460 }}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ gap: t.spacing.md, paddingBottom: t.spacing.sm }}
      >
        <Input
          label="First name"
          value={values.first_name ?? ""}
          onChangeText={set("first_name")}
        />
        <Input label="Last name" value={values.last_name ?? ""} onChangeText={set("last_name")} />
        <Input
          label="Email"
          value={values.email ?? ""}
          onChangeText={set("email")}
          keyboardType="email-address"
          autoCapitalize="none"
        />
        <Input
          label="Phone"
          value={values.phone ?? ""}
          onChangeText={set("phone")}
          keyboardType="phone-pad"
        />
        <Input
          label="WhatsApp"
          value={values.whatsapp ?? ""}
          onChangeText={set("whatsapp")}
          keyboardType="phone-pad"
        />
        <Input label="Job title" value={values.job_title ?? ""} onChangeText={set("job_title")} />
        <Input
          label="Department"
          value={values.department ?? ""}
          onChangeText={set("department")}
        />
        <Input
          label="Lifecycle stage"
          placeholder="lead, prospect, customer, vip"
          value={values.lifecycle_stage ?? ""}
          onChangeText={set("lifecycle_stage")}
          autoCapitalize="none"
        />
        <Input
          label="Tags (comma separated)"
          placeholder="vip, enterprise, billing"
          value={values.tags ?? ""}
          onChangeText={set("tags")}
        />
        <View
          style={{
            flexDirection: "row",
            alignItems: "center",
            justifyContent: "space-between",
            paddingVertical: 6,
          }}
        >
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text style={[t.typography.label, { color: t.colors.foreground }]}>Do not contact</Text>
            <Text style={[t.typography.small, { color: t.colors.mutedFg }]}>
              Pause outbound campaigns and messages
            </Text>
          </View>
          <Switch value={doNotContact} onValueChange={setDoNotContact} />
        </View>
        <Button
          title="Save"
          fullWidth
          loading={saving}
          onPress={async () => {
            if (!contact) return;
            setSaving(true);
            try {
              const first = values.first_name?.trim() || null;
              const last = values.last_name?.trim() || null;
              const parsedTags = (values.tags ?? "")
                .split(",")
                .map((s) => s.trim())
                .filter(Boolean);
              const res = await updateContact(contact.id, {
                first_name: first,
                last_name: last,
                email: values.email?.trim() || null,
                phone: values.phone?.trim() || null,
                whatsapp: values.whatsapp?.trim() || null,
                job_title: values.job_title?.trim() || null,
                department: values.department?.trim() || null,
                lifecycle_stage: values.lifecycle_stage?.trim() || null,
                tags: parsedTags,
                do_not_contact: doNotContact,
                display_name: [first, last].filter(Boolean).join(" ") || null,
              });
              if (res.queued) Alert.alert("Saved offline", "Changes will sync when you reconnect.");
              onSaved();
            } catch (e) {
              Alert.alert("Save failed", e instanceof Error ? e.message : "Unknown error");
            } finally {
              setSaving(false);
            }
          }}
        />
      </ScrollView>
    </SheetModal>
  );
}

function ComposeModal({
  open,
  title,
  placeholder,
  onClose,
  onSubmit,
}: {
  open: boolean;
  title: string;
  placeholder: string;
  onClose: () => void;
  onSubmit: (value: string) => Promise<void> | void;
}) {
  const [v, setV] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) setV("");
  }, [open]);

  return (
    <SheetModal visible={open} onClose={onClose} title={title}>
      <Input
        value={v}
        onChangeText={setV}
        placeholder={placeholder}
        multiline
        style={{ minHeight: 110 }}
      />
      <Button
        title="Save"
        fullWidth
        loading={saving}
        disabled={!v.trim()}
        onPress={async () => {
          setSaving(true);
          try {
            await onSubmit(v.trim());
            setV("");
          } finally {
            setSaving(false);
          }
        }}
      />
    </SheetModal>
  );
}
