import { useCallback, useEffect, useRef, useState } from "react";
import { KeyboardAvoidingView, Platform, RefreshControl, ScrollView, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Image } from "expo-image";
import * as Haptics from "expo-haptics";
import { Text } from "@/components/AppText";
import { Stack } from "expo-router";
import { Screen } from "@/components/Screen";
import { SectionCard } from "@/components/DashboardKit";
import { Button } from "@/components/Button";
import { Input } from "@/components/Input";
import { Badge, Card, EmptyState, Icon, SmallButton, Surface } from "@/components/ui";
import { useTheme } from "@/theme/ThemeProvider";
import { useAuth } from "@/auth/AuthProvider";
import { useRole } from "@/hooks/useRole";
import { supabase } from "@/api/supabase";
import { env } from "@/lib/env";

function resolveAvatarUrl(raw?: string | null): string | null {
  const s = raw?.trim();
  if (!s) return null;
  if (/^https?:\/\//i.test(s)) return s;
  if (s.startsWith("/") && !s.startsWith("//") && env.API_BASE_URL) {
    return `${env.API_BASE_URL.replace(/\/+$/, "")}${s}`;
  }
  return null;
}

export default function Profile() {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const { user } = useAuth();
  const { role } = useRole();
  const [fullName, setFullName] = useState("");
  const [phone, setPhone] = useState("");
  const [avatarUrl, setAvatarUrl] = useState<string | null>(null);
  const [avatarFailed, setAvatarFailed] = useState(false);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const metaAvatar =
    typeof user?.user_metadata?.avatar_url === "string" ? user.user_metadata.avatar_url : null;

  const loadProfile = useCallback(
    async (isRefresh = false) => {
      if (!user) {
        setLoading(false);
        return;
      }
      if (isRefresh) setRefreshing(true);
      else setLoading(true);
      setLoadError(null);
      try {
        const { data, error } = await supabase
          .from("profiles")
          .select("full_name, phone, avatar_url")
          .eq("id", user.id)
          .maybeSingle();
        if (error) throw error;
        const row = data as {
          full_name?: string | null;
          phone?: string | null;
          avatar_url?: string | null;
        } | null;
        setFullName(row?.full_name ?? "");
        setPhone(row?.phone ?? "");
        setAvatarUrl(row?.avatar_url ?? metaAvatar);
      } catch (e) {
        setLoadError(e instanceof Error ? e.message : "Could not load your profile");
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [user, metaAvatar],
  );

  useEffect(() => {
    void loadProfile();
  }, [loadProfile]);

  useEffect(() => {
    setAvatarFailed(false);
  }, [avatarUrl]);

  useEffect(() => {
    return () => {
      if (toastTimer.current) clearTimeout(toastTimer.current);
    };
  }, []);

  async function save() {
    if (!user || saving) return;
    setSaving(true);
    setSaveError(null);
    try {
      const { error } = await supabase
        .from("profiles")
        .update({ full_name: fullName.trim(), phone: phone.trim() })
        .eq("id", user.id);
      if (error) throw error;
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
      setToastMsg("Profile updated");
      if (toastTimer.current) clearTimeout(toastTimer.current);
      toastTimer.current = setTimeout(() => setToastMsg(null), 2400);
    } catch (e) {
      setSaveError(e instanceof Error ? e.message : "Could not save profile");
    } finally {
      setSaving(false);
    }
  }

  const displayName = fullName.trim() || user?.email || "Account";
  const initials =
    displayName
      .split(/[\s@]+/)
      .map((p) => p[0])
      .filter(Boolean)
      .slice(0, 2)
      .join("")
      .toUpperCase() || "?";
  const resolvedAvatar = resolveAvatarUrl(avatarUrl);

  return (
    <Screen style={{ padding: 0 }}>
      <Stack.Screen options={{ title: "Profile" }} />
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === "ios" ? "padding" : "height"}
      >
        <ScrollView
          keyboardShouldPersistTaps="handled"
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={() => void loadProfile(true)}
              tintColor={t.colors.primary}
            />
          }
          contentContainerStyle={{
            padding: t.spacing.lg,
            gap: t.spacing.md,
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

          <Surface level={1} padded>
            <Card padded style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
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
                  overflow: "hidden",
                  flexShrink: 0,
                }}
              >
                {resolvedAvatar && !avatarFailed ? (
                  <Image
                    source={{ uri: resolvedAvatar }}
                    style={{ width: "100%", height: "100%" }}
                    contentFit="cover"
                    transition={150}
                    onError={() => setAvatarFailed(true)}
                  />
                ) : (
                  <Text style={[t.typography.title, { color: t.colors.primary, letterSpacing: 0 }]}>
                    {initials}
                  </Text>
                )}
              </View>
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text
                  style={[t.typography.title, { color: t.colors.foreground, letterSpacing: 0 }]}
                  numberOfLines={1}
                >
                  {fullName.trim() || "Your profile"}
                </Text>
                <Text
                  style={[t.typography.small, { color: t.colors.mutedFg, letterSpacing: 0 }]}
                  numberOfLines={1}
                >
                  {user?.email ?? ""}
                </Text>
              </View>
              {role ? <Badge label={role} tone="primary" dot size="xs" /> : null}
            </Card>
          </Surface>

          <SectionCard title="Profile details">
            {loading ? (
              <EmptyState compact icon="person-outline" loading text="Loading profile…" />
            ) : loadError ? (
              <EmptyState
                compact
                icon="alert-circle-outline"
                text="Could not load profile"
                subtitle={loadError}
                actionLabel="Retry"
                onAction={() => void loadProfile()}
              />
            ) : (
              <View style={{ gap: t.spacing.md, paddingTop: t.spacing.xs }}>
                <Input
                  label="Full name"
                  value={fullName}
                  onChangeText={setFullName}
                  placeholder="Your name"
                  leftIcon="person-outline"
                />
                <Input
                  label="Phone"
                  value={phone}
                  onChangeText={setPhone}
                  placeholder="+1 555 000 0000"
                  leftIcon="call-outline"
                  keyboardType="phone-pad"
                />
                {saveError ? (
                  <View
                    style={{
                      flexDirection: "row",
                      alignItems: "center",
                      gap: 8,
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
                      {saveError}
                    </Text>
                    <SmallButton title="Retry" variant="outline" onPress={() => void save()} />
                  </View>
                ) : null}
                <Button
                  title={saving ? "Saving…" : "Save profile"}
                  loading={saving}
                  onPress={() => void save()}
                  pill
                  fullWidth
                />
              </View>
            )}
          </SectionCard>
        </ScrollView>
      </KeyboardAvoidingView>
    </Screen>
  );
}
