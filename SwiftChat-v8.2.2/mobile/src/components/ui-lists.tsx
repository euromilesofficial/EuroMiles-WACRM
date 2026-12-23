/**
 * Shared list-screen primitives: chip bar, status badge, item card, empty state,
 * segmented control (`atlas-track`), inline buttons, and toggle. Re-exported from '@/components/ui'.
 */
import type { ReactNode } from "react";
import {
  View,
  Pressable,
  ScrollView,
  ActivityIndicator,
  Switch,
  type SwitchProps,
  type StyleProp,
  type ViewStyle,
} from "react-native";
import { Text } from "@/components/AppText";
import { useTheme } from "@/theme/ThemeProvider";
import { Icon, type IconName } from "./ui";

/** Horizontal, scrollable row of chips with the standard screen inset. */
export function ChipBar({ children, inset = 16 }: { children: ReactNode; inset?: number }) {
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      style={{ flexGrow: 0, flexShrink: 0 }}
      contentContainerStyle={{
        paddingHorizontal: inset,
        paddingVertical: 12,
        gap: 8,
        alignItems: "center",
      }}
    >
      {children}
    </ScrollView>
  );
}

export type Tone =
  "neutral" | "primary" | "success" | "warning" | "destructive" | "info" | "purple" | "outline";

/** Status badge matching web `.status-badge` (pill, optional 6px status dot, soft or solid). */
export function Badge({
  label,
  tone = "neutral",
  appearance = "soft",
  dot = false,
  size = "default",
  rawLabel = false,
  style,
}: {
  label: string;
  tone?: Tone;
  appearance?: "soft" | "solid";
  dot?: boolean;
  size?: "default" | "xs";
  rawLabel?: boolean;
  style?: StyleProp<ViewStyle>;
}) {
  const t = useTheme();
  const softMap: Record<Tone, { bg: string; fg: string; border?: string }> = {
    neutral: { bg: t.colors.muted, fg: t.isDark ? "#D4D4D8" : "#3F3F46" },
    primary: { bg: t.colors.primaryMuted, fg: t.colors.primary },
    success: { bg: t.colors.successMuted, fg: t.colors.success },
    warning: { bg: t.colors.warningMuted, fg: t.colors.warningFg },
    destructive: { bg: t.colors.destructiveMuted, fg: t.colors.destructiveFg },
    info: { bg: t.colors.infoMuted, fg: t.colors.info },
    purple: { bg: t.colors.purpleMuted, fg: t.colors.purple },
    outline: { bg: "transparent", fg: t.colors.foreground, border: t.colors.border },
  };
  const solidMap: Record<Tone, { bg: string; fg: string; border?: string }> = {
    neutral: { bg: t.isDark ? "#3F3F46" : "#52525B", fg: "#FFFFFF" },
    primary: { bg: t.colors.primary, fg: t.colors.primaryFg },
    success: { bg: "#059669", fg: "#FFFFFF" },
    warning: { bg: "#D97706", fg: "#FFFFFF" },
    destructive: { bg: "#DC2626", fg: "#FFFFFF" },
    info: { bg: "#2563EB", fg: "#FFFFFF" },
    purple: { bg: "#7C3AED", fg: "#FFFFFF" },
    outline: { bg: "transparent", fg: t.colors.foreground, border: t.colors.border },
  };
  const { bg, fg, border } = (appearance === "solid" ? solidMap : softMap)[tone];
  const text = rawLabel ? label : label.replace(/_/g, " ");
  const display = rawLabel ? text : text.charAt(0).toUpperCase() + text.slice(1);
  const isXs = size === "xs";

  return (
    <View
      style={[
        {
          flexDirection: "row",
          alignItems: "center",
          gap: isXs ? 4 : 6,
          backgroundColor: bg,
          borderWidth: border ? 1 : 0,
          borderColor: border,
          paddingHorizontal: isXs ? 8 : 11,
          height: isXs ? 22 : 28,
          borderRadius: t.components.badge.radius,
          flexShrink: 0,
        },
        style,
      ]}
    >
      {dot ? (
        <View
          style={{
            width: isXs ? 5 : 6,
            height: isXs ? 5 : 6,
            borderRadius: isXs ? 2.5 : 3,
            backgroundColor:
              appearance === "solid" && tone !== "outline" ? "rgba(255,255,255,0.85)" : fg,
          }}
        />
      ) : null}
      <Text
        numberOfLines={1}
        style={{ color: fg, fontSize: isXs ? 11.5 : 13, fontWeight: "500", letterSpacing: 0 }}
      >
        {display}
      </Text>
    </View>
  );
}

/** Map a record status to a badge tone, the same way across quotes, invoices, orders… */
export function statusTone(status: string | null | undefined): Tone {
  const s = (status ?? "").toLowerCase();
  if (
    [
      "paid",
      "accepted",
      "completed",
      "delivered",
      "fulfilled",
      "active",
      "won",
      "confirmed",
      "done",
    ].includes(s)
  )
    return "success";
  if (
    [
      "rejected",
      "cancelled",
      "canceled",
      "refunded",
      "failed",
      "overdue",
      "lost",
      "void",
      "no_show",
    ].includes(s)
  )
    return "destructive";
  if (["partial", "pending", "expired", "unpaid", "processing"].includes(s)) return "warning";
  if (["viewed", "scheduled"].includes(s)) return "info";
  if (["sent", "open", "new"].includes(s)) return "primary";
  return "neutral";
}

/**
 * One list item card (`.layer-2`): title + right-side badge, then free-form body.
 */
export function ItemCard({
  title,
  right,
  children,
  onPress,
  onLongPress,
  highlight,
  style,
}: {
  title: string;
  right?: ReactNode;
  children?: ReactNode;
  onPress?: () => void;
  onLongPress?: () => void;
  highlight?: "primary" | "destructive";
  style?: StyleProp<ViewStyle>;
}) {
  const t = useTheme();
  const border =
    highlight === "primary"
      ? t.colors.primary
      : highlight === "destructive"
        ? t.colors.destructive
        : undefined;
  return (
    <Pressable
      disabled={!onPress && !onLongPress}
      onPress={onPress}
      onLongPress={onLongPress}
      style={({ pressed }) => [
        {
          backgroundColor: pressed ? t.colors.muted : t.colors.card,
          borderRadius: t.radius.lg,
          borderWidth: border ? 1.5 : 0,
          ...(border ? { borderColor: border } : null),
          padding: t.spacing.md,
          gap: 5,
        },
        style,
      ]}
    >
      <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
        <Text
          style={[t.typography.title, { color: t.colors.foreground, flex: 1, minWidth: 0 }]}
          numberOfLines={1}
        >
          {title}
        </Text>
        {right}
      </View>
      {children}
    </Pressable>
  );
}

/** Secondary line inside an ItemCard: a left value and an optional muted right value. */
export function ItemLine({
  left,
  right,
  rightColor,
  muted,
}: {
  left: ReactNode;
  right?: ReactNode;
  rightColor?: string;
  muted?: boolean;
}) {
  const t = useTheme();
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
      <Text
        style={[
          muted ? t.typography.small : t.typography.body,
          { color: muted ? t.colors.mutedFg : t.colors.foreground, flex: 1, minWidth: 0 },
        ]}
        numberOfLines={2}
      >
        {left}
      </Text>
      {right != null ? (
        <Text
          style={[t.typography.small, t.tabularNums, { color: rightColor ?? t.colors.mutedFg }]}
        >
          {right}
        </Text>
      ) : null}
    </View>
  );
}

/** Centered empty / loading / error state with an icon badge and optional action. */
export function EmptyState({
  icon = "file-tray-outline",
  text,
  subtitle,
  loading,
  actionLabel,
  onAction,
  compact = false,
}: {
  icon?: IconName;
  text: string;
  subtitle?: string;
  loading?: boolean;
  actionLabel?: string;
  onAction?: () => void;
  compact?: boolean;
}) {
  const t = useTheme();
  return (
    <View
      style={{
        alignItems: "center",
        gap: compact ? 8 : 10,
        paddingVertical: compact ? 20 : 48,
        paddingHorizontal: compact ? 16 : 24,
      }}
    >
      <View
        style={{
          width: compact ? 40 : 48,
          height: compact ? 40 : 48,
          borderRadius: compact ? t.radius.md : t.radius.lg,
          backgroundColor: t.colors.surfaceLevel1,
          borderWidth: 1,
          borderColor: t.colors.hairline,
          alignItems: "center",
          justifyContent: "center",
        }}
      >
        {loading ? (
          <ActivityIndicator color={t.colors.primary} />
        ) : (
          <Icon name={icon} size={compact ? 18 : 22} color={t.colors.mutedFg} />
        )}
      </View>
      <View style={{ alignItems: "center", gap: 4 }}>
        <Text style={[t.typography.title, { color: t.colors.foreground, textAlign: "center" }]}>
          {text}
        </Text>
        {subtitle ? (
          <Text style={[t.typography.small, { color: t.colors.mutedFg, textAlign: "center" }]}>
            {subtitle}
          </Text>
        ) : null}
      </View>
      {actionLabel && onAction ? (
        <InlineButton title={actionLabel} onPress={onAction} variant="outline" />
      ) : null}
    </View>
  );
}

/**
 * Segmented control matching web `.atlas-track` + `.atlas-track-indicator`:
 * recessed track (`#0C0C0E` dark / `#EAEAEA` light) with a floating active pill (`#242428` / `#FFFFFF`).
 * Also honours workspace `utilities.tabs.style` (`pill` | `underline` | `boxed`).
 */
export function Segmented<K extends string>({
  options,
  value,
  onChange,
  variant,
  scrollable = false,
}: {
  options: { key: K; label: string }[];
  value: K;
  onChange: (k: K) => void;
  variant?: "pill" | "underline" | "boxed";
  scrollable?: boolean;
}) {
  const t = useTheme();
  const tabs = t.components.tabs;
  const styleMode = variant ?? tabs.style;
  const activeBorderColor = t.isDark ? t.colors.brandBorder : t.colors.brandBorder;

  if (styleMode === "underline") {
    const items = options.map((o) => {
      const on = o.key === value;
      return (
        <Pressable
          key={o.key}
          accessibilityRole="tab"
          accessibilityState={{ selected: on }}
          onPress={() => onChange(o.key)}
          style={{
            ...(scrollable ? { paddingHorizontal: 14 } : { flex: 1, minWidth: 0 }),
            height: 40,
            alignItems: "center",
            justifyContent: "center",
            borderBottomWidth: 2,
            borderBottomColor: on ? t.colors.primary : "transparent",
            marginBottom: -1,
          }}
        >
          <Text
            numberOfLines={1}
            style={{
              fontSize: 14,
              fontWeight: on ? "600" : "500",
              letterSpacing: 0,
              color: on ? tabs.activeText : tabs.inactiveText,
            }}
          >
            {o.label}
          </Text>
        </Pressable>
      );
    });

    if (scrollable) {
      return (
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          style={{
            flexGrow: 0,
            flexShrink: 0,
            borderBottomWidth: 1,
            borderBottomColor: t.colors.hairline,
          }}
          contentContainerStyle={{ flexDirection: "row", gap: t.spacing.sm }}
        >
          {items}
        </ScrollView>
      );
    }

    return (
      <View
        style={{
          flexDirection: "row",
          borderBottomWidth: 1,
          borderBottomColor: t.colors.hairline,
          gap: t.spacing.md,
        }}
      >
        {items}
      </View>
    );
  }

  if (styleMode === "boxed") {
    const items = options.map((o) => {
      const on = o.key === value;
      return (
        <Pressable
          key={o.key}
          accessibilityRole="tab"
          accessibilityState={{ selected: on }}
          onPress={() => onChange(o.key)}
          style={{
            ...(scrollable ? { paddingHorizontal: 14 } : { flex: 1, minWidth: 0 }),
            height: 38,
            alignItems: "center",
            justifyContent: "center",
            borderRadius: t.radius.md,
            borderWidth: 1,
            borderColor: on ? t.colors.brandBorder : t.colors.border,
            backgroundColor: on ? t.colors.primaryMuted : t.colors.card,
          }}
        >
          <Text
            numberOfLines={1}
            style={{
              fontSize: 14,
              fontWeight: on ? "600" : "500",
              letterSpacing: 0,
              color: on ? t.colors.primary : tabs.inactiveText,
            }}
          >
            {o.label}
          </Text>
        </Pressable>
      );
    });

    if (scrollable) {
      return (
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          style={{ flexGrow: 0, flexShrink: 0 }}
          contentContainerStyle={{ flexDirection: "row", gap: 6 }}
        >
          {items}
        </ScrollView>
      );
    }

    return <View style={{ flexDirection: "row", gap: 6 }}>{items}</View>;
  }

  const pillItems = options.map((o) => {
    const on = o.key === value;
    return (
      <Pressable
        key={o.key}
        accessibilityRole="tab"
        accessibilityState={{ selected: on }}
        onPress={() => onChange(o.key)}
        style={({ pressed }) => ({
          ...(scrollable ? { paddingHorizontal: 14 } : { flex: 1, minWidth: 0 }),
          height: "100%",
          alignItems: "center",
          justifyContent: "center",
          borderRadius: tabs.itemRadius,
          backgroundColor: on
            ? t.isDark
              ? tabs.activeBg
              : t.colors.card
            : pressed
              ? t.colors.muted
              : "transparent",
          borderWidth: on ? 1 : 0,
          borderColor: activeBorderColor,
        })}
      >
        <Text
          numberOfLines={1}
          style={{
            fontSize: 14,
            fontWeight: on ? "600" : "500",
            letterSpacing: 0,
            color: on ? t.colors.primary : tabs.inactiveText,
          }}
        >
          {o.label}
        </Text>
      </Pressable>
    );
  });

  if (scrollable) {
    return (
      <View
        style={{
          height: 40,
          borderRadius: tabs.listRadius,
          borderWidth: 1,
          borderColor: tabs.listBorder,
          backgroundColor: tabs.listBg,
          overflow: "hidden",
        }}
      >
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          style={{ flexGrow: 0, flexShrink: 0 }}
          contentContainerStyle={{
            flexDirection: "row",
            alignItems: "center",
            padding: 3,
            gap: 3,
            height: 38,
          }}
        >
          {pillItems}
        </ScrollView>
      </View>
    );
  }

  return (
    <View
      style={{
        flexDirection: "row",
        height: 40,
        padding: 3,
        gap: 3,
        borderRadius: tabs.listRadius,
        borderWidth: 1,
        borderColor: tabs.listBorder,
        backgroundColor: tabs.listBg,
      }}
    >
      {pillItems}
    </View>
  );
}

/** Small action button used inside cards (Join, Cancel…). */
export function InlineButton({
  title,
  icon,
  onPress,
  variant = "outline",
  disabled,
}: {
  title: string;
  icon?: IconName;
  onPress: () => void;
  variant?: "primary" | "outline" | "secondary" | "destructive" | "ghost";
  disabled?: boolean;
}) {
  const t = useTheme();
  const btn = t.components.button;
  const fg =
    variant === "primary"
      ? btn.primaryText
      : variant === "destructive"
        ? t.colors.destructive
        : variant === "secondary"
          ? btn.secondaryText
          : variant === "ghost"
            ? btn.ghostText
            : btn.lightText;
  const bg =
    variant === "primary"
      ? btn.primaryBg
      : variant === "secondary"
        ? btn.secondaryBg
        : variant === "outline"
          ? btn.lightBg
          : "transparent";
  const borderWidth = variant === "primary" || variant === "ghost" ? 0 : 1;
  const borderColor =
    variant === "destructive"
      ? t.colors.destructive
      : variant === "secondary"
        ? btn.secondaryBorder
        : btn.lightBorder;

  return (
    <Pressable
      accessibilityRole="button"
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => ({
        flexDirection: "row",
        alignItems: "center",
        gap: 6,
        height: 32,
        paddingHorizontal: 12,
        borderRadius: btn.radius,
        backgroundColor: pressed && variant !== "primary" ? t.colors.muted : bg,
        borderWidth,
        borderColor,
        opacity: disabled ? t.disabledOpacity : pressed ? 0.85 : 1,
      })}
    >
      {icon ? <Icon name={icon} size="xs" color={fg} /> : null}
      <Text style={[t.typography.label, { color: fg }]}>{title}</Text>
    </Pressable>
  );
}

/** Themed switch matching web `.atlas-toggle`: primary track when on, neutral track when off. */
export function Toggle(props: SwitchProps) {
  const t = useTheme();
  const offTrack = t.isDark ? "#323236" : "#D6D6D6";
  return (
    <Switch
      trackColor={{ true: t.colors.primary, false: offTrack }}
      thumbColor="#FFFFFF"
      ios_backgroundColor={offTrack}
      {...props}
    />
  );
}
