import { useEffect, useState, type ReactNode } from "react";
import { View, StyleSheet, KeyboardAvoidingView, Platform } from "react-native";
import { Text } from "@/components/AppText";
import { Screen } from "@/components/Screen";
import { Input } from "@/components/Input";
import { Button } from "@/components/Button";
import { Card, Icon } from "@/components/ui";
import { useTheme } from "@/theme/ThemeProvider";
import { useAuth } from "./AuthProvider";
import { useLockStore } from "./lock";
import { promptBiometric, getBiometricCapability, type BiometricCapability } from "./biometrics";
import { hasPin, verifyPin } from "./pin";
import { loadPrefs } from "./prefs";

/**
 * Full-screen overlay shown when the app is locked. Order of preference:
 *   1. Biometric (Face ID / Touch ID / fingerprint) if enabled + enrolled
 *   2. App PIN if set
 *   3. Sign out escape hatch
 * The Supabase session is preserved — this only gates UI, not the token.
 */
export function LockGate({ children }: { children: ReactNode }) {
  const locked = useLockStore((s) => s.locked);
  const setLocked = useLockStore((s) => s.setLocked);
  const { prefs, signOut, user, loading } = useAuth();
  const t = useTheme();

  const [cap, setCap] = useState<BiometricCapability | null>(null);
  const [pinConfigured, setPinConfigured] = useState(false);
  const [pin, setPin] = useState("");
  const [error, setError] = useState<string>();

  // Key on the user id, not the prefs object: the session object is replaced on every
  // auth event, which re-ran this effect and cancelled the check before it resolved.
  const userId = user?.id ?? null;
  useEffect(() => {
    if (!locked || loading) return;
    // Locked without a session (e.g. it expired): nothing to protect, let auth routing take over.
    if (!userId) {
      setLocked(false);
      return;
    }
    let active = true;
    const p = loadPrefs(userId);
    Promise.all([getBiometricCapability(), hasPin()]).then(([c, pinSet]) => {
      if (!active) return;
      setCap(c);
      setPinConfigured(pinSet);
      // No unlock factor configured (biometrics off/unenrolled and no PIN): there is
      // nothing to verify, so don't trap the user behind a sign-out-only screen.
      if (!(p.biometricEnabled && c.hasHardware && c.isEnrolled) && !pinSet) setLocked(false);
    });
    return () => {
      active = false;
    };
  }, [locked, loading, userId, setLocked]);

  useEffect(() => {
    // Auto-prompt biometric when we open the lock screen.
    if (!locked) return;
    if (!prefs?.biometricEnabled) return;
    if (!cap?.hasHardware || !cap.isEnrolled) return;
    promptBiometric("Unlock SwiftChat").then((r) => {
      if (r.ok) setLocked(false);
      else if (r.reason && r.reason !== "cancelled") setError(r.reason.replace("_", " "));
    });
  }, [locked, prefs?.biometricEnabled, cap, setLocked]);

  if (!locked) return <>{children}</>;

  // Keep the navigator mounted under an opaque overlay instead of replacing it: unmounting
  // it on a cold start threw away the deep-linked route (e.g. /conversation/:id) and the
  // app fell back to the index redirect.

  return (
    <View style={{ flex: 1 }}>
      {children}
      <View style={[StyleSheet.absoluteFill, { backgroundColor: t.surfaces.content.background }]}>
        <Screen>
          <KeyboardAvoidingView
            behavior={Platform.OS === "ios" ? "padding" : undefined}
            style={{ flex: 1, justifyContent: "center" }}
          >
            <View
              style={{
                width: "100%",
                maxWidth: 420,
                alignSelf: "center",
                gap: t.spacing.lg,
              }}
            >
              <View style={{ alignItems: "center", gap: t.spacing.sm }}>
                <View
                  style={{
                    width: 52,
                    height: 52,
                    borderRadius: t.radius.lg,
                    backgroundColor: t.colors.primaryMuted,
                    borderWidth: 1,
                    borderColor: t.colors.border,
                    alignItems: "center",
                    justifyContent: "center",
                  }}
                >
                  <Icon name="lock-closed" size="lg" color={t.colors.primary} />
                </View>
                <Text style={[t.typography.h1, { color: t.colors.foreground, textAlign: "center" }]}>
                  App locked
                </Text>
                <Text style={[t.typography.small, { color: t.colors.mutedFg, textAlign: "center" }]}>
                  Verify it's you to continue
                </Text>
              </View>

              <Card
                style={{
                  padding: t.spacing.xl,
                  borderRadius: t.radius.xl,
                  backgroundColor: t.isDark ? t.colors.surfaceChrome : t.colors.card,
                  gap: t.spacing.md,
                }}
              >
                {prefs?.biometricEnabled && cap?.hasHardware && cap.isEnrolled ? (
                  <Button
                    icon={cap.kind === "faceId" ? "scan-outline" : "finger-print-outline"}
                    title={`Unlock with ${cap.kind === "faceId" ? "Face ID" : cap.kind === "touchId" ? "Touch ID" : "biometrics"}`}
                    fullWidth
                    onPress={async () => {
                      const r = await promptBiometric("Unlock SwiftChat");
                      if (r.ok) setLocked(false);
                      else if (r.reason !== "cancelled") setError(r.reason.replace("_", " "));
                    }}
                  />
                ) : null}

                {pinConfigured ? (
                  <View style={{ gap: t.spacing.sm }}>
                    <Input
                      label="Enter PIN"
                      value={pin}
                      onChangeText={setPin}
                      leftIcon="keypad-outline"
                      keyboardType="number-pad"
                      secureTextEntry
                      maxLength={8}
                    />
                    <Button
                      title="Unlock with PIN"
                      variant="secondary"
                      fullWidth
                      onPress={async () => {
                        const r = await verifyPin(pin);
                        if (r.ok) {
                          setLocked(false);
                          setPin("");
                          setError(undefined);
                        } else if (r.reason === "locked") {
                          setError(
                            `Locked. Try again in ${Math.ceil((r.remainingMs ?? 0) / 60000)} min.`,
                          );
                        } else if (r.reason === "invalid") {
                          setError(`Wrong PIN. ${r.attemptsLeft ?? 0} attempts left.`);
                        } else {
                          setError("PIN not set up");
                        }
                      }}
                    />
                  </View>
                ) : null}

                {error ? (
                  <View
                    style={{
                      flexDirection: "row",
                      alignItems: "center",
                      gap: 8,
                      padding: t.spacing.md,
                      borderRadius: t.radius.md,
                      backgroundColor: t.colors.destructiveMuted,
                      borderWidth: 1,
                      borderColor: t.colors.destructive,
                    }}
                  >
                    <Icon name="alert-circle-outline" size="sm" color={t.colors.destructiveFg} />
                    <Text style={[t.typography.small, { color: t.colors.destructiveFg, flex: 1 }]}>
                      {error}
                    </Text>
                  </View>
                ) : null}

                <Button
                  title="Sign out instead"
                  variant="ghost"
                  size="sm"
                  onPress={() => signOut()}
                />
              </Card>
            </View>
          </KeyboardAvoidingView>
        </Screen>
      </View>
    </View>
  );
}
