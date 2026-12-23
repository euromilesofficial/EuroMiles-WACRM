import { useEffect, useId, useMemo, useRef, useState } from "react";
import { Animated, Easing, StyleSheet, View } from "react-native";
import { Image } from "expo-image";
import Svg, {
  Circle,
  Defs,
  LinearGradient,
  Path,
  Pattern,
  RadialGradient,
  Rect,
  Stop,
} from "react-native-svg";
import { Text } from "@/components/AppText";
import { BrandMark } from "@/components/BrandMark";
import { useTheme } from "@/theme/ThemeProvider";
import {
  DEFAULT_SPLASH_CONFIG,
  useAppStore,
  type SplashConfig,
  type SplashPreloaderStyle,
} from "@/stores/appStore";

function hexLuminance(hex: string): number | null {
  const m = hex.trim().match(/^#([0-9a-f]{6}|[0-9a-f]{3})$/i);
  if (!m) return null;
  const raw = m[1].length === 3 ? [...m[1]].map((c) => c + c).join("") : m[1];
  const r = parseInt(raw.slice(0, 2), 16) / 255;
  const g = parseInt(raw.slice(2, 4), 16) / 255;
  const b = parseInt(raw.slice(4, 6), 16) / 255;
  const lin = (c: number) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
  return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
}

function resolveSplashPalette(
  config: SplashConfig,
  themeIsDark: boolean,
  themePrimary: string,
) {
  const customBg = config.backgroundColor?.trim() || null;
  const lum = customBg ? hexLuminance(customBg) : null;
  const isDark = lum != null ? lum < 0.42 : themeIsDark;
  const bg = customBg || (isDark ? "#111114" : "#F6F6F6");
  const accent = config.accentColor?.trim() || themePrimary || "#0DBF84";
  const fg = isDark ? "#F9FAFB" : "#111827";
  const mutedFg = isDark ? "rgba(249,250,251,0.65)" : "rgba(17,24,39,0.62)";
  const patternStroke = isDark ? "#FFFFFF" : "#0F172A";
  return { isDark, bg, accent, fg, mutedFg, patternStroke };
}

function SplashPreloader({
  kind,
  accent,
  fg,
  compact = false,
}: {
  kind: SplashPreloaderStyle;
  accent: string;
  fg: string;
  compact?: boolean;
}) {
  const spin = useRef(new Animated.Value(0)).current;
  const pulse = useRef(new Animated.Value(0)).current;
  const bar = useRef(new Animated.Value(0)).current;
  const d0 = useRef(new Animated.Value(0)).current;
  const d1 = useRef(new Animated.Value(0)).current;
  const d2 = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (kind === "none") return;
    const loops: Animated.CompositeAnimation[] = [];

    if (kind === "spinner") {
      spin.setValue(0);
      const l = Animated.loop(
        Animated.timing(spin, {
          toValue: 1,
          duration: 850,
          easing: Easing.linear,
          useNativeDriver: true,
        }),
      );
      loops.push(l);
      l.start();
    } else if (kind === "pulse") {
      pulse.setValue(0);
      const l = Animated.loop(
        Animated.sequence([
          Animated.timing(pulse, {
            toValue: 1,
            duration: 750,
            easing: Easing.inOut(Easing.ease),
            useNativeDriver: true,
          }),
          Animated.timing(pulse, {
            toValue: 0,
            duration: 750,
            easing: Easing.inOut(Easing.ease),
            useNativeDriver: true,
          }),
        ]),
      );
      loops.push(l);
      l.start();
    } else if (kind === "bar") {
      bar.setValue(0);
      const l = Animated.loop(
        Animated.timing(bar, {
          toValue: 1,
          duration: 1150,
          easing: Easing.inOut(Easing.cubic),
          useNativeDriver: true,
        }),
      );
      loops.push(l);
      l.start();
    } else if (kind === "dots") {
      [d0, d1, d2].forEach((val, idx) => {
        val.setValue(0);
        const l = Animated.loop(
          Animated.sequence([
            Animated.delay(idx * 140),
            Animated.timing(val, {
              toValue: 1,
              duration: 360,
              easing: Easing.out(Easing.quad),
              useNativeDriver: true,
            }),
            Animated.timing(val, {
              toValue: 0,
              duration: 360,
              easing: Easing.in(Easing.quad),
              useNativeDriver: true,
            }),
            Animated.delay(Math.max(0, (2 - idx) * 140)),
          ]),
        );
        loops.push(l);
        l.start();
      });
    }

    return () => {
      loops.forEach((l) => l.stop());
    };
  }, [kind, spin, pulse, bar, d0, d1, d2]);

  if (kind === "none") return null;

  if (kind === "spinner") {
    const size = compact ? 20 : 26;
    const rotate = spin.interpolate({ inputRange: [0, 1], outputRange: ["0deg", "360deg"] });
    return (
      <Animated.View style={{ transform: [{ rotate }] }}>
        <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
          <Circle cx="12" cy="12" r="9.5" stroke={fg} strokeOpacity={0.18} strokeWidth="2.5" />
          <Path
            d="M12 2.5C17.2467 2.5 21.5 6.75329 21.5 12"
            stroke={accent}
            strokeWidth="2.5"
            strokeLinecap="round"
          />
        </Svg>
      </Animated.View>
    );
  }

  if (kind === "pulse") {
    const size = compact ? 14 : 18;
    const scale = pulse.interpolate({ inputRange: [0, 1], outputRange: [0.85, 1.35] });
    const opacity = pulse.interpolate({ inputRange: [0, 1], outputRange: [0.45, 0.95] });
    return (
      <View style={{ width: size * 2, height: size * 2, alignItems: "center", justifyContent: "center" }}>
        <Animated.View
          style={{
            position: "absolute",
            width: size * 1.7,
            height: size * 1.7,
            borderRadius: 999,
            backgroundColor: accent,
            opacity: pulse.interpolate({ inputRange: [0, 1], outputRange: [0.35, 0.08] }),
            transform: [{ scale }],
          }}
        />
        <Animated.View
          style={{
            width: size * 0.65,
            height: size * 0.65,
            borderRadius: 999,
            backgroundColor: accent,
            opacity,
          }}
        />
      </View>
    );
  }

  if (kind === "bar") {
    const trackW = compact ? 84 : 120;
    const thumbW = compact ? 30 : 44;
    const translateX = bar.interpolate({
      inputRange: [0, 1],
      outputRange: [-thumbW, trackW],
    });
    return (
      <View
        style={{
          width: trackW,
          height: compact ? 3 : 4,
          borderRadius: 999,
          overflow: "hidden",
          backgroundColor: fg,
          opacity: 0.9,
        }}
      >
        <View
          style={{
            ...StyleSheet.absoluteFill,
            backgroundColor: fg,
            opacity: 0.14,
          }}
        />
        <Animated.View
          style={{
            width: thumbW,
            height: "100%",
            borderRadius: 999,
            backgroundColor: accent,
            transform: [{ translateX }],
          }}
        />
      </View>
    );
  }

  const dotSize = compact ? 5.5 : 7;
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: compact ? 5 : 7 }}>
      {[d0, d1, d2].map((val, i) => (
        <Animated.View
          key={i}
          style={{
            width: dotSize,
            height: dotSize,
            borderRadius: 999,
            backgroundColor: accent,
            opacity: val.interpolate({ inputRange: [0, 1], outputRange: [0.35, 1] }),
            transform: [
              {
                translateY: val.interpolate({
                  inputRange: [0, 1],
                  outputRange: [0, compact ? -3.5 : -5],
                }),
              },
            ],
          }}
        />
      ))}
    </View>
  );
}

/**
 * Reusable themed splash surface — used both by the full-screen boot `SplashOverlay`
 * and by the live preview card in Settings → Appearance.
 */
export function SplashCanvas({
  config,
  compact = false,
}: {
  config: SplashConfig;
  compact?: boolean;
}) {
  const t = useTheme();
  const uid = useId().replace(/:/g, "");
  const [logoError, setLogoError] = useState(false);

  const pal = useMemo(
    () => resolveSplashPalette(config, t.isDark, t.colors.primary),
    [config, t.isDark, t.colors.primary],
  );

  // Pick dark/light brand logo automatically based on splash surface luminance / device mode.
  const logoUri = pal.isDark
    ? (t.brand.logoDarkUrl ?? t.brand.logoUrl)
    : (t.brand.logoUrl ?? t.brand.logoDarkUrl);

  useEffect(() => {
    setLogoError(false);
  }, [logoUri]);

  const logoSize = compact ? 42 : 76;
  const gradId = `sp-grad-${uid}`;
  const auraAId = `sp-aura-a-${uid}`;
  const auraBId = `sp-aura-b-${uid}`;
  const patId = `sp-pat-${uid}`;

  return (
    <View style={[StyleSheet.absoluteFill, { backgroundColor: pal.bg }]}>
      <Svg
        style={StyleSheet.absoluteFill}
        width="100%"
        height="100%"
        preserveAspectRatio="none"
      >
        <Defs>
          <LinearGradient id={gradId} x1="0" y1="0" x2="1" y2="1">
            <Stop offset="0%" stopColor={pal.bg} stopOpacity="1" />
            <Stop offset="55%" stopColor={pal.accent} stopOpacity={pal.isDark ? "0.18" : "0.12"} />
            <Stop offset="100%" stopColor={pal.bg} stopOpacity="1" />
          </LinearGradient>
          <RadialGradient id={auraAId} cx="20%" cy="22%" r="65%">
            <Stop offset="0%" stopColor={pal.accent} stopOpacity={pal.isDark ? "0.32" : "0.22"} />
            <Stop offset="100%" stopColor={pal.accent} stopOpacity="0" />
          </RadialGradient>
          <RadialGradient id={auraBId} cx="82%" cy="80%" r="60%">
            <Stop offset="0%" stopColor={pal.accent} stopOpacity={pal.isDark ? "0.22" : "0.15"} />
            <Stop offset="100%" stopColor={pal.accent} stopOpacity="0" />
          </RadialGradient>
          {config.pattern === "dots" && (
            <Pattern id={patId} width="22" height="22" patternUnits="userSpaceOnUse">
              <Circle
                cx="3"
                cy="3"
                r="1.35"
                fill={pal.patternStroke}
                fillOpacity={pal.isDark ? 0.09 : 0.08}
              />
            </Pattern>
          )}
          {config.pattern === "grid" && (
            <Pattern id={patId} width="28" height="28" patternUnits="userSpaceOnUse">
              <Path
                d="M 28 0 L 0 0 0 28"
                fill="none"
                stroke={pal.patternStroke}
                strokeWidth="1"
                strokeOpacity={pal.isDark ? 0.08 : 0.06}
              />
            </Pattern>
          )}
        </Defs>

        {config.backgroundStyle === "gradient" && (
          <Rect x="0" y="0" width="100%" height="100%" fill={`url(#${gradId})`} />
        )}
        {config.backgroundStyle === "aurora" && (
          <>
            <Rect x="0" y="0" width="100%" height="100%" fill={`url(#${auraAId})`} />
            <Rect x="0" y="0" width="100%" height="100%" fill={`url(#${auraBId})`} />
          </>
        )}
        {(config.pattern === "dots" || config.pattern === "grid") && (
          <Rect x="0" y="0" width="100%" height="100%" fill={`url(#${patId})`} />
        )}
        {config.pattern === "rings" && (
          <>
            <Circle
              cx="50%"
              cy="46%"
              r={compact ? "42" : "96"}
              fill="none"
              stroke={pal.patternStroke}
              strokeOpacity={pal.isDark ? 0.09 : 0.07}
              strokeWidth="1"
            />
            <Circle
              cx="50%"
              cy="46%"
              r={compact ? "72" : "158"}
              fill="none"
              stroke={pal.patternStroke}
              strokeOpacity={pal.isDark ? 0.06 : 0.05}
              strokeWidth="1"
            />
            <Circle
              cx="50%"
              cy="46%"
              r={compact ? "104" : "228"}
              fill="none"
              stroke={pal.patternStroke}
              strokeOpacity={pal.isDark ? 0.04 : 0.035}
              strokeWidth="1"
            />
          </>
        )}
      </Svg>

      <View
        style={{
          flex: 1,
          alignItems: "center",
          justifyContent: "center",
          paddingHorizontal: compact ? 16 : 32,
          gap: compact ? 8 : 14,
        }}
      >
        <View
          style={{
            width: logoSize + (compact ? 18 : 30),
            height: logoSize + (compact ? 18 : 30),
            borderRadius: compact ? 18 : 28,
            alignItems: "center",
            justifyContent: "center",
            backgroundColor: pal.isDark ? "rgba(255,255,255,0.05)" : "rgba(255,255,255,0.72)",
            borderWidth: 1,
            borderColor: pal.isDark ? "rgba(255,255,255,0.10)" : "rgba(15,23,42,0.08)",
          }}
        >
          {logoUri && !logoError ? (
            <Image
              source={{ uri: logoUri }}
              style={{ width: logoSize, height: logoSize }}
              contentFit="contain"
              onError={() => setLogoError(true)}
            />
          ) : (
            <BrandMark size={logoSize * 0.82} color={pal.accent} />
          )}
        </View>

        {config.showTagline ? (
          <View style={{ alignItems: "center", gap: compact ? 1 : 3 }}>
            <Text
              style={{
                fontSize: compact ? 14 : 20,
                fontWeight: "700",
                letterSpacing: -0.3,
                color: pal.fg,
              }}
            >
              {t.brand.name || "SwiftChat"}
            </Text>
          </View>
        ) : null}

        <View style={{ marginTop: compact ? 4 : 10, minHeight: compact ? 18 : 26, justifyContent: "center" }}>
          <SplashPreloader
            kind={config.preloader}
            accent={pal.accent}
            fg={pal.fg}
            compact={compact}
          />
        </View>
      </View>
    </View>
  );
}

/**
 * Full-screen animated splash overlay shown at boot and whenever the user taps
 * "Preview" in Appearance settings. Adapts logo/background to Dark, Light, or
 * System mode and fades out smoothly once the app is ready.
 */
export function SplashOverlay({ ready }: { ready: boolean }) {
  const config = useAppStore((s) => s.splashConfig) ?? DEFAULT_SPLASH_CONFIG;
  const previewNonce = useAppStore((s) => s.splashPreviewNonce);
  const [visible, setVisible] = useState(true);
  const [minElapsed, setMinElapsed] = useState(false);

  const opacity = useRef(new Animated.Value(1)).current;
  const scale = useRef(new Animated.Value(0.93)).current;

  // Entrance & minimum hold timer (also re-runs when previewNonce increments).
  useEffect(() => {
    setVisible(true);
    setMinElapsed(false);
    opacity.setValue(previewNonce > 0 ? 0 : 1);
    scale.setValue(0.93);

    Animated.parallel([
      Animated.timing(opacity, {
        toValue: 1,
        duration: 280,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }),
      Animated.timing(scale, {
        toValue: 1,
        duration: 340,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }),
    ]).start();

    const holdMs = previewNonce > 0 ? 1450 : 620;
    const minTimer = setTimeout(() => setMinElapsed(true), holdMs);
    return () => clearTimeout(minTimer);
  }, [previewNonce, opacity, scale]);

  // Safety cap so a slow font never locks the splash past 950ms on boot.
  const [forceReady, setForceReady] = useState(false);
  useEffect(() => {
    const cap = setTimeout(() => setForceReady(true), 950);
    return () => clearTimeout(cap);
  }, []);

  useEffect(() => {
    if (!visible) return;
    if (!minElapsed) return;
    if (previewNonce === 0 && !ready && !forceReady) return;

    Animated.parallel([
      Animated.timing(opacity, {
        toValue: 0,
        duration: 320,
        easing: Easing.inOut(Easing.cubic),
        useNativeDriver: true,
      }),
      Animated.timing(scale, {
        toValue: 1.04,
        duration: 320,
        easing: Easing.inOut(Easing.cubic),
        useNativeDriver: true,
      }),
    ]).start(({ finished }) => {
      if (finished) setVisible(false);
    });
  }, [visible, minElapsed, ready, forceReady, previewNonce, opacity, scale]);

  if (!visible) return null;

  return (
    <Animated.View
      pointerEvents="none"
      style={[
        StyleSheet.absoluteFill,
        {
          zIndex: 9999,
          opacity,
          transform: [{ scale }],
        },
      ]}
    >
      <SplashCanvas config={config} />
    </Animated.View>
  );
}
