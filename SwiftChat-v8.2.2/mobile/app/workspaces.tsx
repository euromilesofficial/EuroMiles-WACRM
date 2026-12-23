import { useEffect, useRef, useState } from "react";
import { View, ScrollView, RefreshControl } from "react-native";
import { Image } from "expo-image";
import { Text } from "@/components/AppText";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Stack, router } from "expo-router";
import * as Haptics from "expo-haptics";
import { Screen } from "@/components/Screen";
import { Button } from "@/components/Button";
import { useTheme } from "@/theme/ThemeProvider";
import {
  Badge,
  EmptyState,
  Icon,
  IconBadge,
  ItemCard,
  ItemLine,
  SectionHeader,
  Surface,
} from "@/components/ui";
import { useAuth } from "@/auth/AuthProvider";
import {
  listWorkspaces,
  getActiveWorkspaceId,
  setActiveWorkspace,
  type Workspace,
} from "@/auth/workspaces";
import { useAppStore } from "@/stores/appStore";
import { env } from "@/lib/env";

function resolveLogoUrl(raw?: string | null): string | null {
  const s = raw?.trim();
  if (!s) return null;
  if (/^https?:\/\//i.test(s)) return s;
  if (s.startsWith("/") && !s.startsWith("//") && env.API_BASE_URL) {
    return `${env.API_BASE_URL.replace(/\/+$/, "")}${s}`;
  }
  return null;
}

function WorkspaceLogo({
  avatarUrl,
  organizationLogoUrl,
  active,
}: {
  avatarUrl?: string | null;
  organizationLogoUrl?: string | null;
  active: boolean;
}) {
  const t = useTheme();
  const candidates = [resolveLogoUrl(avatarUrl), resolveLogoUrl(organizationLogoUrl)].filter(
    (u): u is string => Boolean(u),
  );
  const [failedIdx, setFailedIdx] = useState(0);
  const key = candidates.join("|");

  useEffect(() => {
    setFailedIdx(0);
  }, [key]);

  const uri = candidates[failedIdx] ?? null;
  if (!uri) {
    return (
      <IconBadge icon="business-outline" tone={active ? "emerald" : "blue"} size={32} />
    );
  }

  return (
    <View
      style={{
        width: 32,
        height: 32,
        borderRadius: 10,
        overflow: "hidden",
        backgroundColor: t.colors.surfaceLevel1,
        borderWidth: 1,
        borderColor: active ? t.colors.brandBorder : t.colors.border,
        flexShrink: 0,
      }}
    >
      <Image
        source={{ uri }}
        style={{ width: "100%", height: "100%" }}
        contentFit="cover"
        transition={150}
        onError={() => setFailedIdx((i) => i + 1)}
      />
    </View>
  );
}

export default function WorkspaceSwitcher() {
  const t = useTheme();
  const { user } = useAuth();
  const qc = useQueryClient();
  const storeActive = useAppStore((s) => s.activeWorkspace);
  const setActive = useAppStore((s) => s.setActiveWorkspace);
  const [selected, setSelected] = useState<string | null>(storeActive);
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const q = useQuery({
    queryKey: ["workspaces", user?.id],
    queryFn: () => (user ? listWorkspaces(user.id) : Promise.resolve<Workspace[]>([])),
    enabled: !!user,
  });

  useEffect(() => {
    if (user) {
      setSelected(getActiveWorkspaceId(user.id) ?? storeActive);
    }
  }, [user, storeActive]);

  useEffect(() => {
    return () => {
      if (toastTimer.current) clearTimeout(toastTimer.current);
    };
  }, []);

  function pick(w: Workspace) {
    if (!user) return;
    const changed = selected !== w.id;
    setSelected(w.id);
    setActiveWorkspace(user.id, w.id);
    setActive(w.id);
    void qc.invalidateQueries();
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
    setToastMsg(changed ? `Switched to "${w.name}"` : `"${w.name}" is active`);
    if (toastTimer.current) clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToastMsg(null), 2400);
  }

  const workspaces = q.data ?? [];

  return (
    <Screen safeBottom style={{ padding: 0 }}>
      <Stack.Screen options={{ title: "Workspaces" }} />
      <ScrollView
        contentContainerStyle={{ padding: t.spacing.lg, gap: t.spacing.md, paddingBottom: 24 }}
        refreshControl={
          <RefreshControl
            refreshing={q.isFetching && !q.isPending}
            onRefresh={() => void q.refetch()}
            tintColor={t.colors.primary}
          />
        }
      >
        <SectionHeader title="Select workspace" subtitle="Pick the workspace to work in." />

        {toastMsg ? (
          <View
            accessibilityLiveRegion="polite"
            style={{
              flexDirection: "row",
              alignItems: "center",
              alignSelf: "center",
              gap: 8,
              paddingHorizontal: 14,
              paddingVertical: 8,
              borderRadius: t.radius.full,
              backgroundColor: t.colors.successMuted,
              borderWidth: 1,
              borderColor: t.colors.brandBorder,
              maxWidth: "100%",
            }}
          >
            <Icon name="checkmark-circle" size="sm" color={t.colors.success} />
            <Text
              numberOfLines={1}
              style={{
                color: t.colors.success,
                fontSize: 13,
                fontWeight: "600",
                letterSpacing: 0,
                flexShrink: 1,
                minWidth: 0,
              }}
            >
              {toastMsg}
            </Text>
          </View>
        ) : null}

        <Surface level={1} padded style={{ gap: t.spacing.sm }}>
          {q.isLoading ? (
            <EmptyState
              compact
              icon="business-outline"
              loading
              text="Loading workspaces…"
            />
          ) : q.isError ? (
            <EmptyState
              compact
              icon="alert-circle-outline"
              text="Could not load workspaces"
              subtitle={
                q.error instanceof Error
                  ? q.error.message
                  : "Check your connection and try again."
              }
              actionLabel="Retry"
              onAction={() => void q.refetch()}
            />
          ) : workspaces.length === 0 ? (
            <EmptyState
              compact
              icon="business-outline"
              text="No workspaces yet"
              subtitle="Ask an admin for an invite."
            />
          ) : (
            workspaces.map((w) => {
              const isSel = selected === w.id;
              const subtitle = w.organizationName
                ? w.slug
                  ? `${w.organizationName} · ${w.slug}`
                  : w.organizationName
                : (w.slug ?? w.id);
              return (
                <ItemCard
                  key={w.id}
                  title={w.name}
                  highlight={isSel ? "primary" : undefined}
                  right={
                    isSel ? (
                      <Badge label="Active" tone="success" dot size="xs" />
                    ) : (
                      <Badge label={w.role ?? "member"} tone="neutral" size="xs" />
                    )
                  }
                  onPress={() => pick(w)}
                >
                  <View style={{ flexDirection: "row", alignItems: "center", gap: 10, marginTop: 2 }}>
                    <WorkspaceLogo
                      avatarUrl={w.avatarUrl}
                      organizationLogoUrl={w.organizationLogoUrl}
                      active={isSel}
                    />
                    <View style={{ flex: 1, minWidth: 0 }}>
                      <ItemLine muted left={subtitle} />
                    </View>
                  </View>
                </ItemCard>
              );
            })
          )}
        </Surface>
      </ScrollView>
      <View
        style={{
          padding: t.spacing.lg,
          borderTopWidth: 1,
          borderTopColor: t.colors.hairline,
          backgroundColor: t.surfaces.header.background,
        }}
      >
        <Button
          title="Continue"
          pill
          fullWidth
          onPress={() => router.replace("/(tabs)/inbox")}
          disabled={!selected}
        />
      </View>
    </Screen>
  );
}
