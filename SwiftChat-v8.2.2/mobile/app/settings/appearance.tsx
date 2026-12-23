import { useEffect, useRef, useState } from "react";
import { Alert, Linking, Pressable, ScrollView, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import * as Haptics from "expo-haptics";
import { Text } from "@/components/AppText";
import { Stack } from "expo-router";
import { Screen } from "@/components/Screen";
import {
  Badge,
  Card,
  Icon,
  IconBadge,
  Segmented,
  SmallButton,
  Surface,
  type IconName,
} from "@/components/ui";
import { ListRow, SectionCard, StatusPill } from "@/components/DashboardKit";
import { Button } from "@/components/Button";
import { useTheme } from "@/theme/ThemeProvider";
import { useLookStore } from "@/theme/workspaceLook";
import { SplashCanvas } from "@/components/SplashOverlay";
import {
  DEFAULT_SPLASH_CONFIG,
  useAppStore,
  type SplashBackgroundStyle,
  type SplashPattern,
  type SplashPreloaderStyle,
  type ThemeMode,
} from "@/stores/appStore";
import { useRole } from "@/hooks/useRole";
import { CAN } from "@/lib/roles";
import { supabase } from "@/api/supabase";
import { env } from "@/lib/env";

const OPTIONS: Array<{ id: ThemeMode; title: string; subtitle: string; icon: IconName }> = [
  { id: "system", title: "System", subtitle: "Match device appearance", icon: "phone-portrait-outline" },
  { id: "light", title: "Light", subtitle: "Pro UI light (#F6F6F6 canvas)", icon: "sunny-outline" },
  { id: "dark", title: "Dark", subtitle: "Pro UI carbon dark (#111114 canvas)", icon: "moon-outline" },
];

const ACCENT_SWATCHES = [
  { label: "Brand", value: "#0DBF84" },
  { label: "Sky", value: "#0EA5E9" },
  { label: "Royal", value: "#2563EB" },
  { label: "Teal", value: "#0F766E" },
  { label: "Violet", value: "#7C3AED" },
  { label: "Amber", value: "#F97316" },
  { label: "Coral", value: "#E11D48" },
  { label: "Slate", value: "#303030" },
] as const;

function withDesignPrimary(design: unknown, hex: string) {
  if (!design || typeof design !== "object" || Array.isArray(design)) return undefined;
  const d = design as Record<string, unknown>;
  const patchMode = (modeObj: unknown) => {
    const m =
      modeObj && typeof modeObj === "object" && !Array.isArray(modeObj)
        ? (modeObj as Record<string, unknown>)
        : {};
    const c =
      m.colors && typeof m.colors === "object" && !Array.isArray(m.colors)
        ? (m.colors as Record<string, unknown>)
        : {};
    return { ...m, colors: { ...c, primary: hex, accent: hex } };
  };
  return {
    ...d,
    light: patchMode(d.light),
    dark: patchMode(d.dark),
  };
}

export default function Appearance() {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const mode = useAppStore((s) => s.themeMode);
  const splashConfig = useAppStore((s) => s.splashConfig) ?? DEFAULT_SPLASH_CONFIG;
  const setSplashConfig = useAppStore((s) => s.setSplashConfig);
  const resetSplashConfig = useAppStore((s) => s.resetSplashConfig);
  const triggerSplashPreview = useAppStore((s) => s.triggerSplashPreview);
  const workspaceId = useAppStore((s) => s.activeWorkspace);
  const lookRow = useLookStore((s) => (workspaceId ? s.rows[workspaceId] : null));
  const { role, loading: roleLoading } = useRole();
  const canManage = Boolean(workspaceId && CAN.manageWorkspace(role));
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<{ message: string; retry: () => void } | null>(null);
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [previewTab, setPreviewTab] = useState<"all" | "open">("all");

  useEffect(() => {
    return () => {
      if (toastTimer.current) clearTimeout(toastTimer.current);
    };
  }, []);

  const showToast = (msg: string) => {
    setToastMsg(msg);
    if (toastTimer.current) clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToastMsg(null), 2400);
  };

  const isCustomActive = lookRow?.is_active === true;

  async function applyAccent(hex: string) {
    if (!workspaceId || !canManage || saving) return;
    const prev = lookRow ?? null;
    const nextDesign = withDesignPrimary(prev?.design, hex);
    const patch: Record<string, unknown> = {
      workspace_id: workspaceId,
      primary_color: hex,
      accent_color: hex,
      is_active: true,
      ...(nextDesign ? { design: nextDesign } : {}),
    };
    setSaveError(null);
    useLookStore.getState().setRow(workspaceId, { ...(prev ?? {}), ...patch });
    setSaving(true);
    try {
      const { error } = await supabase
        .from("white_label_configs")
        .upsert(patch, { onConflict: "workspace_id" });
      if (error) throw error;
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
      showToast("Workspace accent updated");
    } catch (e) {
      useLookStore.getState().setRow(workspaceId, prev);
      const msg = e instanceof Error ? e.message : "Could not update accent";
      setSaveError({ message: msg, retry: () => void applyAccent(hex) });
    } finally {
      setSaving(false);
    }
  }

  async function resetTheme() {
    if (!workspaceId || !canManage || saving) return;
    const prev = lookRow ?? null;
    setSaveError(null);
    useLookStore.getState().setRow(workspaceId, prev ? { ...prev, is_active: false } : null);
    setSaving(true);
    try {
      const { error } = await supabase
        .from("white_label_configs")
        .upsert({ workspace_id: workspaceId, is_active: false }, { onConflict: "workspace_id" });
      if (error) throw error;
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
      showToast("Workspace theme reset to default");
    } catch (e) {
      useLookStore.getState().setRow(workspaceId, prev);
      const msg = e instanceof Error ? e.message : "Could not reset theme";
      setSaveError({ message: msg, retry: () => void resetTheme() });
    } finally {
      setSaving(false);
    }
  }

  const swatches = [
    { label: "Canvas", color: t.surfaces.content.background },
    { label: "Chrome", color: t.surfaces.header.background },
    { label: "Card", color: t.colors.card },
    { label: "Primary", color: t.colors.primary },
    { label: "Border", color: t.colors.border },
    { label: "Muted", color: t.colors.muted },
  ];

  return (
    <Screen style={{ padding: 0 }}>
      <Stack.Screen options={{ title: "Appearance" }} />
      <ScrollView
        contentContainerStyle={{
          padding: t.spacing.lg,
          gap: t.spacing.lg,
          paddingBottom: Math.max(insets.bottom + 24, 40),
        }}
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

        <SectionCard
          title="Color mode"
          subtitle="Stored on-device and applied instantly across all screens"
        >
          <Segmented<ThemeMode>
            options={[
              { key: "system", label: "System" },
              { key: "light", label: "Light" },
              { key: "dark", label: "Dark" },
            ]}
            value={mode}
            onChange={(m) => {
              Haptics.selectionAsync().catch(() => {});
              useAppStore.getState().setThemeMode(m);
            }}
          />
          <View style={{ marginTop: 4 }}>
            {OPTIONS.map((o, idx) => (
              <ListRow
                key={o.id}
                last={idx === OPTIONS.length - 1}
                left={
                  <IconBadge
                    icon={o.icon}
                    tone={mode === o.id ? "brand" : "neutral"}
                    size={32}
                  />
                }
                title={o.title}
                subtitle={o.subtitle}
                right={mode === o.id ? <StatusPill label="Active" tone="success" dot /> : undefined}
                onPress={() => {
                  Haptics.selectionAsync().catch(() => {});
                  useAppStore.getState().setThemeMode(o.id);
                }}
              />
            ))}
          </View>
        </SectionCard>

        <SectionCard
          title="Live Pro UI preview"
          subtitle={t.isDark ? "Dark carbon surface (#111114)" : "Light tonal surface (#F6F6F6)"}
          action={
            <Badge
              label={isCustomActive ? "Workspace theme" : "Pro UI Default"}
              tone={isCustomActive ? "primary" : "neutral"}
              size="xs"
              dot
            />
          }
        >
          <Surface level={1} style={{ overflow: "hidden" }}>
            {/* Mini Layer-1 chrome bar */}
            <View
              style={{
                flexDirection: "row",
                alignItems: "center",
                justifyContent: "space-between",
                gap: 8,
                paddingHorizontal: t.spacing.md,
                paddingVertical: t.spacing.sm,
                backgroundColor: t.surfaces.header.background,
                borderBottomWidth: 1,
                borderBottomColor: t.colors.hairline,
              }}
            >
              <View style={{ flexDirection: "row", alignItems: "center", gap: 6, flex: 1, minWidth: 0 }}>
                <View
                  style={{
                    width: 10,
                    height: 10,
                    borderRadius: 5,
                    backgroundColor: t.colors.primary,
                    flexShrink: 0,
                  }}
                />
                <Text
                  numberOfLines={1}
                  style={[
                    t.typography.label,
                    { color: t.surfaces.header.foreground, letterSpacing: 0, flexShrink: 1, minWidth: 0 },
                  ]}
                >
                  {t.brand.name}
                </Text>
              </View>
              <Badge label="Synced" tone="success" size="xs" dot />
            </View>

            {/* Mini Layer-2 card inside Surface level 1 */}
            <View style={{ padding: t.spacing.md, gap: t.spacing.sm }}>
              <Card padded style={{ gap: t.spacing.sm }}>
                <View
                  style={{
                    flexDirection: "row",
                    alignItems: "center",
                    justifyContent: "space-between",
                    gap: 8,
                  }}
                >
                  <Text
                    style={[
                      t.typography.title,
                      { color: t.colors.foreground, flex: 1, minWidth: 0, letterSpacing: 0 },
                    ]}
                    numberOfLines={1}
                  >
                    Surface preview
                  </Text>
                  <Badge label="Layer 2" tone="primary" size="xs" />
                </View>
                <Segmented<"all" | "open">
                  options={[
                    { key: "all", label: "All" },
                    { key: "open", label: "Open" },
                  ]}
                  value={previewTab}
                  onChange={setPreviewTab}
                />
                <View style={{ flexDirection: "row", alignItems: "center", gap: 8, paddingTop: 2 }}>
                  <SmallButton title="Primary" icon="sparkles-outline" onPress={() => {}} />
                  <SmallButton title="Outline" variant="outline" onPress={() => {}} />
                </View>
              </Card>
            </View>
          </Surface>

          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8, paddingTop: 4 }}>
            {swatches.map((s) => (
              <View
                key={s.label}
                style={{
                  flexDirection: "row",
                  alignItems: "center",
                  gap: 6,
                  paddingHorizontal: 8,
                  paddingVertical: 5,
                  borderRadius: t.radius.sm,
                  borderWidth: 1,
                  borderColor: t.colors.border,
                  backgroundColor: t.colors.surfaceLevel1,
                }}
              >
                <View
                  style={{
                    width: 12,
                    height: 12,
                    borderRadius: 6,
                    backgroundColor: s.color,
                    borderWidth: 1,
                    borderColor: t.colors.borderStrong,
                  }}
                />
                <Text
                  style={{
                    fontSize: 11.5,
                    color: t.colors.mutedFg,
                    fontWeight: "500",
                    letterSpacing: 0,
                  }}
                >
                  {s.label}
                </Text>
              </View>
            ))}
          </View>
        </SectionCard>

        <SectionCard
          title="Workspace accent"
          subtitle={
            canManage
              ? "Updates your live workspace accent color across web and mobile"
              : "Synced live from your workspace theme on the web"
          }
          action={
            !roleLoading && !canManage ? (
              <Badge label="Read-only" tone="neutral" size="xs" />
            ) : isCustomActive && canManage ? (
              <SmallButton
                title="Reset"
                variant="outline"
                onPress={() => void resetTheme()}
                disabled={saving}
              />
            ) : undefined
          }
        >
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
            {ACCENT_SWATCHES.map((sw) => {
              const selected = t.colors.primary.toLowerCase() === sw.value.toLowerCase();
              return (
                <Pressable
                  key={sw.value}
                  accessibilityRole="button"
                  accessibilityLabel={`${sw.label} accent`}
                  accessibilityState={{ selected, disabled: !canManage || saving }}
                  disabled={!canManage || saving}
                  onPress={() => void applyAccent(sw.value)}
                  style={({ pressed }) => ({
                    flexDirection: "row",
                    alignItems: "center",
                    gap: 8,
                    paddingHorizontal: 10,
                    height: 36,
                    borderRadius: t.radius.full,
                    borderWidth: 1,
                    borderColor: selected ? t.colors.brandBorder : t.colors.border,
                    backgroundColor: selected
                      ? t.colors.primaryMuted
                      : pressed && canManage
                        ? t.colors.muted
                        : t.colors.card,
                    opacity: !canManage && !selected ? 0.65 : 1,
                  })}
                >
                  <View
                    style={{
                      width: 16,
                      height: 16,
                      borderRadius: 8,
                      backgroundColor: sw.value,
                      alignItems: "center",
                      justifyContent: "center",
                    }}
                  >
                    {selected ? <Icon name="checkmark" size={11} color="#FFFFFF" /> : null}
                  </View>
                  <Text
                    style={{
                      fontSize: 12.5,
                      fontWeight: selected ? "600" : "500",
                      letterSpacing: 0,
                      color: selected ? t.colors.primary : t.colors.foreground,
                    }}
                  >
                    {sw.label}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          {saveError ? (
            <View
              style={{
                flexDirection: "row",
                alignItems: "center",
                gap: 10,
                padding: t.spacing.sm,
                borderRadius: t.radius.md,
                backgroundColor: t.colors.destructiveMuted,
                borderWidth: 1,
                borderColor: t.colors.destructive,
              }}
            >
              <Icon name="alert-circle-outline" size="sm" color={t.colors.destructiveFg} />
              <Text
                style={[
                  t.typography.small,
                  { color: t.colors.destructiveFg, flex: 1, minWidth: 0, letterSpacing: 0 },
                ]}
              >
                {saveError.message}
              </Text>
              <SmallButton title="Retry" variant="outline" onPress={saveError.retry} />
            </View>
          ) : null}

          {!roleLoading && !canManage ? (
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
                {workspaceId
                  ? `Your role (${role ?? "member"}) has read-only theme access. Only workspace owners or admins can change the shared workspace theme.`
                  : "Select an active workspace to view or manage its shared theme."}
              </Text>
            </Surface>
          ) : null}

          {env.API_BASE_URL ? (
            <Button
              title="Open full theme editor on web"
              variant="outline"
              size="sm"
              pill
              iconRight="open-outline"
              onPress={() => {
                void Linking.openURL(`${env.API_BASE_URL}/settings/themes`).catch(() => {
                  Alert.alert("Unable to open link", "Check your browser settings and try again.");
                });
              }}
            />
          ) : null}
        </SectionCard>

        <SectionCard
          title="Splash screen"
          subtitle="Logo adapts automatically to Light, Dark & System mode"
          action={
            <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
              <SmallButton
                title="Reset"
                variant="outline"
                onPress={() => {
                  void Haptics.selectionAsync();
                  resetSplashConfig();
                }}
              />
              <SmallButton
                title="Preview"
                variant="primary"
                onPress={() => {
                  void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                  triggerSplashPreview();
                }}
              />
            </View>
          }
        >
          <View
            style={{
              height: 152,
              borderRadius: t.radius.md,
              overflow: "hidden",
              borderWidth: 1,
              borderColor: t.colors.border,
            }}
          >
            <SplashCanvas config={splashConfig} compact />
          </View>

          <View style={{ gap: 6 }}>
            <Text style={[t.typography.caption, { color: t.colors.mutedFg, letterSpacing: 0 }]}>
              Background style
            </Text>
            <Segmented<SplashBackgroundStyle>
              value={splashConfig.backgroundStyle}
              onChange={(v) => setSplashConfig({ backgroundStyle: v })}
              options={[
                { key: "solid", label: "Solid" },
                { key: "gradient", label: "Gradient" },
                { key: "aurora", label: "Aurora" },
              ]}
            />
          </View>

          <View style={{ gap: 6 }}>
            <Text style={[t.typography.caption, { color: t.colors.mutedFg, letterSpacing: 0 }]}>
              Background colour
            </Text>
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
              {(
                [
                  { label: "Auto", value: null },
                  { label: "Obsidian", value: "#111114" },
                  { label: "Light", value: "#F6F6F6" },
                  { label: "Brand", value: t.colors.primary },
                  { label: "Navy", value: "#0F172A" },
                  { label: "Teal", value: "#0D3B36" },
                ] as Array<{ label: string; value: string | null }>
              ).map((sw) => {
                const selected = splashConfig.backgroundColor === sw.value;
                return (
                  <Pressable
                    key={sw.label}
                    onPress={() => {
                      void Haptics.selectionAsync();
                      setSplashConfig({ backgroundColor: sw.value });
                    }}
                    style={{
                      flexDirection: "row",
                      alignItems: "center",
                      gap: 7,
                      paddingHorizontal: 10,
                      paddingVertical: 7,
                      borderRadius: t.radius.md,
                      borderWidth: 1,
                      borderColor: selected ? t.colors.primary : t.colors.border,
                      backgroundColor: selected ? t.colors.primaryMuted : t.colors.card,
                    }}
                  >
                    <View
                      style={{
                        width: 14,
                        height: 14,
                        borderRadius: 6,
                        backgroundColor: sw.value ?? (t.isDark ? "#111114" : "#F6F6F6"),
                        borderWidth: 1,
                        borderColor: t.colors.border,
                      }}
                    />
                    <Text
                      style={{
                        fontSize: 12.5,
                        fontWeight: selected ? "600" : "500",
                        letterSpacing: 0,
                        color: selected ? t.colors.primary : t.colors.foreground,
                      }}
                    >
                      {sw.label}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </View>

          <View style={{ gap: 6 }}>
            <Text style={[t.typography.caption, { color: t.colors.mutedFg, letterSpacing: 0 }]}>
              Pattern
            </Text>
            <Segmented<SplashPattern>
              value={splashConfig.pattern}
              onChange={(v) => setSplashConfig({ pattern: v })}
              options={[
                { key: "none", label: "None" },
                { key: "dots", label: "Dots" },
                { key: "grid", label: "Grid" },
                { key: "rings", label: "Rings" },
              ]}
            />
          </View>

          <View style={{ gap: 6 }}>
            <Text style={[t.typography.caption, { color: t.colors.mutedFg, letterSpacing: 0 }]}>
              Preloader
            </Text>
            <Segmented<SplashPreloaderStyle>
              value={splashConfig.preloader}
              onChange={(v) => setSplashConfig({ preloader: v })}
              options={[
                { key: "dots", label: "Dots" },
                { key: "spinner", label: "Spinner" },
                { key: "pulse", label: "Pulse" },
                { key: "bar", label: "Bar" },
                { key: "none", label: "Off" },
              ]}
            />
          </View>

          <Pressable
            onPress={() => {
              void Haptics.selectionAsync();
              setSplashConfig({ showTagline: !splashConfig.showTagline });
            }}
            style={{
              flexDirection: "row",
              alignItems: "center",
              justifyContent: "space-between",
              paddingHorizontal: 12,
              paddingVertical: 10,
              borderRadius: t.radius.md,
              borderWidth: 1,
              borderColor: t.colors.border,
              backgroundColor: t.colors.card,
            }}
          >
            <Text style={[t.typography.small, { color: t.colors.foreground, fontWeight: "500", letterSpacing: 0 }]}>
              Show brand name on splash
            </Text>
            <Badge
              label={splashConfig.showTagline ? "On" : "Off"}
              tone={splashConfig.showTagline ? "success" : "neutral"}
            />
          </Pressable>
        </SectionCard>
      </ScrollView>
    </Screen>
  );
}
