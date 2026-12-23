import { useState, type ComponentProps } from "react";
import { Tabs } from "expo-router";
import { Pressable, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useTheme } from "@/theme/ThemeProvider";
import { useAppStore } from "@/stores/appStore";
import { AppHeader } from "@/components/AppHeader";
import { MoreSheet } from "@/components/MoreSheet";
import { Text } from "@/components/AppText";
import { Glyph, type IconName } from "@/components/icon-map";

type TabBarProps = Parameters<NonNullable<ComponentProps<typeof Tabs>["tabBar"]>>[0];

/** Tabs shown on the bar (AI stays a route but is off the 5-item bar). */
const TAB_ICONS: Record<string, IconName> = {
  dashboard: "home",
  inbox: "chatbubbles",
  crm: "people",
  sales: "trending-up",
  more: "grid",
};

/**
 * Bottom bar: each tab is an icon over its label; the selected tab is one rounded,
 * brand-tinted tile around both (not just the icon), so the choice reads at a glance.
 */
function BottomBar({ state, descriptors, emitter, navigateToTab }: TabBarProps) {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const unread = useAppStore((s) => s.unreadInbox);
  return (
    <View
      style={{
        flexDirection: "row",
        backgroundColor: t.surfaces.header.background,
        borderTopColor: t.surfaces.header.border,
        borderTopWidth: t.surfaces.header.borderWidth,
        paddingTop: 6,
        paddingHorizontal: 6,
        paddingBottom: Math.max(insets.bottom, 6),
      }}
    >
      {state.routes.map((route, index) => {
        const icon = TAB_ICONS[route.name];
        if (!icon) return null;
        const focused = state.index === index;
        const label = descriptors[route.key]?.options.title ?? route.name;
        const color = focused ? t.colors.primary : t.colors.mutedFg;
        const badge =
          route.name === "inbox" && unread > 0 ? (unread > 99 ? "99+" : String(unread)) : null;
        const onPress = () => {
          const event = emitter.emit({
            type: "tabPress",
            target: route.key,
            canPreventDefault: true,
          });
          if (!focused && !event.defaultPrevented) navigateToTab(route.key);
        };
        return (
          <Pressable
            key={route.key}
            accessibilityRole="tab"
            accessibilityState={{ selected: focused }}
            accessibilityLabel={badge ? `${label}, ${badge} unread` : label}
            onPress={onPress}
            onLongPress={() => emitter.emit({ type: "tabLongPress", target: route.key })}
            style={{ flex: 1, alignItems: "center" }}
          >
            {({ pressed }) => (
              <View
                collapsable={false}
                style={{
                  width: 64,
                  height: 60,
                  borderRadius: t.radius.md,
                  borderCurve: "continuous",
                  overflow: "hidden",
                  alignItems: "center",
                  justifyContent: "center",
                  gap: 3,
                }}
              >
                {focused || pressed ? (
                  <View
                    key={focused ? "active" : "pressed"}
                    pointerEvents="none"
                    style={{
                      ...StyleSheet.absoluteFill,
                      borderRadius: t.radius.md,
                      borderCurve: "continuous",
                      backgroundColor: focused ? t.colors.primaryMuted : t.colors.muted,
                    }}
                  />
                ) : null}
                <View>
                  <Glyph name={icon} size={22} color={color} strokeWidth={focused ? 2.25 : 1.75} />
                  {badge ? (
                    <View
                      style={{
                        position: "absolute",
                        top: -5,
                        left: 13,
                        minWidth: 17,
                        height: 17,
                        borderRadius: 8.5,
                        paddingHorizontal: 4,
                        backgroundColor: t.colors.destructive,
                        borderWidth: 1.5,
                        borderColor: focused ? t.colors.primaryMuted : t.surfaces.header.background,
                        alignItems: "center",
                        justifyContent: "center",
                      }}
                    >
                      <Text
                        style={{
                          color: "#FFFFFF",
                          fontSize: 9.5,
                          fontWeight: "700",
                          letterSpacing: 0,
                        }}
                      >
                        {badge}
                      </Text>
                    </View>
                  ) : null}
                </View>
                <Text
                  numberOfLines={1}
                  style={{
                    fontSize: 12,
                    letterSpacing: 0,
                    color,
                    fontWeight: focused ? "700" : "600",
                  }}
                >
                  {label}
                </Text>
              </View>
            )}
          </Pressable>
        );
      })}
    </View>
  );
}

export default function TabsLayout() {
  const [moreOpen, setMoreOpen] = useState(false);
  return (
    <>
      <Tabs
        tabBar={(props) => <BottomBar {...props} />}
        screenOptions={{
          headerShown: true,
          header: () => <AppHeader />,
        }}
      >
        <Tabs.Screen
          name="dashboard"
          options={{
            title: "Home",
          }}
        />
        <Tabs.Screen
          name="inbox"
          options={{
            title: "Inbox",
          }}
        />
        <Tabs.Screen
          name="crm"
          options={{
            title: "CRM",
          }}
        />
        <Tabs.Screen
          name="sales"
          options={{
            title: "Sales",
          }}
        />
        {/* AI stays a route (opened from More / dashboard) but is off the 5-item bar. */}
        <Tabs.Screen name="ai" options={{ title: "AI", href: null }} />
        {/* More opens a bottom sheet instead of navigating; /more stays a valid route for deep links. */}
        <Tabs.Screen
          name="more"
          options={{
            title: "More",
          }}
          listeners={{
            tabPress: (e) => {
              e.preventDefault();
              setMoreOpen(true);
            },
          }}
        />
      </Tabs>
      <MoreSheet visible={moreOpen} onClose={() => setMoreOpen(false)} />
    </>
  );
}
