import { useEffect, useRef, useState } from "react";
import { ScrollView, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import * as Haptics from "expo-haptics";
import { Stack } from "expo-router";
import { Text } from "@/components/AppText";
import { Screen } from "@/components/Screen";
import { SectionCard, ListRow } from "@/components/DashboardKit";
import { Badge, Icon, IconBadge, SectionHeader, Surface } from "@/components/ui";
import { useTheme } from "@/theme/ThemeProvider";
import { useAppStore } from "@/stores/appStore";
import { SUPPORTED_LANGUAGES, setLanguage } from "@/i18n";

export default function Language() {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const current = useAppStore((s) => s.language);
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (toastTimer.current) clearTimeout(toastTimer.current);
    };
  }, []);

  const currentLang = SUPPORTED_LANGUAGES.find((l) => l.code === current);

  const pick = (code: string, label: string) => {
    Haptics.selectionAsync().catch(() => {});
    setLanguage(code);
    setToastMsg(`Language set to ${label}`);
    if (toastTimer.current) clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToastMsg(null), 2200);
  };

  return (
    <Screen style={{ padding: 0 }}>
      <Stack.Screen options={{ title: "Language" }} />
      <ScrollView
        contentContainerStyle={{
          padding: t.spacing.lg,
          gap: t.spacing.md,
          paddingBottom: Math.max(insets.bottom + 24, 40),
        }}
      >
        <Surface level={1} padded>
          <SectionHeader
            title="App language"
            subtitle={
              currentLang
                ? `Currently using ${currentLang.label} (${currentLang.code.toUpperCase()})`
                : "Choose your display language"
            }
            right={<IconBadge icon="language-outline" tone="brand" size={36} />}
          />
        </Surface>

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

        <SectionCard title="Display language" subtitle="Changes apply across navigation and labels">
          {SUPPORTED_LANGUAGES.map((l, idx) => {
            const active = current === l.code;
            return (
              <ListRow
                key={l.code}
                last={idx === SUPPORTED_LANGUAGES.length - 1}
                left={
                  <IconBadge
                    icon="language-outline"
                    tone={active ? "brand" : "neutral"}
                    size={32}
                  />
                }
                title={l.label}
                subtitle={l.code.toUpperCase()}
                right={
                  active ? <Badge label="Selected" tone="success" dot size="xs" /> : undefined
                }
                onPress={() => pick(l.code, l.label)}
              />
            );
          })}
        </SectionCard>
      </ScrollView>
    </Screen>
  );
}
