import { RefreshControl, ScrollView, View } from "react-native";
import { Stack } from "expo-router";
import { useQuery } from "@tanstack/react-query";
import { Screen } from "@/components/Screen";
import { BarChartCard, MetricCard, ProgressRow, SectionCard } from "@/components/DashboardKit";
import { Card, EmptyState, SectionHeader, Surface, type IconBadgeTone } from "@/components/ui";
import { useTheme } from "@/theme/ThemeProvider";
import { useAppStore } from "@/stores/appStore";
import { useRole } from "@/hooks/useRole";
import { CAN } from "@/lib/roles";
import { fetchConversationAnalytics } from "@/api/dashboard";

const CHANNEL_LABELS: Record<string, string> = {
  whatsapp: "WhatsApp",
  instagram: "Instagram",
  messenger: "Messenger",
  telegram: "Telegram",
  email: "Email",
  sms: "SMS",
  webchat: "Live Chat",
  livechat: "Live Chat",
  live_chat: "Live Chat",
  facebook: "Facebook",
  linkedin: "LinkedIn",
  youtube: "YouTube",
  tiktok: "TikTok",
  viber: "Viber",
  line: "LINE",
  wechat: "WeChat",
  voice: "Voice",
};

function formatChannelLabel(key: string): string {
  const lower = key.toLowerCase();
  if (CHANNEL_LABELS[lower]) return CHANNEL_LABELS[lower];
  return key.charAt(0).toUpperCase() + key.slice(1).replace(/_/g, " ");
}

function formatStatusLabel(key: string): string {
  return key.charAt(0).toUpperCase() + key.slice(1).replace(/_/g, " ");
}

function statusBarTone(key: string): IconBadgeTone {
  const k = key.toLowerCase();
  if (k === "resolved" || k === "closed") return "emerald";
  if (k === "pending" || k === "snoozed") return "amber";
  if (k === "open") return "brand";
  return "neutral";
}

function channelBarTone(key: string): IconBadgeTone {
  const k = key.toLowerCase();
  if (k === "whatsapp") return "emerald";
  if (k === "instagram") return "purple";
  if (k === "email" || k === "messenger" || k === "telegram") return "blue";
  if (k === "sms") return "amber";
  return "brand";
}

export default function ConversationAnalytics() {
  const t = useTheme();
  const wid = useAppStore((s) => s.activeWorkspace);
  const { role } = useRole();
  const enabled = Boolean(wid && CAN.viewConversationAnalytics(role));
  const q = useQuery({
    queryKey: ["dashboard", "convo-analytics", wid],
    queryFn: () => fetchConversationAnalytics(wid!),
    enabled,
  });

  if (!CAN.viewConversationAnalytics(role)) {
    return (
      <Screen>
        <Stack.Screen
          options={{
            title: "Conversations",
            headerStyle: { backgroundColor: t.surfaces.header.background },
            headerShadowVisible: false,
          }}
        />
        <EmptyState
          icon="lock-closed-outline"
          text="Access restricted"
          subtitle="You don't have access to conversation analytics."
        />
      </Screen>
    );
  }

  const d = q.data;
  const total = d?.total ?? 0;
  const unread = d?.unread ?? 0;
  const readCount = Math.max(0, total - unread);
  const readPct = total > 0 ? Math.round((readCount / total) * 100) : 0;

  const statusItems = Object.entries(d?.byStatus ?? {})
    .sort((a, b) => Number(b[1]) - Number(a[1]))
    .map(([k, v]) => ({
      label: formatStatusLabel(k),
      value: Number(v),
      tone: statusBarTone(k),
      hint: total > 0 ? `${Math.round((Number(v) / total) * 100)}%` : undefined,
    }));

  const channelItems = Object.entries(d?.byChannel ?? {})
    .sort((a, b) => Number(b[1]) - Number(a[1]))
    .map(([k, v]) => ({
      label: formatChannelLabel(k),
      value: Number(v),
      tone: channelBarTone(k),
      hint: total > 0 ? `${Math.round((Number(v) / total) * 100)}%` : undefined,
    }));

  return (
    <Screen style={{ padding: 0 }}>
      <Stack.Screen
        options={{
          title: "Conversations",
          headerStyle: { backgroundColor: t.surfaces.header.background },
          headerShadowVisible: false,
        }}
      />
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
        <SectionHeader title="Conversation volume" subtitle="Last 7 days" />

        {q.isError ? (
          <Card>
            <EmptyState
              compact
              icon="alert-circle-outline"
              text="Could not load conversation analytics"
              subtitle={q.error instanceof Error ? q.error.message : "Pull down or tap retry."}
              actionLabel="Retry"
              onAction={() => {
                void q.refetch();
              }}
            />
          </Card>
        ) : (
          <>
            <Surface level={1} padded>
              <View
                style={{ flexDirection: "row", flexWrap: "wrap", gap: t.spacing.sm, minWidth: 0 }}
              >
                <MetricCard
                  label="Total"
                  icon="chatbubbles-outline"
                  tone="brand"
                  loading={q.isPending}
                  value={d?.total ?? "—"}
                />
                <MetricCard
                  label="Unread"
                  icon="mail-unread-outline"
                  tone={unread > 0 ? "amber" : "emerald"}
                  hintTone={unread > 0 ? "down" : "muted"}
                  hint={unread > 0 ? "Needs reply" : "All caught up"}
                  loading={q.isPending}
                  value={d?.unread ?? "—"}
                />
              </View>
            </Surface>

            <SectionCard
              title="Response coverage"
              subtitle={
                total > 0
                  ? `${readCount} of ${total} conversations read`
                  : "No active conversations in the last 7 days"
              }
            >
              <ProgressRow
                label="Read rate"
                value={q.isPending ? 0 : readCount}
                max={Math.max(total, 1)}
                valueLabel={q.isPending ? "—" : total > 0 ? `${readPct}%` : "—"}
                tone={unread === 0 ? "emerald" : "brand"}
              />
            </SectionCard>

            <BarChartCard
              title="By status"
              subtitle="7-day conversation breakdown"
              items={statusItems}
              emptyText={q.isPending ? "Loading…" : "No conversation status data yet."}
            />

            <BarChartCard
              title="By channel"
              subtitle="Inbound & outbound distribution"
              items={channelItems}
              emptyText={q.isPending ? "Loading…" : "No channel data yet."}
            />
          </>
        )}
      </ScrollView>
    </Screen>
  );
}
