/**
 * Shared Pro UI primitives so every screen shares identical heights, hairlines,
 * icon sizes, inputs, cards, and sheet/modal shells.
 */
import { useState, type ReactNode } from "react";
import {
  Modal,
  Pressable,
  ScrollView,
  View,
  type StyleProp,
  type TextInputProps,
  type TextStyle,
  type ViewStyle,
} from "react-native";
import * as Haptics from "expo-haptics";
import { Text, TextInput } from "@/components/AppText";
import { Glyph, type IconName } from "@/components/icon-map";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useTheme } from "@/theme/ThemeProvider";

export type { IconName };
type IconSize = "xs" | "sm" | "md" | "lg";

export function Icon({
  name,
  size = "md",
  color,
  style,
}: {
  name: IconName;
  size?: IconSize | number;
  color?: string;
  style?: StyleProp<TextStyle>;
}) {
  const t = useTheme();
  return (
    <Glyph
      name={name}
      size={typeof size === "number" ? size : t.iconSize[size]}
      color={color ?? t.colors.foreground}
      style={style}
    />
  );
}

/** Screen title row: h1 + optional subtitle on the left, an optional action on the right. */
export function PageHeader({
  title,
  subtitle,
  right,
  style,
}: {
  title: string;
  subtitle?: string;
  right?: ReactNode;
  style?: StyleProp<ViewStyle>;
}) {
  const t = useTheme();
  return (
    <View style={[{ flexDirection: "row", alignItems: "center", gap: t.spacing.md }, style]}>
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text style={[t.typography.h1, { color: t.colors.foreground }]} numberOfLines={1}>
          {title}
        </Text>
        {subtitle ? (
          <Text
            style={[t.typography.small, { color: t.colors.mutedFg, marginTop: 2 }]}
            numberOfLines={2}
          >
            {subtitle}
          </Text>
        ) : null}
      </View>
      {right}
    </View>
  );
}

/** Section heading row matching web `.pro-section-title` + `.pro-section-subtitle`. */
export function SectionHeader({
  title,
  subtitle,
  right,
  style,
}: {
  title: string;
  subtitle?: string;
  right?: ReactNode;
  style?: StyleProp<ViewStyle>;
}) {
  const t = useTheme();
  return (
    <View style={[{ flexDirection: "row", alignItems: "center", gap: t.spacing.md }, style]}>
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text style={[t.typography.h3, { color: t.colors.foreground }]} numberOfLines={1}>
          {title}
        </Text>
        {subtitle ? (
          <Text
            style={[t.typography.small, { color: t.colors.mutedFg, marginTop: 2 }]}
            numberOfLines={2}
          >
            {subtitle}
          </Text>
        ) : null}
      </View>
      {right}
    </View>
  );
}

/** Compact header/toolbar button matching web `Button size="sm"` (36pt). */
export function SmallButton({
  title,
  icon,
  onPress,
  variant = "primary",
  disabled,
}: {
  title: string;
  icon?: IconName;
  onPress: () => void;
  variant?: "primary" | "outline" | "secondary" | "ghost";
  disabled?: boolean;
}) {
  const t = useTheme();
  const btn = t.components.button;
  const bg =
    variant === "primary"
      ? btn.primaryBg
      : variant === "secondary"
        ? btn.secondaryBg
        : variant === "outline"
          ? btn.lightBg
          : "transparent";
  const fg =
    variant === "primary"
      ? btn.primaryText
      : variant === "secondary"
        ? btn.secondaryText
        : variant === "outline"
          ? btn.lightText
          : btn.ghostText;
  const borderWidth = variant === "outline" || variant === "secondary" ? 1 : 0;
  const borderColor = variant === "secondary" ? btn.secondaryBorder : btn.lightBorder;

  return (
    <Pressable
      accessibilityRole="button"
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => ({
        flexDirection: "row",
        alignItems: "center",
        gap: 6,
        height: t.buttonSizes.sm.height,
        paddingHorizontal: 12,
        borderRadius: btn.radius,
        backgroundColor: pressed && variant !== "primary" ? t.colors.muted : bg,
        borderWidth,
        borderColor,
        opacity: disabled ? t.disabledOpacity : pressed ? 0.88 : 1,
      })}
    >
      {icon ? <Icon name={icon} size="sm" color={fg} /> : null}
      <Text style={[t.typography.label, { color: fg }]}>{title}</Text>
    </Pressable>
  );
}

/** 40pt search field matching web `.pro-input` / `.atlas-search-pill` with focus ring. */
export function SearchField({
  value,
  onChangeText,
  onFocus,
  onBlur,
  ...rest
}: TextInputProps & { value: string; onChangeText: (v: string) => void }) {
  const t = useTheme();
  const [focused, setFocused] = useState(false);
  const inp = t.components.input;

  return (
    <View
      style={[
        {
          flexDirection: "row",
          alignItems: "center",
          gap: 10,
          height: 44,
          paddingHorizontal: 14,
          borderRadius: inp.radius,
          borderWidth: inp.borderWidth,
          borderColor: focused ? inp.focusBorderColor : inp.borderColor,
          backgroundColor: focused ? t.colors.inputBgHover : inp.background,
        },
        focused ? { boxShadow: `0px 0px 0px 3px ${inp.focusHaloColor}` } : undefined,
      ]}
    >
      <Icon name="search" size="sm" color={focused ? t.colors.foreground : t.colors.mutedFg} />
      <TextInput
        value={value}
        onChangeText={onChangeText}
        placeholderTextColor={inp.placeholderColor}
        returnKeyType="search"
        onFocus={(e) => {
          setFocused(true);
          onFocus?.(e);
        }}
        onBlur={(e) => {
          setFocused(false);
          onBlur?.(e);
        }}
        // Android adds ~8pt of vertical padding to TextInput by default.
        style={{
          flex: 1,
          minWidth: 0,
          height: 38,
          paddingVertical: 0,
          color: inp.text,
          fontSize: 15,
          letterSpacing: 0,
        }}
        {...rest}
      />
      {value ? (
        <Pressable accessibilityLabel="Clear search" hitSlop={10} onPress={() => onChangeText("")}>
          <Icon name="close-circle" size="sm" color={t.colors.mutedFg} />
        </Pressable>
      ) : null}
    </View>
  );
}

/** Filter chip matching web `.filter-chip` (30pt pill, idle hairline, brand when active). */
export function Chip({
  label,
  active,
  onPress,
  icon,
  appearance = "solid",
}: {
  label: string;
  active: boolean;
  onPress: () => void;
  icon?: IconName;
  appearance?: "solid" | "soft";
}) {
  const t = useTheme();
  const softActive = active && appearance === "soft";
  const solidActive = active && appearance !== "soft";
  const bg = solidActive
    ? t.colors.primary
    : softActive
      ? t.colors.primaryMuted
      : t.isDark
        ? "transparent"
        : t.colors.card;
  const borderColor = solidActive
    ? t.colors.primary
    : softActive
      ? t.colors.brandBorder
      : t.colors.border;
  const fg = solidActive ? t.colors.primaryFg : softActive ? t.colors.primary : t.colors.foreground;

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected: active }}
      onPress={onPress}
      style={({ pressed }) => ({
        flexDirection: "row",
        alignItems: "center",
        gap: 5,
        height: 34,
        paddingHorizontal: 13,
        borderRadius: t.radius.full,
        borderWidth: 1,
        borderColor,
        backgroundColor: pressed && !active ? t.colors.muted : bg,
        opacity: pressed && active ? 0.88 : 1,
      })}
    >
      {icon ? <Icon name={icon} size="xs" color={active ? fg : t.colors.mutedFg} /> : null}
      <Text
        numberOfLines={1}
        style={{ fontSize: 14, fontWeight: active ? "600" : "500", letterSpacing: 0, color: fg }}
      >
        {label.charAt(0).toUpperCase() + label.slice(1)}
      </Text>
    </Pressable>
  );
}

export type IconBadgeTone = "brand" | "rose" | "purple" | "blue" | "emerald" | "amber" | "neutral";

/** Soft-tinted squircle icon badge matching web `pro-patterns.tsx` `<IconBadge>`. */
export function IconBadge({
  icon,
  children,
  tone = "brand",
  size = 40,
  style,
}: {
  icon?: IconName;
  children?: ReactNode;
  tone?: IconBadgeTone;
  size?: 32 | 36 | 40;
  style?: StyleProp<ViewStyle>;
}) {
  const t = useTheme();
  const toneMap: Record<IconBadgeTone, { bg: string; fg: string }> = {
    brand: { bg: t.colors.primaryMuted, fg: t.colors.primary },
    rose: { bg: t.colors.destructiveMuted, fg: t.colors.destructiveFg },
    purple: { bg: t.colors.purpleMuted, fg: t.colors.purple },
    blue: { bg: t.colors.infoMuted, fg: t.colors.info },
    emerald: { bg: t.colors.successMuted, fg: t.colors.success },
    amber: { bg: t.colors.warningMuted, fg: t.colors.warningFg },
    neutral: { bg: t.colors.muted, fg: t.isDark ? "#D4D4D8" : "#52525B" },
  };
  const { bg, fg } = toneMap[tone];
  const radius = size === 32 ? t.radius.sm + 1 : t.radius.md + 1;
  const glyphSize = size === 32 ? 16 : size === 36 ? 17 : 18;

  return (
    <View
      style={[
        {
          width: size,
          height: size,
          borderRadius: radius,
          alignItems: "center",
          justifyContent: "center",
          backgroundColor: bg,
          flexShrink: 0,
        },
        style,
      ]}
    >
      {children ?? (icon ? <Icon name={icon} size={glyphSize} color={fg} /> : null)}
    </View>
  );
}

/** Pro UI layered container matching web `pro-patterns.tsx` `<Surface level={0|1|2|"float"}>`. */
export function Surface({
  level = 2,
  padded,
  style,
  children,
}: {
  level?: 0 | 1 | 2 | "float";
  padded?: boolean;
  style?: StyleProp<ViewStyle>;
  children: ReactNode;
}) {
  const t = useTheme();
  let surfaceStyle: ViewStyle;
  if (level === 0) {
    surfaceStyle = {
      backgroundColor: t.colors.surfaceLevel0,
      borderRadius: t.radius.xl,
      borderWidth: 1,
      borderColor: t.colors.hairline,
    };
  } else if (level === 1) {
    surfaceStyle = { ...t.surfaces.layer1 };
  } else if (level === "float") {
    surfaceStyle = {
      backgroundColor: t.colors.surfaceFloat,
      borderRadius: t.radius.lg,
      borderWidth: t.isDark ? 1 : 0,
      borderColor: t.isDark ? t.colors.rimBevel : "transparent",
      boxShadow: t.isDark
        ? "0px 16px 36px -6px rgba(0, 0, 0, 0.55)"
        : "0px 14px 32px -8px rgba(15, 23, 42, 0.14), 0px 4px 12px -3px rgba(15, 23, 42, 0.06)",
    };
  } else {
    surfaceStyle = { ...t.card };
  }

  return (
    <View
      style={[
        surfaceStyle,
        {
          overflow: "hidden",
          padding: padded ? t.spacing.md : 0,
        },
        style,
      ]}
    >
      {children}
    </View>
  );
}

/** Tappable row inside a card: icon tile, title/subtitle, optional badge/right node, chevron. */
export function NavRow({
  title,
  subtitle,
  icon,
  badge,
  right,
  onPress,
  first,
  tone = "default",
  chevron = true,
  disabled,
}: {
  title: string;
  subtitle?: string;
  icon?: IconName;
  badge?: number;
  right?: ReactNode;
  onPress: () => void;
  first?: boolean;
  tone?: "default" | "destructive";
  chevron?: boolean;
  disabled?: boolean;
}) {
  const t = useTheme();
  const titleFg = tone === "destructive" ? t.colors.destructive : t.colors.foreground;

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={title}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => ({
        flexDirection: "row",
        alignItems: "center",
        gap: 12,
        minHeight: 52,
        paddingHorizontal: t.spacing.md,
        paddingVertical: 10,
        backgroundColor: pressed ? t.colors.muted : "transparent",
        borderTopWidth: first ? 0 : 1,
        borderTopColor: t.colors.hairline,
        opacity: disabled ? t.disabledOpacity : 1,
      })}
    >
      {icon ? (
        <IconBadge icon={icon} tone={tone === "destructive" ? "rose" : "brand"} size={32} />
      ) : null}
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text style={[t.typography.title, { color: titleFg }]} numberOfLines={1}>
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
      {badge != null && badge > 0 ? (
        <View
          style={{
            minWidth: 20,
            height: 20,
            paddingHorizontal: 6,
            borderRadius: t.radius.full,
            alignItems: "center",
            justifyContent: "center",
            backgroundColor: t.colors.primary,
          }}
        >
          <Text
            style={[t.tabularNums, { color: t.colors.primaryFg, fontSize: 11, fontWeight: "700" }]}
          >
            {badge > 99 ? "99+" : badge}
          </Text>
        </View>
      ) : null}
      {right}
      {chevron ? <Icon name="chevron-forward" size="sm" color={t.colors.mutedFg} /> : null}
    </Pressable>
  );
}

/** Bordered `.layer-2` card (flat Border XOR Shadow). */
export function Card({
  children,
  padded,
  style,
}: {
  children: ReactNode;
  padded?: boolean;
  style?: StyleProp<ViewStyle>;
}) {
  const t = useTheme();
  return (
    <View
      style={[
        {
          ...t.card,
          overflow: "hidden",
          padding: padded ? t.spacing.md : 0,
        },
        style,
      ]}
    >
      {children}
    </View>
  );
}

/** Round icon button (composer actions, toolbars): 40pt target, matching Pro UI. */
export function IconButton({
  icon,
  onPress,
  onPressIn,
  onPressOut,
  label,
  tone = "default",
  size = "md",
  disabled,
}: {
  icon: IconName;
  onPress?: () => void;
  onPressIn?: () => void;
  onPressOut?: () => void;
  label: string;
  tone?: "default" | "primary" | "destructive" | "ghost";
  size?: "sm" | "md";
  disabled?: boolean;
}) {
  const t = useTheme();
  const dim = size === "sm" ? 38 : 44;
  const bg =
    tone === "primary"
      ? t.colors.primary
      : tone === "destructive"
        ? t.colors.destructive
        : tone === "ghost"
          ? "transparent"
          : t.isDark
            ? t.colors.surfaceLevel1
            : t.colors.card;
  const fg =
    tone === "default"
      ? t.colors.foreground
      : tone === "ghost"
        ? t.colors.mutedFg
        : t.colors.primaryFg;
  const borderWidth = tone === "default" ? 1 : 0;

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      disabled={disabled}
      onPress={onPress}
      onPressIn={onPressIn}
      onPressOut={onPressOut}
      style={({ pressed }) => ({
        width: dim,
        height: dim,
        borderRadius: dim / 2,
        alignItems: "center",
        justifyContent: "center",
        backgroundColor: disabled
          ? t.colors.muted
          : pressed && tone === "ghost"
            ? t.colors.muted
            : bg,
        borderWidth: disabled ? 0 : borderWidth ? t.components.input.borderWidth : 0,
        borderColor: t.components.input.borderColor,
        opacity: disabled ? t.disabledOpacity : pressed ? 0.82 : 1,
      })}
    >
      <Icon
        name={icon}
        size={size === "sm" ? "sm" : "md"}
        color={disabled ? t.colors.mutedFg : fg}
      />
    </Pressable>
  );
}

/**
 * Shared Pro UI Modal / Bottom-Sheet shell matching web `.atlas-modal-panel` & `.atlas-drawer`.
 * Uses `t.surfaces.modal` so workspace dialog/drawer overrides apply automatically.
 */
export function SheetModal({
  visible,
  onClose,
  title,
  subtitle,
  variant = "sheet",
  children,
  footer,
}: {
  visible: boolean;
  onClose: () => void;
  title?: string;
  subtitle?: string;
  variant?: "sheet" | "dialog";
  children: ReactNode;
  footer?: ReactNode;
}) {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const modal = t.surfaces.modal;
  const isSheet = variant === "sheet";

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <View
        style={{
          flex: 1,
          backgroundColor: modal.backdropColor,
          justifyContent: isSheet ? "flex-end" : "center",
          paddingHorizontal: isSheet ? 0 : t.spacing.lg,
        }}
      >
        <Pressable style={{ position: "absolute", inset: 0 }} onPress={onClose} />
        <View
          style={{
            backgroundColor: modal.background,
            borderColor: modal.border,
            borderWidth: modal.borderWidth,
            borderTopLeftRadius: modal.radius,
            borderTopRightRadius: modal.radius,
            borderBottomLeftRadius: isSheet ? 0 : modal.radius,
            borderBottomRightRadius: isSheet ? 0 : modal.radius,
            paddingHorizontal: t.spacing.lg,
            paddingTop: isSheet ? t.spacing.md : t.spacing.lg,
            paddingBottom: isSheet ? Math.max(insets.bottom, t.spacing.xl) : t.spacing.xl,
            gap: t.spacing.md,
            maxHeight: "90%",
          }}
        >
          {isSheet ? (
            <View
              style={{
                width: 36,
                height: 4,
                borderRadius: 2,
                backgroundColor: t.colors.borderStrong,
                alignSelf: "center",
                marginBottom: 4,
              }}
            />
          ) : null}
          {title || subtitle ? (
            <View style={{ flexDirection: "row", alignItems: "flex-start", gap: t.spacing.sm }}>
              <View style={{ flex: 1, minWidth: 0 }}>
                {title ? (
                  <Text style={[t.typography.h3, { color: modal.foreground }]}>{title}</Text>
                ) : null}
                {subtitle ? (
                  <Text style={[t.typography.small, { color: t.colors.mutedFg, marginTop: 2 }]}>
                    {subtitle}
                  </Text>
                ) : null}
              </View>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Close"
                onPress={onClose}
                style={({ pressed }) => ({
                  width: 36,
                  height: 36,
                  borderRadius: t.radius.md,
                  alignItems: "center",
                  justifyContent: "center",
                  backgroundColor: pressed
                    ? t.colors.muted
                    : t.isDark
                      ? t.colors.surfaceElevated
                      : t.colors.card,
                })}
              >
                <Icon name="close" size="sm" color={t.colors.mutedFg} />
              </Pressable>
            </View>
          ) : null}
          {children}
          {footer}
        </View>
      </View>
    </Modal>
  );
}

export type FilterOption<K extends string = string> = {
  key: K;
  label: string;
  subtitle?: string;
  icon?: IconName;
  badge?: string | number;
  section?: string;
};

/**
 * Compact Pro UI select/filter dropdown matching `.atlas-select-trigger` + `.atlas-select-option`:
 * replaces long horizontal scrollable chip strips with a single-line trigger + crisp SheetModal picker.
 */
export function FilterDropdown<K extends string = string>({
  label,
  title,
  value,
  options,
  onChange,
  icon,
  iconColor,
  rightBadge,
  trailingIcon = "chevron",
  height = 36,
  isDefault = true,
  placeholder = "Select",
  fullWidth = false,
  style,
}: {
  label?: string;
  title?: string;
  value: K;
  options: FilterOption<K>[];
  onChange: (k: K) => void;
  icon?: IconName;
  iconColor?: string;
  rightBadge?: number | string;
  trailingIcon?: "chevron" | "chevrons";
  height?: number;
  isDefault?: boolean;
  placeholder?: string;
  fullWidth?: boolean;
  style?: StyleProp<ViewStyle>;
}) {
  const t = useTheme();
  const [open, setOpen] = useState(false);
  const selected = options.find((o) => o.key === value);
  const activeFilter = !isDefault;
  const triggerBg = activeFilter
    ? t.colors.primaryMuted
    : t.isDark
      ? t.colors.surfaceLevel1
      : t.colors.card;
  const triggerBorder = activeFilter ? t.colors.brandBorder : t.components.input.borderColor;
  const textColor = activeFilter ? t.colors.primary : t.colors.foreground;
  const mutedControlColor = activeFilter ? t.colors.primary : t.colors.mutedFg;
  const resolvedIconColor = iconColor ?? mutedControlColor;
  const leadingIcon = selected?.icon ?? icon;
  const trailingName: IconName =
    trailingIcon === "chevrons" ? "chevron-expand-outline" : open ? "chevron-up" : "chevron-down";
  const badgeText =
    typeof rightBadge === "number"
      ? rightBadge > 0
        ? rightBadge > 99
          ? "99+"
          : String(rightBadge)
        : null
      : typeof rightBadge === "string" && rightBadge.trim()
        ? rightBadge.trim()
        : null;

  return (
    <>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={title ?? label ?? selected?.label ?? placeholder}
        onPress={() => {
          Haptics.selectionAsync().catch(() => {});
          setOpen(true);
        }}
        style={({ pressed }) => [
          {
            flexDirection: "row",
            alignItems: "center",
            gap: 6,
            height,
            paddingHorizontal: height >= 40 ? 12 : 10,
            borderRadius: t.components.input.radius,
            borderWidth: t.components.input.borderWidth,
            borderColor: triggerBorder,
            backgroundColor: pressed ? t.colors.muted : triggerBg,
            ...(fullWidth ? { flex: 1, minWidth: 0 } : null),
          },
          style,
        ]}
      >
        {leadingIcon ? <Icon name={leadingIcon} size={15} color={resolvedIconColor} /> : null}
        <Text
          numberOfLines={1}
          style={{
            fontSize: 14,
            fontWeight: "600",
            letterSpacing: 0,
            color: textColor,
            flex: fullWidth ? 1 : undefined,
            minWidth: 0,
          }}
        >
          {label ? (
            <Text style={{ fontWeight: "500", color: mutedControlColor }}>{`${label}: `}</Text>
          ) : null}
          {selected?.label ?? placeholder}
        </Text>
        {badgeText != null ? (
          <View
            style={{
              minWidth: 20,
              height: 20,
              paddingHorizontal: 6,
              borderRadius: t.radius.full,
              backgroundColor: t.colors.primary,
              alignItems: "center",
              justifyContent: "center",
              flexShrink: 0,
            }}
          >
            <Text
              style={[
                t.tabularNums,
                {
                  fontSize: 11,
                  lineHeight: 13,
                  fontWeight: "700",
                  letterSpacing: 0,
                  color: t.colors.primaryFg,
                },
              ]}
            >
              {badgeText}
            </Text>
          </View>
        ) : null}
        <Icon name={trailingName} size={14} color={mutedControlColor} />
      </Pressable>

      <SheetModal visible={open} onClose={() => setOpen(false)} title={title ?? label ?? "Filter"}>
        <ScrollView
          style={{ maxHeight: 380 }}
          contentContainerStyle={{ gap: 6, paddingBottom: 4 }}
          showsVerticalScrollIndicator={false}
        >
          {options.map((opt, idx) => {
            const on = opt.key === value;
            const prevSection = idx > 0 ? options[idx - 1]?.section : undefined;
            const showSectionHeader = Boolean(opt.section && opt.section !== prevSection);
            const showDivider = showSectionHeader && idx > 0;
            const optBadgeText =
              typeof opt.badge === "number"
                ? opt.badge > 99
                  ? "99+"
                  : String(opt.badge)
                : typeof opt.badge === "string" && opt.badge.trim()
                  ? opt.badge.trim()
                  : null;

            return (
              <View key={opt.key} style={{ gap: 6 }}>
                {showDivider ? (
                  <View
                    style={{
                      height: 1,
                      backgroundColor: t.colors.hairline,
                      marginVertical: 4,
                    }}
                  />
                ) : null}
                {showSectionHeader ? (
                  <Text
                    style={{
                      fontSize: 11,
                      fontWeight: "600",
                      letterSpacing: 0,
                      textTransform: "uppercase",
                      color: t.colors.mutedFg,
                      paddingHorizontal: 4,
                      paddingTop: idx === 0 ? 0 : 2,
                      paddingBottom: 2,
                    }}
                  >
                    {opt.section}
                  </Text>
                ) : null}
                <Pressable
                  accessibilityRole="menuitem"
                  accessibilityState={{ selected: on }}
                  onPress={() => {
                    Haptics.selectionAsync().catch(() => {});
                    onChange(opt.key);
                    setOpen(false);
                  }}
                  style={({ pressed }) => ({
                    flexDirection: "row",
                    alignItems: "center",
                    gap: 10,
                    minHeight: 46,
                    paddingHorizontal: 12,
                    paddingVertical: 8,
                    borderRadius: t.radius.md,
                    borderWidth: 1,
                    borderColor: on ? t.colors.brandBorder : t.colors.hairline,
                    backgroundColor: pressed
                      ? t.colors.muted
                      : on
                        ? t.colors.primaryMuted
                        : t.isDark
                          ? t.colors.surfaceLevel1
                          : t.colors.card,
                  })}
                >
                  {opt.icon ? (
                    <IconBadge icon={opt.icon} tone={on ? "brand" : "neutral"} size={32} />
                  ) : null}
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Text
                      numberOfLines={1}
                      style={[
                        t.typography.title,
                        {
                          fontSize: 14,
                          fontWeight: on ? "600" : "500",
                          color: on ? t.colors.primary : t.colors.foreground,
                        },
                      ]}
                    >
                      {opt.label}
                    </Text>
                    {opt.subtitle ? (
                      <Text
                        numberOfLines={1}
                        style={[t.typography.small, { color: t.colors.mutedFg }]}
                      >
                        {opt.subtitle}
                      </Text>
                    ) : null}
                  </View>
                  {optBadgeText != null ? (
                    <View
                      style={{
                        paddingHorizontal: 8,
                        height: 22,
                        borderRadius: t.radius.full,
                        backgroundColor: on ? t.colors.card : t.colors.muted,
                        alignItems: "center",
                        justifyContent: "center",
                      }}
                    >
                      <Text
                        style={[
                          t.tabularNums,
                          { fontSize: 11, fontWeight: "600", color: t.colors.mutedFg },
                        ]}
                      >
                        {optBadgeText}
                      </Text>
                    </View>
                  ) : null}
                  {on ? <Icon name="checkmark-circle" size={18} color={t.colors.primary} /> : null}
                </Pressable>
              </View>
            );
          })}
        </ScrollView>
      </SheetModal>
    </>
  );
}

export * from "./ui-lists";
