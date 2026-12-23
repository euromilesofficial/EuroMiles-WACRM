import { useEffect, useState } from "react";
import { View, KeyboardAvoidingView, Platform, Pressable, ScrollView } from "react-native";
import { Image } from "expo-image";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Text } from "@/components/AppText";
import { router } from "expo-router";
import { Screen } from "@/components/Screen";
import { Input } from "@/components/Input";
import { Button } from "@/components/Button";
import { useAuth } from "@/auth/AuthProvider";
import { useTheme } from "@/theme/ThemeProvider";
import { Badge, Card, Icon } from "@/components/ui";
import { Segmented } from "@/components/ui-lists";
import { BrandMark } from "@/components/BrandMark";

type Mode = "password" | "magic";

export default function SignIn() {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const { signInWithPassword, signInWithOtp, verifyOtp, registerDeviceTrust, updatePrefs } =
    useAuth();
  const [mode, setMode] = useState<Mode>("password");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [otp, setOtp] = useState("");
  const [otpSent, setOtpSent] = useState(false);
  const [remember, setRemember] = useState(true);
  const [error, setError] = useState<string>();
  const [loading, setLoading] = useState(false);
  const [logoFailed, setLogoFailed] = useState(false);
  const remoteLogo = t.isDark
    ? t.brand.logoDarkUrl ?? t.brand.logoUrl
    : t.brand.logoUrl;

  useEffect(() => {
    setLogoFailed(false);
  }, [remoteLogo]);

  async function complete() {
    if (remember) {
      try {
        await registerDeviceTrust();
      } catch {
        /* silent — server side may not have trusted_devices table yet */
      }
    } else {
      updatePrefs({ rememberDevice: false });
    }
    router.replace("/(tabs)/inbox");
  }

  async function submitPassword() {
    setError(undefined);
    setLoading(true);
    const { error: err } = await signInWithPassword(email, password);
    setLoading(false);
    if (err) return setError(err);
    await complete();
  }

  async function requestMagicLink() {
    setError(undefined);
    setLoading(true);
    const { error: err } = await signInWithOtp(email);
    setLoading(false);
    if (err) return setError(err);
    setOtpSent(true);
  }

  async function submitOtp() {
    setError(undefined);
    setLoading(true);
    const { error: err } = await verifyOtp(email, otp);
    setLoading(false);
    if (err) return setError(err);
    await complete();
  }

  return (
    <Screen style={{ padding: 0 }}>
      <KeyboardAvoidingView
        behavior={Platform.OS === "ios" ? "padding" : undefined}
        style={{ flex: 1 }}
      >
        <ScrollView
          contentContainerStyle={{
            flexGrow: 1,
            justifyContent: "center",
            padding: t.spacing.lg,
            paddingBottom: Math.max(insets.bottom, t.spacing.lg),
          }}
          keyboardShouldPersistTaps="handled"
        >
          <View
            style={{
              width: "100%",
              maxWidth: 440,
              alignSelf: "center",
              gap: t.spacing.lg,
            }}
          >
            {/* Minimal brand lockup matching web AuthShell */}
            <View style={{ alignItems: "center", gap: t.spacing.sm }}>
              <View
                style={{
                  flexDirection: "row",
                  alignItems: "center",
                  gap: 10,
                }}
              >
                <View
                  style={{
                    width: 38,
                    height: 38,
                    borderRadius: 10,
                    backgroundColor:
                      remoteLogo && !logoFailed ? "transparent" : t.colors.primaryMuted,
                    alignItems: "center",
                    justifyContent: "center",
                    overflow: "hidden",
                  }}
                >
                  {!logoFailed && remoteLogo ? (
                    <Image
                      source={{ uri: remoteLogo }}
                      style={{ width: 38, height: 38 }}
                      contentFit="contain"
                      onError={() => setLogoFailed(true)}
                    />
                  ) : (
                    <BrandMark size={30} color={t.colors.primary} />
                  )}
                </View>
                <Text style={[t.typography.h2, { color: t.colors.foreground, letterSpacing: 0 }]}>
                  {t.brand.name}
                </Text>
              </View>

              <View style={{ alignItems: "center", gap: 4, marginTop: t.spacing.xs }}>
                <Text
                  style={[t.typography.h1, { color: t.colors.foreground, textAlign: "center" }]}
                >
                  Welcome back
                </Text>
                <Text
                  style={[t.typography.small, { color: t.colors.mutedFg, textAlign: "center" }]}
                >
                  Sign in to your {t.brand.name} workspace
                </Text>
              </View>

              <View
                style={{
                  flexDirection: "row",
                  flexWrap: "wrap",
                  justifyContent: "center",
                  gap: 6,
                  marginTop: 2,
                }}
              >
                <Badge label="Unified Inbox" tone="neutral" size="xs" dot />
                <Badge label="AI Copilot" tone="primary" size="xs" />
                <Badge label="Real-time sync" tone="success" size="xs" dot />
              </View>
            </View>

            <Card
              style={{
                padding: t.spacing.xl,
                borderRadius: t.radius.xl,
                backgroundColor: t.isDark ? t.colors.surfaceChrome : t.colors.card,
                borderColor: t.colors.border,
              }}
            >
              <View style={{ gap: t.spacing.lg }}>
                <Segmented<Mode>
                  options={[
                    { key: "password", label: "Password" },
                    { key: "magic", label: "Magic link" },
                  ]}
                  value={mode}
                  onChange={(m) => {
                    setMode(m);
                    setOtpSent(false);
                    setError(undefined);
                  }}
                />

                <Input
                  label="Email"
                  value={email}
                  onChangeText={setEmail}
                  placeholder="you@company.com"
                  leftIcon="mail-outline"
                  autoCapitalize="none"
                  autoComplete="email"
                  keyboardType="email-address"
                />

                {mode === "password" ? (
                  <>
                    <Input
                      label="Password"
                      value={password}
                      onChangeText={setPassword}
                      placeholder="Enter your password"
                      leftIcon="lock-closed-outline"
                      secureTextEntry
                      autoComplete="password"
                    />
                    <Button
                      title="Sign in"
                      iconRight="arrow-forward"
                      onPress={submitPassword}
                      loading={loading}
                      fullWidth
                    />
                  </>
                ) : otpSent ? (
                  <>
                    <Input
                      label="6-digit code"
                      value={otp}
                      onChangeText={setOtp}
                      placeholder="000000"
                      leftIcon="keypad-outline"
                      keyboardType="number-pad"
                      maxLength={6}
                    />
                    <Button title="Verify code" onPress={submitOtp} loading={loading} fullWidth />
                    <Button
                      title="Resend code"
                      variant="ghost"
                      size="sm"
                      onPress={requestMagicLink}
                    />
                  </>
                ) : (
                  <Button
                    title="Send magic link"
                    icon="sparkles-outline"
                    onPress={requestMagicLink}
                    loading={loading}
                    fullWidth
                  />
                )}

                <Pressable
                  accessibilityRole="checkbox"
                  accessibilityState={{ checked: remember }}
                  hitSlop={8}
                  onPress={() => setRemember((v) => !v)}
                  style={({ pressed }) => ({
                    flexDirection: "row",
                    alignItems: "center",
                    gap: 10,
                    opacity: pressed ? 0.78 : 1,
                  })}
                >
                  <View
                    style={{
                      width: 20,
                      height: 20,
                      borderRadius: 6,
                      borderWidth: 1.5,
                      borderColor: remember ? t.colors.primary : t.colors.borderStrong,
                      backgroundColor: remember ? t.colors.primary : t.colors.inputBg,
                      alignItems: "center",
                      justifyContent: "center",
                    }}
                  >
                    {remember ? (
                      <Icon name="checkmark" size={13} color={t.colors.primaryFg} />
                    ) : null}
                  </View>
                  <Text
                    style={[t.typography.small, { color: t.colors.foreground, fontWeight: "500" }]}
                  >
                    Remember this device
                  </Text>
                </Pressable>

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
              </View>
            </Card>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </Screen>
  );
}
