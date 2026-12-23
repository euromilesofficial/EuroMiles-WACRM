import { Stack } from "expo-router";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { QueryClientProvider } from "@tanstack/react-query";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { useEffect, type ReactNode } from "react";
import { queryClient } from "@/api/queryClient";
import { AuthProvider, useAuth } from "@/auth/AuthProvider";
import { ThemeProvider, useTheme } from "@/theme/ThemeProvider";
import { NetworkGate } from "@/offline/NetworkGate";
import { registerForPush } from "@/notifications/push";
import { useNotificationListeners } from "@/notifications/listeners";
import { LockGate } from "@/auth/LockGate";
import { useDeepLinks } from "@/native/links";
import { registerBackgroundSync } from "@/native/background";
import { ErrorBoundary } from "@/components/ErrorBoundary";
import { SplashOverlay } from "@/components/SplashOverlay";
import { keepSplashUntilReady, hideSplash } from "@/lib/perf";
import { useFonts } from "expo-font";
import { interFonts } from "@/theme/fonts";
import { FontsReadyContext, useFontsReady } from "@/theme/fontsReady";
import { useAppStore } from "@/stores/appStore";
import { useWorkspaceLookSync } from "@/theme/workspaceLook";
import { useInboxUnreadSync } from "@/notifications/inboxUnread";
import "@/i18n";

keepSplashUntilReady();

function PushRegistrar() {
  const { session } = useAuth();
  useNotificationListeners();
  useEffect(() => {
    if (session) registerForPush().catch(() => {});
  }, [session]);
  return null;
}

/** Follows the workspace theme set on the web, live (see theme/workspaceLook.ts). */
function LookSync() {
  const { session } = useAuth();
  const workspaceId = useAppStore((s) => s.activeWorkspace);
  useWorkspaceLookSync(workspaceId, Boolean(session));
  useInboxUnreadSync(workspaceId, Boolean(session));
  return null;
}

function NativeBridges() {
  useDeepLinks();
  useEffect(() => {
    registerBackgroundSync().catch(() => {});
  }, []);
  return null;
}

/** Stack headers follow Layer-1 chrome (#161618 dark / #FFFFFF light) and workspace content surface. */
function ThemedStack({ children }: { children: ReactNode }) {
  const t = useTheme();
  const fontsReady = useFontsReady();
  return (
    <Stack
      screenOptions={{
        headerShown: false,
        headerBackButtonDisplayMode: "minimal",
        headerStyle: { backgroundColor: t.surfaces.header.background },
        headerTintColor: t.surfaces.header.icon,
        headerTitleStyle: fontsReady
          ? { fontSize: 17, fontFamily: "Inter_600SemiBold", color: t.surfaces.header.foreground }
          : { fontSize: 17, fontWeight: "600", color: t.surfaces.header.foreground },
        headerShadowVisible: false,
        contentStyle: { backgroundColor: t.surfaces.content.background },
      }}
    >
      {children}
    </Stack>
  );
}

export default function RootLayout() {
  // Inter loads in the background; until it is ready (or if it fails) text stays in
  // the system font, so the first paint is never blocked.
  const [fontsLoaded, fontError] = useFonts(interFonts);
  const fontsReady = fontsLoaded && !fontError;
  useEffect(() => {
    // Release native splash on first paint of the root — subtrees hydrate underneath.
    const t = setTimeout(() => {
      hideSplash();
    }, 50);
    return () => clearTimeout(t);
  }, []);
  return (
    <ErrorBoundary>
      <FontsReadyContext.Provider value={fontsReady}>
        <GestureHandlerRootView style={{ flex: 1 }}>
          <SafeAreaProvider>
            <ThemeProvider>
              <QueryClientProvider client={queryClient}>
                <AuthProvider>
                  <NetworkGate>
                    <PushRegistrar />
                    <LookSync />
                    <NativeBridges />
                    <LockGate>
                      <ThemedStack>
                        <Stack.Screen name="(auth)" />
                        <Stack.Screen name="(tabs)" />
                        <Stack.Screen
                          name="scanner"
                          options={{ presentation: "modal", headerShown: false }}
                        />
                        <Stack.Screen
                          name="device"
                          options={{
                            presentation: "card",
                            headerShown: true,
                            title: "Device capabilities",
                          }}
                        />
                        <Stack.Screen
                          name="commerce"
                          options={{ headerShown: true, title: "Commerce" }}
                        />
                        <Stack.Screen
                          name="workspaces"
                          options={{ headerShown: true, title: "Workspaces" }}
                        />
                        <Stack.Screen
                          name="security"
                          options={{ headerShown: true, title: "Security" }}
                        />
                        <Stack.Screen
                          name="readiness"
                          options={{ headerShown: true, title: "Readiness" }}
                        />
                        <Stack.Screen
                          name="notifications"
                          options={{ presentation: "card", headerShown: true }}
                        />
                        <Stack.Screen
                          name="notification-preferences"
                          options={{ presentation: "card", headerShown: true }}
                        />
                        <Stack.Screen
                          name="dashboard/performance"
                          options={{ headerShown: true }}
                        />
                        <Stack.Screen name="dashboard/tasks" options={{ headerShown: true }} />
                        <Stack.Screen
                          name="dashboard/appointments"
                          options={{ headerShown: true }}
                        />
                        <Stack.Screen
                          name="dashboard/conversation-analytics"
                          options={{ headerShown: true }}
                        />
                        <Stack.Screen
                          name="dashboard/sales-analytics"
                          options={{ headerShown: true }}
                        />
                        <Stack.Screen
                          name="dashboard/quick-reports"
                          options={{ headerShown: true }}
                        />
                        <Stack.Screen name="settings/profile" options={{ headerShown: true }} />
                        <Stack.Screen name="settings/workspace" options={{ headerShown: true }} />
                        <Stack.Screen name="settings/appearance" options={{ headerShown: true }} />
                        <Stack.Screen name="settings/language" options={{ headerShown: true }} />
                      </ThemedStack>
                    </LockGate>
                  </NetworkGate>
                </AuthProvider>
              </QueryClientProvider>
              <SplashOverlay ready={fontsReady} />
            </ThemeProvider>
          </SafeAreaProvider>
        </GestureHandlerRootView>
      </FontsReadyContext.Provider>
    </ErrorBoundary>
  );
}
