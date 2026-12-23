import { useCallback, useEffect, useRef, useState } from "react";
import { Linking, RefreshControl, ScrollView, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Image } from "expo-image";
import { Text } from "@/components/AppText";
import { Stack } from "expo-router";
import { useQueryClient } from "@tanstack/react-query";
import * as Haptics from "expo-haptics";
import { Screen } from "@/components/Screen";
import { Button } from "@/components/Button";
import { Badge, EmptyState, Icon, IconBadge, Surface } from "@/components/ui";
import { SectionCard, ListRow } from "@/components/DashboardKit";
import { useTheme } from "@/theme/ThemeProvider";
import { useAuth } from "@/auth/AuthProvider";
import { useAppStore } from "@/stores/appStore";
import { useRole } from "@/hooks/useRole";
import { CAN } from "@/lib/roles";
import { env } from "@/lib/env";
import { listWorkspaces, setActiveWorkspace, type Workspace } from "@/auth/workspaces";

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

export default function WorkspaceSettings() {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const { user } = useAuth();
  const qc = useQueryClient();
  const activeId = useAppStore((s) => s.activeWorkspace);
  const setActive = useAppStore((s) => s.setActiveWorkspace);
  const { role, loading: roleLoading } = useRole();
  const [items, setItems] = useState<Workspace[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const load = useCallback(
    async (isRefresh = false) => {
      if (!user) {
        setLoading(false);
        return;
      }
      if (isRefresh) setRefreshing(true);
      else setLoading(true);
      setError(null);
      try {
        setItems(await listWorkspaces(user.id));
      } catch (e) {
        setError(e instanceof Error ? e.message : "Could not load workspaces");
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [user],
  );

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    return () => {
      if (toastTimer.current) clearTimeout(toastTimer.current);
    };
  }, []);

  const switchTo = (w: Workspace) => {
    if (!user) return;
    const changed = w.id !== activeId;
    setActiveWorkspace(user.id, w.id);
    setActive(w.id);
    void qc.invalidateQueries();
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
    setToastMsg(changed ? `Switched to "${w.name}"` : `"${w.name}" is active`);
    if (toastTimer.current) clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToastMsg(null), 2400);
  };

  const canManage = CAN.manageWorkspace(role);

  return (
    <Screen style={{ padding: 0 }}>
      <Stack.Screen options={{ title: "Workspace" }} />
      <ScrollView
        contentContainerStyle={{
          padding: t.spacing.lg,
          gap: t.spacing.md,
          paddingBottom: Math.max(insets.bottom + 24, 40),
        }}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => void load(true)}
            tintColor={t.colors.primary}
          />
        }
      >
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

        <SectionCard title="Active workspace" subtitle="Tap a workspace to switch">
          {loading && items.length === 0 ? (
            <EmptyState compact icon="business-outline" loading text="Loading workspaces…" />
          ) : error && items.length === 0 ? (
            <EmptyState
              compact
              icon="alert-circle-outline"
              text="Could not load workspaces"
              subtitle={error}
              actionLabel="Retry"
              onAction={() => void load()}
            />
          ) : items.length === 0 ? (
            <EmptyState
              compact
              icon="business-outline"
              text="No workspaces yet"
              subtitle="Ask an admin for an invite."
            />
          ) : (
            items.map((w, idx) => {
              const isActive = w.id === activeId;
              const subtitle = [w.organizationName, w.role].filter(Boolean).join(" · ");
              return (
                <ListRow
                  key={w.id}
                  last={idx === items.length - 1}
                  left={
                    <WorkspaceLogo
                      avatarUrl={w.avatarUrl}
                      organizationLogoUrl={w.organizationLogoUrl}
                      active={isActive}
                    />
                  }
                  title={w.name}
                  subtitle={subtitle || w.slug || undefined}
                  right={
                    isActive ? (
                      <Badge label="Active" tone="success" dot size="xs" />
                    ) : (
                      <Badge label="Switch" tone="neutral" size="xs" />
                    )
                  }
                  onPress={() => switchTo(w)}
                />
              );
            })
          )}
        </SectionCard>

        {!roleLoading ? (
          <SectionCard
            title={canManage ? "Workspace administration" : "Workspace access"}
            subtitle={
              canManage
                ? "Members, roles, and workspace configuration"
                : "Read-only permissions on this workspace"
            }
            action={
              <Badge
                label={canManage ? (role ?? "admin") : "Read-only"}
                tone={canManage ? "primary" : "neutral"}
                dot={canManage}
                size="xs"
              />
            }
          >
            {canManage ? (
              <View style={{ gap: t.spacing.sm }}>
                <Text
                  style={[
                    t.typography.small,
                    { color: t.colors.mutedFg, lineHeight: 20, letterSpacing: 0 },
                  ]}
                >
                  As {role}, you can manage members, roles, billing, and workspace settings from
                  the web console.
                </Text>
                {env.API_BASE_URL ? (
                  <Button
                    title="Manage workspace on web"
                    variant="outline"
                    size="sm"
                    pill
                    iconRight="open-outline"
                    onPress={() => {
                      void Linking.openURL(`${env.API_BASE_URL}/settings/workspace`).catch(
                        () => {},
                      );
                    }}
                  />
                ) : null}
              </View>
            ) : (
              <Surface
                level={1}
                padded
                style={{ flexDirection: "row", alignItems: "center", gap: 10 }}
              >
                <IconBadge icon="lock-closed-outline" tone="neutral" size={32} />
                <Text
                  style={[
                    t.typography.small,
                    { color: t.colors.mutedFg, flex: 1, minWidth: 0, lineHeight: 19, letterSpacing: 0 },
                  ]}
                >
                  Your role ({role ?? "member"}) has read-only workspace access. Only workspace
                  owners or admins can invite members or edit workspace settings.
                </Text>
              </Surface>
            )}
          </SectionCard>
        ) : null}
      </ScrollView>
    </Screen>
  );
}
