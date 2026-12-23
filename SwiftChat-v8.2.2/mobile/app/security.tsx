import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { Alert, KeyboardAvoidingView, Platform, ScrollView, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import * as Haptics from "expo-haptics";
import { Text } from "@/components/AppText";
import { Stack, router } from "expo-router";
import { Screen } from "@/components/Screen";
import { Button } from "@/components/Button";
import { Input } from "@/components/Input";
import { useTheme } from "@/theme/ThemeProvider";
import {
  EmptyState,
  Icon,
  IconBadge,
  SectionHeader,
  Surface,
  Toggle,
  type IconBadgeTone,
  type IconName,
} from "@/components/ui";
import { SectionCard, StatusPill } from "@/components/DashboardKit";
import { useAuth } from "@/auth/AuthProvider";
import {
  getBiometricCapability,
  promptBiometric,
  type BiometricCapability,
} from "@/auth/biometrics";
import { hasPin, setPin, clearPin } from "@/auth/pin";
import { loadPrefs } from "@/auth/prefs";
import { lockNow } from "@/auth/lock";

export default function Security() {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const { user, prefs, updatePrefs, signOut } = useAuth();
  const [cap, setCap] = useState<BiometricCapability | null>(null);
  const [pinSet, setPinSet] = useState(false);
  const [checking, setChecking] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [biometricEnabled, setBiometricEnabled] = useState(Boolean(prefs?.biometricEnabled));
  const [rememberDevice, setRememberDevice] = useState(Boolean(prefs?.rememberDevice));
  const [newPin, setNewPin] = useState("");
  const [confirmPin, setConfirmPin] = useState("");
  const [pinError, setPinError] = useState<string | null>(null);
  const [savingPin, setSavingPin] = useState(false);
  const [removingPin, setRemovingPin] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const showToast = useCallback((msg: string) => {
    setToastMsg(msg);
    if (toastTimer.current) clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToastMsg(null), 2400);
  }, []);

  useEffect(() => {
    const latest = user ? loadPrefs(user.id) : prefs;
    setBiometricEnabled(Boolean(latest?.biometricEnabled));
    setRememberDevice(Boolean(latest?.rememberDevice));
  }, [user, prefs]);

  useEffect(() => {
    return () => {
      if (toastTimer.current) clearTimeout(toastTimer.current);
    };
  }, []);

  const loadSecurityState = useCallback(async () => {
    setChecking(true);
    setLoadError(null);
    try {
      const [c, p] = await Promise.all([getBiometricCapability(), hasPin()]);
      setCap(c);
      setPinSet(p);
    } catch (e) {
      setLoadError(
        e instanceof Error ? e.message : "Could not check device security capabilities",
      );
    } finally {
      setChecking(false);
    }
  }, []);

  useEffect(() => {
    void loadSecurityState();
  }, [loadSecurityState]);

  async function toggleBiometric(v: boolean) {
    if (v) {
      if (!cap?.hasHardware) {
        Alert.alert("Unavailable", "No biometric hardware on this device.");
        return;
      }
      if (!cap.isEnrolled) {
        Alert.alert(
          "Set up biometrics",
          "Enroll Face ID / fingerprint in system settings first.",
        );
        return;
      }
      const r = await promptBiometric("Confirm to enable biometric unlock");
      if (!r.ok) return;
    }
    Haptics.selectionAsync().catch(() => {});
    setBiometricEnabled(v);
    updatePrefs({ biometricEnabled: v });
    showToast(v ? "Biometric unlock enabled" : "Biometric unlock disabled");
  }

  function toggleRememberDevice(v: boolean) {
    Haptics.selectionAsync().catch(() => {});
    setRememberDevice(v);
    updatePrefs({ rememberDevice: v });
  }

  async function savePin() {
    if (savingPin) return;
    setPinError(null);
    if (newPin !== confirmPin) {
      setPinError("PINs do not match");
      return;
    }
    setSavingPin(true);
    try {
      await setPin(newPin);
      setPinSet(true);
      setNewPin("");
      setConfirmPin("");
      updatePrefs({ pinEnabled: true });
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
      showToast("App PIN saved");
    } catch (e) {
      setPinError(e instanceof Error ? e.message : "PIN must be 4–8 digits");
    } finally {
      setSavingPin(false);
    }
  }

  async function removePin() {
    if (removingPin) return;
    setRemovingPin(true);
    try {
      await clearPin();
      setPinSet(false);
      updatePrefs({ pinEnabled: false });
      Haptics.selectionAsync().catch(() => {});
      showToast("App PIN removed");
    } catch (e) {
      Alert.alert("Could not remove PIN", e instanceof Error ? e.message : "Unknown error");
    } finally {
      setRemovingPin(false);
    }
  }

  const biometricStatus = cap
    ? cap.hasHardware
      ? cap.isEnrolled
        ? { label: "Ready", tone: "success" as const }
        : { label: "Not enrolled", tone: "warning" as const }
      : { label: "No hardware", tone: "muted" as const }
    : undefined;

  const lockActive = Boolean(biometricEnabled || pinSet);

  return (
    <Screen style={{ padding: 0 }}>
      <Stack.Screen options={{ title: "Security" }} />
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === "ios" ? "padding" : "height"}
      >
        <ScrollView
          contentContainerStyle={{
            padding: t.spacing.lg,
            gap: t.spacing.lg,
            paddingBottom: Math.max(insets.bottom + 24, 40),
          }}
          keyboardShouldPersistTaps="handled"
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
            <SectionHeader
              title="Device protection"
              subtitle={
                lockActive
                  ? "App lock is active on this device"
                  : "Enable biometrics or a PIN to protect workspace data"
              }
              right={
                <IconBadge
                  icon={lockActive ? "shield-checkmark" : "shield-outline"}
                  tone={lockActive ? "emerald" : "amber"}
                  size={36}
                />
              }
            />
          </Surface>

          <SectionCard
            title="Unlock & Device Trust"
            action={
              biometricStatus ? (
                <StatusPill label={biometricStatus.label} tone={biometricStatus.tone} dot />
              ) : undefined
            }
          >
            {checking && !cap ? (
              <EmptyState compact icon="shield-outline" loading text="Checking device security…" />
            ) : loadError ? (
              <EmptyState
                compact
                icon="alert-circle-outline"
                text="Security check unavailable"
                subtitle={loadError}
                actionLabel="Retry"
                onAction={() => void loadSecurityState()}
              />
            ) : (
              <>
                <Row
                  icon="finger-print-outline"
                  tone="blue"
                  label="Biometric unlock"
                  hint={
                    cap
                      ? cap.hasHardware
                        ? cap.isEnrolled
                          ? "Use Face ID or fingerprint"
                          : "Enroll biometrics in device settings"
                        : "No biometric hardware"
                      : undefined
                  }
                >
                  <Toggle
                    value={biometricEnabled}
                    onValueChange={(v) => void toggleBiometric(v)}
                  />
                </Row>
                <Row
                  icon="phone-portrait-outline"
                  tone="emerald"
                  label="Remember this device"
                  hint="Uses a device-trust record on the server"
                  last
                >
                  <Toggle value={rememberDevice} onValueChange={toggleRememberDevice} />
                </Row>
              </>
            )}
          </SectionCard>

          <SectionCard
            title="App PIN"
            action={pinSet ? <StatusPill label="Configured" tone="success" dot /> : undefined}
          >
            {pinSet ? (
              <Button
                title={removingPin ? "Removing…" : "Remove PIN"}
                variant="secondary"
                icon="trash-outline"
                loading={removingPin}
                onPress={() => void removePin()}
                pill
                fullWidth
              />
            ) : (
              <View style={{ gap: t.spacing.sm }}>
                <Input
                  label="New PIN (4–8 digits)"
                  value={newPin}
                  onChangeText={(v) => {
                    setNewPin(v);
                    if (pinError) setPinError(null);
                  }}
                  leftIcon="keypad-outline"
                  keyboardType="number-pad"
                  secureTextEntry
                  maxLength={8}
                />
                <Input
                  label="Confirm PIN"
                  value={confirmPin}
                  onChangeText={(v) => {
                    setConfirmPin(v);
                    if (pinError) setPinError(null);
                  }}
                  error={pinError ?? undefined}
                  leftIcon="keypad-outline"
                  keyboardType="number-pad"
                  secureTextEntry
                  maxLength={8}
                />
                <Button
                  title={savingPin ? "Saving…" : "Save PIN"}
                  loading={savingPin}
                  onPress={() => void savePin()}
                  disabled={newPin.length < 4 || confirmPin.length < 4}
                  pill
                  fullWidth
                />
              </View>
            )}
          </SectionCard>

          <SectionCard title="Session">
            <View style={{ gap: t.spacing.sm }}>
              <Button
                title="Lock now"
                variant="secondary"
                icon="lock-closed-outline"
                onPress={lockNow}
                pill
                fullWidth
              />
              <Button
                title={signingOut ? "Signing out…" : "Sign out and forget this device"}
                variant="destructive"
                icon="log-out-outline"
                loading={signingOut}
                pill
                fullWidth
                onPress={async () => {
                  if (signingOut) return;
                  setSigningOut(true);
                  try {
                    await signOut({ forgetDevice: true });
                    router.replace("/(auth)/sign-in");
                  } catch (e) {
                    Alert.alert(
                      "Could not sign out",
                      e instanceof Error ? e.message : "Try again.",
                    );
                  } finally {
                    setSigningOut(false);
                  }
                }}
              />
            </View>
          </SectionCard>
        </ScrollView>
      </KeyboardAvoidingView>
    </Screen>
  );
}

function Row({
  icon,
  tone,
  label,
  hint,
  children,
  last,
}: {
  icon: IconName;
  tone: IconBadgeTone;
  label: string;
  hint?: string;
  children: ReactNode;
  last?: boolean;
}) {
  const t = useTheme();
  return (
    <View
      style={{
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "space-between",
        gap: t.spacing.sm,
        paddingVertical: 10,
        borderBottomWidth: last ? 0 : 1,
        borderBottomColor: t.colors.hairline,
        minWidth: 0,
      }}
    >
      <IconBadge icon={icon} tone={tone} size={32} />
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text
          style={[t.typography.title, { color: t.colors.foreground, letterSpacing: 0 }]}
          numberOfLines={1}
        >
          {label}
        </Text>
        {hint ? (
          <Text
            style={[t.typography.small, { color: t.colors.mutedFg, letterSpacing: 0 }]}
            numberOfLines={2}
          >
            {hint}
          </Text>
        ) : null}
      </View>
      {children}
    </View>
  );
}
