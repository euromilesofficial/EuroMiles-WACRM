import { useEffect, useState } from "react";
import { Pressable, View } from "react-native";
import { Image } from "expo-image";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useQuery } from "@tanstack/react-query";
import { router } from "expo-router";
import { Text } from "@/components/AppText";
import { Badge, Card, Icon, NavRow, Segmented, type IconName } from "@/components/ui";
import { Glyph } from "@/components/icon-map";
import { supabase } from "@/api/supabase";
import { env } from "@/lib/env";
import { BottomSheet, CreateSheet } from "@/components/MoreSheet";
import { useTheme } from "@/theme/ThemeProvider";
import { useAuth } from "@/auth/AuthProvider";
import { listWorkspaces, type Workspace } from "@/auth/workspaces";
import { useAppStore, type ThemeMode } from "@/stores/appStore";
import { BrandMark } from "@/components/BrandMark";

function HeaderIcon({
  icon,
  label,
  onPress,
  badge,
}: {
  icon: IconName;
  label: string;
  onPress: () => void;
  badge?: number;
}) {
  const t = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      style={({ pressed }) => ({
        flex: 1,
        height: 44,
        borderRadius: t.radius.md,
        alignItems: "center",
        justifyContent: "center",
        backgroundColor: pressed ? t.colors.muted : "transparent",
      })}
    >
      <View style={{ position: "relative", alignItems: "center", justifyContent: "center" }}>
        <Glyph
          name={icon}
          size={icon === "add" ? 26 : 23}
          color={t.surfaces.header.icon}
          strokeWidth={2.25}
        />
        {badge != null && badge > 0 ? (
          <View
            style={{
              position: "absolute",
              top: -5,
              right: -9,
              minWidth: 17,
              height: 17,
              paddingHorizontal: 4,
              borderRadius: 8.5,
              alignItems: "center",
              justifyContent: "center",
              backgroundColor: t.colors.primary,
              borderWidth: 1.5,
              borderColor: t.surfaces.header.background,
            }}
          >
            <Text
              style={[
                t.tabularNums,
                {
                  color: t.colors.primaryFg,
                  fontSize: 9.5,
                  lineHeight: 11,
                  fontWeight: "700",
                  letterSpacing: 0,
                },
              ]}
            >
              {badge > 99 ? "99+" : badge}
            </Text>
          </View>
        ) : null}
      </View>
    </Pressable>
  );
}

function Avatar({
  email,
  avatarUrl,
  size,
  showActiveDot = false,
}: {
  email?: string | null;
  avatarUrl?: string | null;
  size: number;
  showActiveDot?: boolean;
}) {
  const t = useTheme();
  const [imgFailed, setImgFailed] = useState(false);

  useEffect(() => {
    setImgFailed(false);
  }, [avatarUrl]);

  return (
    <View style={{ position: "relative" }}>
      <View
        style={{
          width: size,
          height: size,
          borderRadius: size / 2,
          overflow: "hidden",
          alignItems: "center",
          justifyContent: "center",
          backgroundColor: t.colors.primaryMuted,
          borderWidth: 1.5,
          borderColor: t.colors.brandBorder,
        }}
      >
        {avatarUrl && !imgFailed ? (
          <Image
            source={{ uri: avatarUrl }}
            style={{ width: size, height: size }}
            contentFit="cover"
            onError={() => setImgFailed(true)}
          />
        ) : (
          <Text
            style={{
              color: t.colors.primary,
              fontWeight: "700",
              fontSize: size * 0.4,
              letterSpacing: 0,
            }}
          >
            {(email ?? "?").slice(0, 1).toUpperCase()}
          </Text>
        )}
      </View>
      {showActiveDot ? (
        <View
          style={{
            position: "absolute",
            right: -1,
            bottom: -1,
            width: 10,
            height: 10,
            borderRadius: 5,
            backgroundColor: t.colors.primary,
            borderWidth: 1.5,
            borderColor: t.surfaces.header.background,
          }}
        />
      ) : null}
    </View>
  );
}

const THEME_OPTIONS: { key: ThemeMode; label: string }[] = [
  { key: "light", label: "Light" },
  { key: "dark", label: "Dark" },
  { key: "system", label: "System" },
];

function ProfileSheet({
  visible,
  onClose,
  activeWorkspace,
  avatarUrl,
}: {
  visible: boolean;
  onClose: () => void;
  activeWorkspace: Workspace | null;
  avatarUrl?: string | null;
}) {
  const t = useTheme();
  const { user, signOut } = useAuth();
  const themeMode = useAppStore((s) => s.themeMode);
  const setThemeMode = useAppStore((s) => s.setThemeMode);
  const go = (href: Parameters<typeof router.push>[0]) => {
    onClose();
    router.push(href);
  };

  const workspaceSubtitle = activeWorkspace?.organizationName
    ? `${activeWorkspace.organizationName} · Tap to switch`
    : "Tap to switch workspace";

  return (
    <BottomSheet visible={visible} onClose={onClose}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 4 }}>
        <Avatar email={user?.email} avatarUrl={avatarUrl} size={44} />
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={[t.typography.small, { color: t.colors.mutedFg }]}>Signed in as</Text>
          <Text style={[t.typography.title, { color: t.colors.foreground }]} numberOfLines={1}>
            {user?.email ?? "—"}
          </Text>
        </View>
      </View>

      {activeWorkspace ? (
        <Card>
          <NavRow
            first
            title={activeWorkspace.name}
            subtitle={workspaceSubtitle}
            icon="business-outline"
            right={
              <Badge
                label={activeWorkspace.role ?? "active"}
                tone="primary"
                dot
                size="xs"
              />
            }
            onPress={() => go("/workspaces")}
          />
        </Card>
      ) : null}

      <Card>
        <NavRow
          first
          title="Profile"
          icon="person-outline"
          onPress={() => go("/settings/profile")}
        />
        <NavRow
          title="Workspace settings"
          subtitle={activeWorkspace?.name}
          icon="settings-outline"
          onPress={() => go("/settings/workspace")}
        />
        <NavRow title="Language" icon="language-outline" onPress={() => go("/settings/language")} />
        <NavRow title="Security" icon="lock-closed-outline" onPress={() => go("/security")} />
      </Card>

      <View style={{ gap: 8 }}>
        <Text
          style={{
            fontSize: 11,
            fontWeight: "600",
            letterSpacing: 0,
            textTransform: "uppercase",
            color: t.colors.mutedFg,
            marginLeft: 4,
          }}
        >
          Appearance
        </Text>
        <Segmented
          options={THEME_OPTIONS}
          value={themeMode}
          onChange={setThemeMode}
          variant="boxed"
        />
      </View>

      <Card>
        <NavRow
          first
          title="Sign out"
          icon="log-out-outline"
          tone="destructive"
          chevron={false}
          onPress={async () => {
            onClose();
            await signOut();
            router.replace("/(auth)/sign-in");
          }}
        />
      </Card>
    </BottomSheet>
  );
}

/** Slim full-width 5-button icon header: Brand/Home, Create (+), Search, Notifications, Profile. */
export function AppHeader() {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const { user } = useAuth();
  const activeWorkspaceId = useAppStore((s) => s.activeWorkspace);
  // Set by the notifications listener from the unread `notifications` count.
  const unread = useAppStore((s) => s.unreadNotifications);
  const [sheet, setSheet] = useState<"create" | "profile" | null>(null);
  const [logoFailed, setLogoFailed] = useState(false);
  const close = () => setSheet(null);

  const { data: workspaces } = useQuery({
    queryKey: ["workspaces", user?.id],
    queryFn: () => (user ? listWorkspaces(user.id) : Promise.resolve<Workspace[]>([])),
    enabled: Boolean(user?.id),
    staleTime: 5 * 60_000,
  });
  const activeWorkspaceObj = workspaces?.find((w) => w.id === activeWorkspaceId) ?? null;

  const { data: avatarUrl } = useQuery({
    queryKey: ["profile-avatar", user?.id],
    enabled: Boolean(user?.id),
    staleTime: 5 * 60_000,
    queryFn: async () => {
      if (!user) return null;
      const metaAvatar =
        (typeof user.user_metadata?.avatar_url === "string" && user.user_metadata.avatar_url) ||
        (typeof user.user_metadata?.picture === "string" && user.user_metadata.picture) ||
        null;
      const { data } = await supabase
        .from("profiles")
        .select("avatar_url")
        .eq("id", user.id)
        .maybeSingle();
      const raw = (data as { avatar_url?: string | null } | null)?.avatar_url ?? metaAvatar;
      if (!raw) return null;
      const trimmed = raw.trim();
      if (/^https?:\/\//i.test(trimmed)) return trimmed;
      if (trimmed.startsWith("/")) {
        const base = env.API_BASE_URL?.replace(/\/+$/, "");
        return base ? `${base}${trimmed}` : null;
      }
      const { data: signed } = await supabase.storage
        .from("avatars")
        .createSignedUrl(trimmed, 60 * 60);
      return (
        signed?.signedUrl ?? supabase.storage.from("avatars").getPublicUrl(trimmed).data.publicUrl
      );
    },
  });

  const remoteLogo = t.isDark
    ? t.brand.logoDarkUrl ?? t.brand.logoUrl
    : t.brand.logoUrl;

  const headerBg = t.surfaces.header.background;
  const headerBorderColor = t.surfaces.header.border;

  useEffect(() => {
    setLogoFailed(false);
  }, [remoteLogo]);

  return (
    <View
      style={{
        paddingTop: insets.top,
        backgroundColor: headerBg,
        borderBottomWidth: Math.max(1, t.surfaces.header.borderWidth),
        borderBottomColor: headerBorderColor,
      }}
    >
      <View
        style={{
          height: 56,
          paddingHorizontal: 8,
          flexDirection: "row",
          alignItems: "center",
          gap: 4,
        }}
      >
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t.brand.name ? `${t.brand.name} · Home` : "Home"}
          onPress={() => router.navigate("/(tabs)/dashboard")}
          style={({ pressed }) => ({
            flex: 1,
            height: 44,
            borderRadius: t.radius.md,
            alignItems: "center",
            justifyContent: "center",
            backgroundColor: pressed ? t.colors.muted : "transparent",
          })}
        >
          <View
            style={{
              width: 34,
              height: 34,
              borderRadius: 9,
              overflow: "hidden",
              alignItems: "center",
              justifyContent: "center",
              backgroundColor: remoteLogo && !logoFailed ? "transparent" : t.colors.primaryMuted,
            }}
          >
            {!logoFailed && remoteLogo ? (
              <Image
                source={{ uri: remoteLogo }}
                style={{ width: 34, height: 34 }}
                contentFit="contain"
                onError={() => setLogoFailed(true)}
              />
            ) : (
              <BrandMark size={27} color={t.colors.primary} />
            )}
          </View>
        </Pressable>

        <HeaderIcon icon="add" label="Create" onPress={() => setSheet("create")} />

        <HeaderIcon
          icon="search-outline"
          label="Search"
          onPress={() => router.navigate("/(tabs)/crm")}
        />

        <HeaderIcon
          icon="checkbox-outline"
          label="Tasks"
          onPress={() => router.push("/dashboard/tasks")}
        />

        <HeaderIcon
          icon="notifications-outline"
          label="Notifications"
          badge={unread}
          onPress={() => router.push("/notifications")}
        />

        <Pressable
          accessibilityRole="button"
          accessibilityLabel={
            activeWorkspaceObj?.name ? `Profile · ${activeWorkspaceObj.name}` : "Profile"
          }
          onPress={() => setSheet("profile")}
          style={({ pressed }) => ({
            flex: 1,
            height: 44,
            borderRadius: t.radius.md,
            alignItems: "center",
            justifyContent: "center",
            backgroundColor: pressed ? t.colors.muted : "transparent",
          })}
        >
          <Avatar
            email={user?.email}
            avatarUrl={avatarUrl}
            size={34}
            showActiveDot={Boolean(activeWorkspaceObj)}
          />
        </Pressable>
      </View>

      <CreateSheet visible={sheet === "create"} onClose={close} />
      <ProfileSheet
        visible={sheet === "profile"}
        onClose={close}
        activeWorkspace={activeWorkspaceObj}
        avatarUrl={avatarUrl}
      />
    </View>
  );
}
