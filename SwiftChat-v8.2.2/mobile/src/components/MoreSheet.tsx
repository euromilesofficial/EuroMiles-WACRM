import { useEffect, useRef, type ReactNode } from "react";
import {
  Alert,
  Animated,
  Easing,
  Linking,
  Modal,
  Pressable,
  ScrollView,
  View,
  useWindowDimensions,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { router, type Href } from "expo-router";
import { Text } from "@/components/AppText";
import { IconBadge, type IconBadgeTone, type IconName } from "@/components/ui";
import { useTheme } from "@/theme/ThemeProvider";
import { flush, pending } from "@/offline/outbox";
import { env } from "@/lib/env";
import { useAppStore } from "@/stores/appStore";

/**
 * Pro UI bottom sheet: card surface, 20px top corners, hairline rim, grab handle,
 * dimmed backdrop that closes on tap. The backdrop fades, the panel slides up.
 */
export function BottomSheet({
  visible,
  onClose,
  title,
  children,
}: {
  visible: boolean;
  onClose: () => void;
  title?: string;
  children: ReactNode;
}) {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const { height } = useWindowDimensions();
  const y = useRef(new Animated.Value(height)).current;

  useEffect(() => {
    if (!visible) return;
    y.setValue(height);
    Animated.timing(y, {
      toValue: 0,
      duration: 260,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    }).start();
  }, [visible, height, y]);

  const modal = t.surfaces.modal;

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <View style={{ flex: 1, justifyContent: "flex-end", backgroundColor: modal.backdropColor }}>
        <Pressable
          accessibilityLabel="Close"
          style={{ position: "absolute", top: 0, right: 0, bottom: 0, left: 0 }}
          onPress={onClose}
        />
        <Animated.View
          style={{
            transform: [{ translateY: y }],
            maxHeight: "80%",
            backgroundColor: modal.background,
            borderTopLeftRadius: modal.radius,
            borderTopRightRadius: modal.radius,
            borderWidth: modal.borderWidth,
            borderBottomWidth: 0,
            borderColor: modal.border,
            paddingTop: 8,
            paddingBottom: Math.max(insets.bottom, 16),
          }}
        >
          <View
            style={{
              width: 36,
              height: 4,
              borderRadius: 2,
              backgroundColor: t.colors.borderStrong,
              alignSelf: "center",
              marginBottom: 8,
            }}
          />
          {title ? (
            <Text
              style={[
                t.typography.title,
                {
                  color: modal.foreground,
                  paddingHorizontal: 20,
                  paddingBottom: 8,
                  letterSpacing: 0,
                },
              ]}
            >
              {title}
            </Text>
          ) : null}
          <ScrollView
            contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 8, gap: 12 }}
            showsVerticalScrollIndicator={false}
          >
            {children}
          </ScrollView>
        </Animated.View>
      </View>
    </Modal>
  );
}

export type SheetItem = {
  label: string;
  icon: IconName;
  href?: Href;
  badge?: number;
  onPress?: () => void;
};
export type SheetGroup = { title: string; tone?: IconBadgeTone; items: SheetItem[] };

const GROUP_TONE: Record<string, IconBadgeTone> = {
  Sales: "emerald",
  Apps: "purple",
  Workspace: "blue",
  Settings: "neutral",
  System: "amber",
  Create: "brand",
};

/** Every destination that is not on the bottom bar, grouped like the web sidebar. */
export function moreGroups(unreadNotifications = 0): SheetGroup[] {
  const outbox = pending().length;
  return [
    {
      title: "Sales",
      items: [
        { label: "Pipeline", icon: "git-branch-outline", href: "/sales/kanban" },
        { label: "Quotes", icon: "document-text-outline", href: "/sales/quotes" },
        { label: "Invoices", icon: "receipt-outline", href: "/sales/invoices" },
        { label: "Appointments", icon: "calendar-outline", href: "/sales/appointments" },
        { label: "Calendar", icon: "today-outline", href: "/sales/calendar" },
      ],
    },
    {
      title: "Apps",
      items: [
        { label: "AI Studio", icon: "sparkles-outline", href: "/(tabs)/ai" },
        { label: "Commerce", icon: "cart-outline", href: "/commerce" },
      ],
    },
    {
      title: "Workspace",
      items: [
        {
          label: "Notifications",
          icon: "notifications-outline",
          href: "/notifications",
          badge: unreadNotifications > 0 ? unreadNotifications : undefined,
        },
        { label: "Workspaces", icon: "swap-horizontal-outline", href: "/workspaces" },
        { label: "Workspace settings", icon: "settings-outline", href: "/settings/workspace" },
      ],
    },
    {
      title: "Settings",
      items: [
        { label: "Profile", icon: "person-outline", href: "/settings/profile" },
        { label: "Appearance", icon: "color-palette-outline", href: "/settings/appearance" },
        { label: "Language", icon: "language-outline", href: "/settings/language" },
        { label: "Alerts", icon: "options-outline", href: "/notification-preferences" },
        { label: "Security", icon: "lock-closed-outline", href: "/security" },
      ],
    },
    {
      title: "System",
      items: [
        {
          label: "Outbox",
          icon: "cloud-upload-outline",
          badge: outbox > 0 ? outbox : undefined,
          onPress: () => {
            const count = pending().length;
            if (count === 0) {
              Alert.alert("Offline outbox", "All changes are synced — 0 pending mutations.");
              return;
            }
            void flush()
              .then(({ ok, failed }) => {
                Alert.alert(
                  "Offline outbox",
                  `Synced ${ok} change${ok === 1 ? "" : "s"}${failed ? ` · ${failed} remaining` : ""}.`,
                );
              })
              .catch(() => {
                Alert.alert("Offline outbox", "Could not sync right now. Will retry when online.");
              });
          },
        },
        { label: "Readiness", icon: "pulse-outline", href: "/readiness" },
        ...(env.API_BASE_URL
          ? [
              {
                label: "Web app",
                icon: "open-outline" as IconName,
                onPress: () => {
                  void Linking.openURL(env.API_BASE_URL!).catch(() => {});
                },
              },
            ]
          : []),
      ],
    },
  ];
}

/** Quick-create actions (same hrefs as the dashboard quick actions). */
export const CREATE_GROUPS: SheetGroup[] = [
  {
    title: "Create",
    items: [
      { label: "New Lead", icon: "locate-outline", href: "/crm/new?kind=lead" },
      { label: "New Contact", icon: "person-add-outline", href: "/crm/new?kind=contact" },
      { label: "New Company", icon: "business-outline", href: "/crm/new?kind=company" },
      { label: "New Deal", icon: "briefcase-outline", href: "/sales/kanban" },
      { label: "New Task", icon: "checkbox-outline", href: "/dashboard/tasks" },
    ],
  },
];

function Tile({
  item,
  tone = "brand",
  badgeRingColor,
  onDone,
}: {
  item: SheetItem;
  tone?: IconBadgeTone;
  badgeRingColor?: string;
  onDone?: () => void;
}) {
  const t = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={item.label}
      onPress={() => {
        onDone?.();
        if (item.onPress) item.onPress();
        else if (item.href) router.push(item.href);
      }}
      style={({ pressed }) => ({
        width: "25%",
        minWidth: 0,
        alignItems: "center",
        paddingVertical: 10,
        paddingHorizontal: 4,
        borderRadius: t.radius.md,
        backgroundColor: pressed ? t.colors.muted : "transparent",
      })}
    >
      <View style={{ position: "relative" }}>
        <IconBadge icon={item.icon} tone={tone} size={40} />
        {item.badge != null && item.badge > 0 ? (
          <View
            style={{
              position: "absolute",
              top: -4,
              right: -6,
              minWidth: 18,
              height: 18,
              paddingHorizontal: 4,
              borderRadius: 9,
              alignItems: "center",
              justifyContent: "center",
              backgroundColor: t.colors.primary,
              borderWidth: 1.5,
              borderColor: badgeRingColor ?? t.surfaces.modal.background,
            }}
          >
            <Text
              style={[
                t.tabularNums,
                { color: t.colors.primaryFg, fontSize: 10, fontWeight: "700", letterSpacing: 0 },
              ]}
            >
              {item.badge > 99 ? "99+" : item.badge}
            </Text>
          </View>
        ) : null}
      </View>
      <Text
        numberOfLines={2}
        style={{
          marginTop: 6,
          fontSize: 13,
          lineHeight: 16.5,
          letterSpacing: 0,
          textAlign: "center",
          color: t.colors.foreground,
          fontWeight: "500",
          minWidth: 0,
        }}
      >
        {item.label}
      </Text>
    </Pressable>
  );
}

/** Grouped tile grid, 4 per row. Used by the More sheet, the "+" sheet and the /more fallback page. */
export function TileGrid({
  groups,
  badgeRingColor,
  onDone,
}: {
  groups: SheetGroup[];
  badgeRingColor?: string;
  onDone?: () => void;
}) {
  const t = useTheme();
  return (
    <>
      {groups.map((g, idx) => {
        const tone = g.tone ?? GROUP_TONE[g.title] ?? "brand";
        return (
          <View
            key={g.title}
            style={{
              gap: 6,
              paddingTop: idx > 0 ? 12 : 0,
              borderTopWidth: idx > 0 ? 1 : 0,
              borderTopColor: t.colors.hairline,
            }}
          >
            <Text
              style={{
                fontSize: 12,
                fontWeight: "600",
                letterSpacing: 0,
                textTransform: "uppercase",
                color: t.colors.mutedFg,
                marginLeft: 4,
              }}
            >
              {g.title}
            </Text>
            <View style={{ flexDirection: "row", flexWrap: "wrap" }}>
              {g.items.map((it) => (
                <Tile
                  key={it.label}
                  item={it}
                  tone={tone}
                  badgeRingColor={badgeRingColor}
                  onDone={onDone}
                />
              ))}
            </View>
          </View>
        );
      })}
    </>
  );
}

export function MoreSheet({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  const unreadNotifications = useAppStore((s) => s.unreadNotifications);
  return (
    <BottomSheet visible={visible} onClose={onClose}>
      <TileGrid groups={moreGroups(unreadNotifications)} onDone={onClose} />
    </BottomSheet>
  );
}

export function CreateSheet({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  return (
    <BottomSheet visible={visible} onClose={onClose}>
      <TileGrid groups={CREATE_GROUPS} onDone={onClose} />
    </BottomSheet>
  );
}
