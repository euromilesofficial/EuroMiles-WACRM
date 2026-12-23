import { useState } from "react";
import { ScrollView } from "react-native";
import { router } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Screen } from "@/components/Screen";
import { Button } from "@/components/Button";
import { TileGrid, moreGroups } from "@/components/MoreSheet";
import { Surface } from "@/components/ui";
import { useTheme } from "@/theme/ThemeProvider";
import { useAuth } from "@/auth/AuthProvider";
import { useAppStore } from "@/stores/appStore";

/**
 * The More tab normally opens a bottom sheet (see the tabs layout). This page is the
 * fallback for deep links to /more: the same tile grid, rendered inline.
 */
export default function More() {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const { signOut } = useAuth();
  const unreadNotifications = useAppStore((s) => s.unreadNotifications);
  const [signingOut, setSigningOut] = useState(false);

  return (
    <Screen style={{ padding: 0 }}>
      <ScrollView
        contentContainerStyle={{
          padding: t.spacing.lg,
          gap: t.spacing.lg,
          paddingBottom: Math.max(insets.bottom + 16, 32),
        }}
      >
        <Surface level={1} style={{ paddingHorizontal: 10, paddingVertical: 14, gap: 12 }}>
          <TileGrid
            groups={moreGroups(unreadNotifications)}
            badgeRingColor={t.colors.surfaceLevel1}
          />
        </Surface>
        <Button
          title={signingOut ? "Signing out…" : "Sign out"}
          variant="destructive"
          icon="log-out-outline"
          loading={signingOut}
          pill
          fullWidth
          onPress={async () => {
            if (signingOut) return;
            setSigningOut(true);
            try {
              await signOut();
              router.replace("/(auth)/sign-in");
            } finally {
              setSigningOut(false);
            }
          }}
        />
      </ScrollView>
    </Screen>
  );
}
