import { useCallback, useEffect, useState } from "react";
import { Alert, RefreshControl, ScrollView, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import * as Haptics from "expo-haptics";
import { Text } from "@/components/AppText";
import { Stack } from "expo-router";
import { supabase } from "@/api/supabase";
import { CATEGORY_META, type NotificationCategory } from "@/notifications/push";
import { useTheme } from "@/theme/ThemeProvider";
import { Screen } from "@/components/Screen";
import { SectionCard } from "@/components/DashboardKit";
import {
  EmptyState,
  IconBadge,
  SectionHeader,
  Surface,
  Toggle,
  type IconBadgeTone,
  type IconName,
} from "@/components/ui";

type Prefs = Record<string, { push: boolean; email: boolean; in_app: boolean }>;

const CATEGORIES = Object.keys(CATEGORY_META) as NotificationCategory[];

const CATEGORY_UI: Record<
  NotificationCategory,
  { icon: IconName; tone: IconBadgeTone; description: string }
> = {
  messages: {
    icon: "chatbubbles-outline",
    tone: "brand",
    description: "Incoming customer replies across channels",
  },
  assignments: {
    icon: "person-add-outline",
    tone: "blue",
    description: "Conversations and leads assigned to you",
  },
  mentions: {
    icon: "at-outline",
    tone: "purple",
    description: "Team @mentions inside internal notes",
  },
  appointments: {
    icon: "calendar-outline",
    tone: "purple",
    description: "Bookings, reschedules, and reminders",
  },
  deals: {
    icon: "briefcase-outline",
    tone: "emerald",
    description: "Stage moves, won deals, and updates",
  },
  payments: {
    icon: "card-outline",
    tone: "emerald",
    description: "Paid invoices and payment link activity",
  },
  tickets: {
    icon: "pricetag-outline",
    tone: "amber",
    description: "Support ticket escalations and SLAs",
  },
  ai: {
    icon: "sparkles-outline",
    tone: "purple",
    description: "AI summaries and assistant completions",
  },
  workflows: {
    icon: "git-network-outline",
    tone: "blue",
    description: "Automation runs and failure alerts",
  },
  announcements: {
    icon: "megaphone-outline",
    tone: "amber",
    description: "Workspace-wide broadcasts and updates",
  },
  general: {
    icon: "notifications-outline",
    tone: "neutral",
    description: "Account and system activity notices",
  },
};

export default function NotificationPreferences() {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const [prefs, setPrefs] = useState<Prefs>({});
  const [userId, setUserId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async (isRefresh = false) => {
    if (isRefresh) setRefreshing(true);
    else setLoading(true);
    setError(null);
    try {
      const {
        data: { user },
        error: userError,
      } = await supabase.auth.getUser();
      if (userError) throw userError;
      if (!user) {
        setUserId(null);
        setLoading(false);
        setRefreshing(false);
        return;
      }
      setUserId(user.id);
      const { data, error: queryError } = await supabase
        .from("notification_preferences")
        .select("category, push_enabled, email_enabled, in_app_enabled")
        .eq("user_id", user.id);
      if (queryError) throw queryError;
      const map: Prefs = {};
      for (const cat of CATEGORIES) {
        map[cat] = { push: true, email: true, in_app: true };
      }
      for (const row of data ?? []) {
        map[row.category] = {
          push: !!row.push_enabled,
          email: !!row.email_enabled,
          in_app: !!row.in_app_enabled,
        };
      }
      setPrefs(map);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not load notification preferences");
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const toggle = async (
    cat: NotificationCategory,
    key: "push" | "email" | "in_app",
    value: boolean,
  ) => {
    if (!userId || loading) return;
    Haptics.selectionAsync().catch(() => {});
    const prevCat = prefs[cat] ?? { push: true, email: true, in_app: true };
    const nextCat = { ...prevCat, [key]: value };
    setPrefs((curr) => ({ ...curr, [cat]: nextCat }));
    try {
      const payload = {
        user_id: userId,
        category: cat,
        push_enabled: nextCat.push,
        email_enabled: nextCat.email,
        in_app_enabled: nextCat.in_app,
        updated_at: new Date().toISOString(),
      };
      const { error: upsertError } = await supabase
        .from("notification_preferences")
        .upsert(payload, { onConflict: "user_id,category" });
      if (upsertError) throw upsertError;
    } catch (e) {
      setPrefs((curr) => ({ ...curr, [cat]: prevCat }));
      Alert.alert("Could not save", e instanceof Error ? e.message : "Please try again.");
    }
  };

  return (
    <Screen style={{ padding: 0 }}>
      <Stack.Screen options={{ title: "Notification settings" }} />
      <ScrollView
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => void load(true)}
            tintColor={t.colors.primary}
          />
        }
        contentContainerStyle={{
          padding: t.spacing.lg,
          gap: t.spacing.md,
          paddingBottom: Math.max(insets.bottom + 24, 40),
        }}
      >
        <Surface level={1} padded>
          <SectionHeader
            title="Alert channels"
            subtitle="Choose how you receive push, email, and in-app updates"
            right={<IconBadge icon="notifications-outline" tone="brand" size={36} />}
          />
        </Surface>

        {loading && Object.keys(prefs).length === 0 ? (
          <Surface level={1} padded>
            <EmptyState
              compact
              icon="notifications-outline"
              loading
              text="Loading notification settings…"
            />
          </Surface>
        ) : error && Object.keys(prefs).length === 0 ? (
          <Surface level={1} padded>
            <EmptyState
              compact
              icon="alert-circle-outline"
              text="Could not load notification settings"
              subtitle={error}
              actionLabel="Retry"
              onAction={() => void load()}
            />
          </Surface>
        ) : (
          CATEGORIES.map((cat) => {
            const p = prefs[cat] ?? { push: true, email: true, in_app: true };
            const ui = CATEGORY_UI[cat];
            return (
              <SectionCard
                key={cat}
                title={CATEGORY_META[cat].name}
                subtitle={ui.description}
                action={<IconBadge icon={ui.icon} tone={ui.tone} size={32} />}
              >
                <Row
                  label="Push"
                  value={p.push}
                  disabled={!userId}
                  onChange={(v) => void toggle(cat, "push", v)}
                />
                <Row
                  label="Email"
                  value={p.email}
                  disabled={!userId}
                  onChange={(v) => void toggle(cat, "email", v)}
                />
                <Row
                  label="In-app"
                  value={p.in_app}
                  disabled={!userId}
                  onChange={(v) => void toggle(cat, "in_app", v)}
                  last
                />
              </SectionCard>
            );
          })
        )}
      </ScrollView>
    </Screen>
  );
}

function Row({
  label,
  value,
  disabled,
  onChange,
  last,
}: {
  label: string;
  value: boolean;
  disabled?: boolean;
  onChange: (v: boolean) => void;
  last?: boolean;
}) {
  const t = useTheme();
  return (
    <View
      style={{
        flexDirection: "row",
        justifyContent: "space-between",
        alignItems: "center",
        gap: t.spacing.sm,
        minHeight: 44,
        borderBottomWidth: last ? 0 : 1,
        borderBottomColor: t.colors.hairline,
        minWidth: 0,
      }}
    >
      <Text
        style={[
          t.typography.body,
          { color: t.colors.foreground, flex: 1, minWidth: 0, letterSpacing: 0 },
        ]}
        numberOfLines={1}
      >
        {label}
      </Text>
      <Toggle value={value} disabled={disabled} onValueChange={onChange} />
    </View>
  );
}
