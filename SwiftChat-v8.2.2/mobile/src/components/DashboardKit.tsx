import type { ReactNode } from "react";
import { View, Pressable, type StyleProp, type ViewStyle } from "react-native";
import { Glyph, type IconName } from "@/components/icon-map";
import { Text } from "@/components/AppText";
import { useTheme } from "@/theme/ThemeProvider";
import { Badge, IconBadge, Surface, type IconBadgeTone, type Tone } from "@/components/ui";

function toneColor(t: ReturnType<typeof useTheme>, tone: IconBadgeTone): string {
  switch (tone) {
    case "emerald":
      return t.colors.success;
    case "amber":
      return t.colors.warning;
    case "rose":
      return t.colors.destructive;
    case "blue":
      return t.colors.info;
    case "purple":
      return t.colors.purple;
    case "neutral":
      return t.colors.mutedFg;
    case "brand":
    default:
      return t.colors.primary;
  }
}

export function KpiTile({
  label,
  value,
  hint,
  tone = "default",
  icon,
  onPress,
  style,
}: {
  label: string;
  value: string | number;
  hint?: string;
  tone?: "default" | "success" | "warning" | "destructive";
  icon?: IconName;
  onPress?: () => void;
  style?: StyleProp<ViewStyle>;
}) {
  const t = useTheme();
  const valueColor =
    tone === "success"
      ? t.colors.success
      : tone === "warning"
        ? t.colors.warning
        : tone === "destructive"
          ? t.colors.destructive
          : t.colors.foreground;

  const badgeTone: IconBadgeTone =
    tone === "success"
      ? "emerald"
      : tone === "warning"
        ? "amber"
        : tone === "destructive"
          ? "rose"
          : "brand";

  const content = (
    <>
      {icon ? (
        <IconBadge icon={icon} tone={badgeTone} size={32} style={{ marginBottom: 8 }} />
      ) : null}
      <Text
        style={[
          t.tabularNums,
          { fontSize: 22, fontWeight: "600", letterSpacing: 0, color: valueColor },
        ]}
        numberOfLines={1}
        adjustsFontSizeToFit
        minimumFontScale={0.75}
      >
        {value}
      </Text>
      <Text
        style={{
          marginTop: 5,
          fontSize: 14.5,
          fontWeight: "500",
          letterSpacing: 0,
          color: t.colors.foreground,
        }}
        numberOfLines={1}
      >
        {label}
      </Text>
      {hint ? (
        <Text
          style={{
            marginTop: 2,
            fontSize: 12.5,
            fontWeight: "400",
            letterSpacing: 0,
            color: t.colors.mutedFg,
          }}
          numberOfLines={1}
        >
          {hint}
        </Text>
      ) : null}
    </>
  );

  // Two per row: grow from a ~half basis so the wrap row always fits exactly 2.
  const baseStyle: ViewStyle = {
    ...t.card,
    overflow: "hidden",
    flexGrow: 1,
    width: "45%",
    minWidth: 136,
    padding: t.spacing.md,
  };

  if (onPress) {
    return (
      <Pressable
        accessibilityRole="button"
        onPress={onPress}
        style={({ pressed }) => [
          baseStyle,
          pressed ? { backgroundColor: t.colors.muted } : undefined,
          style,
        ]}
      >
        {content}
      </Pressable>
    );
  }

  return <View style={[baseStyle, style]}>{content}</View>;
}

/** Pro UI KPI tile matching web `StatCard`: vertical stack with IconBadge + trend pill, value, sentence-case label, and hint. */
export function MetricCard({
  label,
  value,
  hint,
  hintTone = "muted",
  icon,
  tone = "brand",
  loading = false,
  onPress,
  style,
}: {
  label: string;
  value: string | number;
  hint?: string;
  hintTone?: "up" | "down" | "muted";
  icon?: IconName;
  tone?: IconBadgeTone;
  loading?: boolean;
  onPress?: () => void;
  style?: StyleProp<ViewStyle>;
}) {
  const t = useTheme();
  const hintColor =
    hintTone === "up"
      ? t.colors.success
      : hintTone === "down"
        ? t.colors.destructiveFg
        : t.colors.mutedFg;
  const showTrend = !loading && (hintTone === "up" || hintTone === "down");

  const content = (
    <View style={{ minWidth: 0 }}>
      {icon || showTrend ? (
        <View
          style={{
            flexDirection: "row",
            alignItems: "center",
            justifyContent: "space-between",
          }}
        >
          {icon ? <IconBadge icon={icon} tone={tone} size={32} /> : <View />}
          {showTrend ? (
            <View
              style={{
                width: 22,
                height: 22,
                borderRadius: t.radius.full,
                alignItems: "center",
                justifyContent: "center",
                backgroundColor:
                  hintTone === "up" ? t.colors.successMuted : t.colors.destructiveMuted,
              }}
            >
              <Glyph
                name={hintTone === "up" ? "trending-up" : "trending-down"}
                size={13}
                color={hintTone === "up" ? t.colors.success : t.colors.destructiveFg}
              />
            </View>
          ) : (
            <View />
          )}
        </View>
      ) : null}

      {loading ? (
        <>
          <View
            style={{
              marginTop: icon || showTrend ? 10 : 0,
              height: 26,
              width: 64,
              borderRadius: 6,
              backgroundColor: t.colors.muted,
            }}
          />
          <Text
            numberOfLines={1}
            style={{
              marginTop: 4,
              fontSize: 13,
              fontWeight: "500",
              letterSpacing: 0,
              color: t.colors.foreground,
            }}
          >
            {label}
          </Text>
          {hint ? (
            <View
              style={{
                marginTop: 4,
                height: 12,
                width: 84,
                borderRadius: 4,
                backgroundColor: t.colors.muted,
              }}
            />
          ) : null}
        </>
      ) : (
        <>
          <Text
            numberOfLines={1}
            adjustsFontSizeToFit
            minimumFontScale={0.75}
            style={[
              t.tabularNums,
              {
                marginTop: icon || showTrend ? 10 : 0,
                fontSize: 22,
                fontWeight: "600",
                letterSpacing: 0,
                color: t.colors.foreground,
              },
            ]}
          >
            {value}
          </Text>
          <Text
            numberOfLines={1}
            style={{
              marginTop: 4,
              fontSize: 13,
              fontWeight: "500",
              letterSpacing: 0,
              color: t.colors.foreground,
            }}
          >
            {label}
          </Text>
          {hint ? (
            <Text
              numberOfLines={1}
              style={{
                marginTop: 2,
                fontSize: 11.5,
                fontWeight: hintTone === "muted" ? "400" : "500",
                letterSpacing: 0,
                color: hintColor,
              }}
            >
              {hint}
            </Text>
          ) : null}
        </>
      )}
    </View>
  );

  const baseStyle: ViewStyle = {
    ...t.card,
    overflow: "hidden",
    flexGrow: 1,
    width: "45%",
    minWidth: 136,
    padding: t.spacing.md,
  };

  if (onPress) {
    return (
      <Pressable
        accessibilityRole="button"
        onPress={onPress}
        style={({ pressed }) => [
          baseStyle,
          pressed ? { backgroundColor: t.colors.muted } : undefined,
          style,
        ]}
      >
        {content}
      </Pressable>
    );
  }

  return <View style={[baseStyle, style]}>{content}</View>;
}

/** Proportional progress bar inside a `Surface level={1}` track. */
export function ProgressRow({
  label,
  value,
  max = 100,
  valueLabel,
  tone = "brand",
  style,
}: {
  label: string;
  value: number;
  max?: number;
  valueLabel?: string;
  tone?: IconBadgeTone;
  style?: StyleProp<ViewStyle>;
}) {
  const t = useTheme();
  const safeMax = max > 0 ? max : 100;
  const pct = Math.max(0, Math.min(100, (value / safeMax) * 100));
  const fill = toneColor(t, tone);

  return (
    <View style={[{ gap: 6 }, style]}>
      <View
        style={{
          flexDirection: "row",
          alignItems: "center",
          justifyContent: "space-between",
          gap: 8,
        }}
      >
        <Text
          numberOfLines={1}
          style={[
            t.typography.small,
            { flex: 1, minWidth: 0, color: t.colors.foreground, fontWeight: "500" },
          ]}
        >
          {label}
        </Text>
        <Text
          numberOfLines={1}
          style={[
            t.typography.small,
            t.tabularNums,
            { color: t.colors.mutedFg, fontWeight: "600" },
          ]}
        >
          {valueLabel ?? `${Math.round(pct)}%`}
        </Text>
      </View>
      <Surface
        level={1}
        style={{
          height: 8,
          borderRadius: 4,
          borderWidth: 1,
          borderColor: t.colors.hairline,
        }}
      >
        <View
          style={{
            height: "100%",
            width: `${pct}%`,
            borderRadius: 4,
            backgroundColor: fill,
          }}
        />
      </Surface>
    </View>
  );
}

export type BarChartItem = {
  label: string;
  value: number;
  tone?: IconBadgeTone;
  hint?: string;
};

/** SectionCard + Surface level={1} chart container with proportional bars and tabular counts. */
export function BarChartCard({
  title,
  subtitle,
  action,
  items,
  orientation = "horizontal",
  emptyText = "No data yet",
  formatValue,
  style,
}: {
  title: string;
  subtitle?: string;
  action?: ReactNode;
  items: BarChartItem[];
  orientation?: "horizontal" | "vertical";
  emptyText?: string;
  formatValue?: (v: number) => string;
  style?: StyleProp<ViewStyle>;
}) {
  const t = useTheme();
  const maxVal = items.reduce((m, it) => (it.value > m ? it.value : m), 0);
  const fmt = formatValue ?? ((v: number) => String(v));

  return (
    <SectionCard title={title} subtitle={subtitle} action={action} style={style}>
      <Surface level={1} padded style={{ gap: 10 }}>
        {items.length === 0 ? (
          <Text
            style={[
              t.typography.small,
              { color: t.colors.mutedFg, textAlign: "center", paddingVertical: 12 },
            ]}
          >
            {emptyText}
          </Text>
        ) : orientation === "vertical" ? (
          <View style={{ flexDirection: "row", alignItems: "flex-end", gap: 8, paddingTop: 6 }}>
            {items.map((item, idx) => {
              const ratio = maxVal > 0 ? Math.max(0.06, item.value / maxVal) : 0;
              const barColor = toneColor(t, item.tone ?? "brand");
              return (
                <View
                  key={`${item.label}-${idx}`}
                  style={{ flex: 1, minWidth: 0, alignItems: "center", gap: 6 }}
                >
                  <Text
                    numberOfLines={1}
                    style={[
                      t.typography.caption,
                      t.tabularNums,
                      { color: t.colors.foreground, fontWeight: "600" },
                    ]}
                  >
                    {fmt(item.value)}
                  </Text>
                  <View
                    style={{
                      width: "100%",
                      maxWidth: 28,
                      height: 88,
                      borderRadius: 6,
                      backgroundColor: t.colors.card,
                      borderWidth: 1,
                      borderColor: t.colors.hairline,
                      justifyContent: "flex-end",
                      overflow: "hidden",
                    }}
                  >
                    <View
                      style={{
                        width: "100%",
                        height: `${Math.round(ratio * 100)}%`,
                        borderRadius: 5,
                        backgroundColor: barColor,
                      }}
                    />
                  </View>
                  <Text
                    numberOfLines={1}
                    style={[t.typography.caption, { color: t.colors.mutedFg, textAlign: "center" }]}
                  >
                    {item.label}
                  </Text>
                </View>
              );
            })}
          </View>
        ) : (
          <View style={{ gap: 10 }}>
            {items.map((item, idx) => {
              const pct = maxVal > 0 ? Math.max(0, Math.min(100, (item.value / maxVal) * 100)) : 0;
              const barColor = toneColor(t, item.tone ?? "brand");
              return (
                <View key={`${item.label}-${idx}`} style={{ gap: 4 }}>
                  <View
                    style={{
                      flexDirection: "row",
                      alignItems: "center",
                      justifyContent: "space-between",
                      gap: 8,
                    }}
                  >
                    <Text
                      numberOfLines={1}
                      style={[
                        t.typography.small,
                        { flex: 1, minWidth: 0, color: t.colors.foreground, fontWeight: "500" },
                      ]}
                    >
                      {item.label}
                    </Text>
                    <Text
                      numberOfLines={1}
                      style={[
                        t.typography.small,
                        t.tabularNums,
                        { color: t.colors.foreground, fontWeight: "600" },
                      ]}
                    >
                      {item.hint ? `${fmt(item.value)} · ${item.hint}` : fmt(item.value)}
                    </Text>
                  </View>
                  <View
                    style={{
                      height: 8,
                      borderRadius: 4,
                      backgroundColor: t.colors.card,
                      borderWidth: 1,
                      borderColor: t.colors.hairline,
                      overflow: "hidden",
                    }}
                  >
                    <View
                      style={{
                        height: "100%",
                        width: `${pct}%`,
                        borderRadius: 4,
                        backgroundColor: barColor,
                      }}
                    />
                  </View>
                </View>
              );
            })}
          </View>
        )}
      </Surface>
    </SectionCard>
  );
}

export function SectionCard({
  title,
  subtitle,
  action,
  children,
  style,
}: {
  title: string;
  subtitle?: string;
  action?: ReactNode;
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
}) {
  const t = useTheme();
  return (
    <View
      style={[
        {
          ...t.card,
          padding: t.spacing.md,
          gap: t.spacing.sm,
        },
        style,
      ]}
    >
      <View
        style={{
          flexDirection: "row",
          alignItems: "center",
          justifyContent: "space-between",
          gap: t.spacing.sm,
        }}
      >
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={[t.typography.h3, { color: t.colors.foreground }]} numberOfLines={1}>
            {title}
          </Text>
          {subtitle ? (
            <Text
              style={[t.typography.small, { color: t.colors.mutedFg, marginTop: 1 }]}
              numberOfLines={2}
            >
              {subtitle}
            </Text>
          ) : null}
        </View>
        {action}
      </View>
      {children}
    </View>
  );
}

export function ListRow({
  title,
  subtitle,
  left,
  right,
  onPress,
  last,
}: {
  title: string;
  subtitle?: string;
  left?: ReactNode;
  right?: ReactNode;
  onPress?: () => void;
  last?: boolean;
}) {
  const t = useTheme();
  const inner = (
    <>
      {left}
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text style={[t.typography.title, { color: t.colors.foreground }]} numberOfLines={1}>
          {title}
        </Text>
        {subtitle ? (
          <Text style={[t.typography.small, { color: t.colors.mutedFg }]} numberOfLines={2}>
            {subtitle}
          </Text>
        ) : null}
      </View>
      {right}
    </>
  );

  const rowStyle: ViewStyle = {
    paddingVertical: 11,
    flexDirection: "row",
    alignItems: "center",
    gap: t.spacing.sm,
  };

  if (onPress) {
    return (
      <Pressable
        accessibilityRole="button"
        onPress={onPress}
        style={({ pressed }) => [
          rowStyle,
          pressed ? { backgroundColor: t.colors.muted, borderRadius: t.radius.sm } : undefined,
        ]}
      >
        {inner}
      </Pressable>
    );
  }

  return <View style={rowStyle}>{inner}</View>;
}

/** Status pill matching web `.status-badge` (delegates to `<Badge>`). */
export function StatusPill({
  label,
  tone = "default",
  appearance = "soft",
  dot = false,
}: {
  label: string;
  tone?: "default" | "success" | "warning" | "destructive" | "muted" | "info";
  appearance?: "soft" | "solid";
  dot?: boolean;
}) {
  const mappedTone: Tone = tone === "default" ? "primary" : tone === "muted" ? "neutral" : tone;
  return <Badge label={label} tone={mappedTone} appearance={appearance} dot={dot} />;
}
