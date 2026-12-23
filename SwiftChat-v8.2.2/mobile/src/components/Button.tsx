import type { ReactNode } from 'react';
import {
  Pressable,
  ActivityIndicator,
  View,
  type PressableProps,
  type StyleProp,
  type TextStyle,
  type ViewStyle,
} from 'react-native';
import { Glyph, type IconName } from '@/components/icon-map';
import * as Haptics from 'expo-haptics';
import { Text } from '@/components/AppText';
import { useTheme } from '@/theme/ThemeProvider';
import { shadowPresets } from '@/theme/tokens';

export type ButtonVariant =
  | 'default'
  | 'brand'
  | 'primary'
  | 'secondary'
  | 'light'
  | 'lightAlt'
  | 'white'
  | 'outline'
  | 'ghost'
  | 'destructive'
  | 'danger'
  | 'dark';

export type ButtonSize =
  | 'xs'
  | 'sm'
  | 'md'
  | 'default'
  | 'lg'
  | 'iconXS'
  | 'iconSM'
  | 'icon'
  | 'iconMD'
  | 'iconLG';

export type ButtonProps = Omit<PressableProps, 'style'> & {
  title?: string;
  children?: ReactNode;
  variant?: ButtonVariant;
  size?: ButtonSize;
  icon?: IconName;
  iconRight?: IconName;
  loading?: boolean;
  fullWidth?: boolean;
  pill?: boolean;
  style?: StyleProp<ViewStyle>;
  textStyle?: StyleProp<TextStyle>;
};

const ICON_SIZES = new Set<ButtonSize>(['iconXS', 'iconSM', 'icon', 'iconMD', 'iconLG']);

function hexShadow(hex: string, alpha: number): string {
  const m = /^#([0-9a-f]{6})$/i.exec(hex.trim());
  if (!m) return shadowPresets.sm;
  const n = parseInt(m[1], 16);
  const r = (n >> 16) & 255;
  const g = (n >> 8) & 255;
  const b = n & 255;
  return `0px 6px 16px -3px rgba(${r}, ${g}, ${b}, ${alpha})`;
}

export function Button({
  title,
  children,
  onPress,
  variant = 'primary',
  size = 'default',
  icon,
  iconRight,
  loading,
  disabled,
  fullWidth,
  pill,
  style,
  textStyle,
  ...rest
}: ButtonProps) {
  const t = useTheme();
  const btn = t.components.button;
  const isDisabled = Boolean(disabled || loading);
  const isIconOnly = ICON_SIZES.has(size);

  let bg: string = btn.primaryBg;
  let fg: string = btn.primaryText;
  let borderColor = 'transparent';
  let defaultBorderWidth = 0;
  let buttonShadow: string | undefined;

  switch (variant) {
    case 'default':
    case 'brand':
    case 'primary':
      bg = btn.primaryBg;
      fg = btn.primaryText;
      buttonShadow = hexShadow(btn.primaryBg, t.isDark ? 0.34 : 0.28);
      break;
    case 'secondary':
      bg = btn.secondaryBg;
      fg = btn.secondaryText;
      borderColor = btn.secondaryBorder;
      defaultBorderWidth = 1;
      break;
    case 'light':
    case 'outline':
      bg = btn.lightBg;
      fg = btn.lightText;
      borderColor = btn.lightBorder;
      defaultBorderWidth = 1;
      break;
    case 'lightAlt':
    case 'white':
      bg = t.isDark ? btn.lightBg : '#FFFFFF';
      fg = btn.lightText;
      borderColor = btn.lightBorder;
      defaultBorderWidth = 1;
      break;
    case 'ghost':
      bg = 'transparent';
      fg = btn.ghostText;
      defaultBorderWidth = 0;
      break;
    case 'destructive':
    case 'danger':
      bg = btn.dangerBg;
      fg = btn.dangerText;
      buttonShadow = '0px 6px 16px -3px rgba(239, 68, 68, 0.28)';
      break;
    case 'dark':
      bg = t.colors.solidDark;
      fg = t.colors.solidDarkFg;
      buttonShadow = t.isDark
        ? '0px 4px 14px -2px rgba(0, 0, 0, 0.45)'
        : '0px 4px 12px -2px rgba(15, 23, 42, 0.24)';
      break;
  }

  // Strict Border XOR Shadow: bordered and ghost variants never get a shadow; filled variants never get a border.
  const hasBorder = defaultBorderWidth > 0;
  const borderWidth = hasBorder ? (btn.borderWidth != null ? btn.borderWidth : defaultBorderWidth) : 0;
  const boxShadow = !hasBorder && !isDisabled ? buttonShadow : undefined;

  const metrics = isIconOnly
    ? (() => {
        const iconSpec = t.buttonSizes[size as 'iconXS' | 'iconSM' | 'icon' | 'iconMD' | 'iconLG'];
        return {
          height: iconSpec.size,
          width: iconSpec.size,
          paddingX: 0,
          fontSize: 15,
          radius: t.radius.full,
          iconSize: iconSpec.iconSize,
        };
      })()
    : (() => {
        const textSpec = t.buttonSizes[size as 'xs' | 'sm' | 'md' | 'default' | 'lg'];
        return {
          height: textSpec.height,
          width: undefined,
          paddingX: textSpec.paddingX,
          fontSize: textSpec.fontSize,
          radius: pill ? t.radius.full : size === 'default' ? btn.radius : textSpec.radius,
          iconSize: size === 'xs' ? t.iconSize.xs : t.iconSize.sm,
        };
      })();

  const fontWeight = (btn.fontWeight as TextStyle['fontWeight']) ?? '600';
  const isBorderedPress =
    variant === 'light' ||
    variant === 'lightAlt' ||
    variant === 'white' ||
    variant === 'outline' ||
    variant === 'secondary';

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={rest.accessibilityLabel ?? title}
      onPress={(e) => {
        Haptics.selectionAsync().catch(() => {});
        onPress?.(e);
      }}
      disabled={isDisabled}
      style={({ pressed }) => [
        {
          height: metrics.height,
          width: metrics.width ?? (fullWidth ? '100%' : undefined),
          borderRadius: metrics.radius,
          backgroundColor:
            pressed && variant === 'ghost'
              ? t.colors.muted
              : pressed && isBorderedPress
              ? t.colors.muted
              : bg,
          opacity: isDisabled ? t.disabledOpacity : pressed ? 0.88 : 1,
          alignItems: 'center',
          justifyContent: 'center',
          paddingHorizontal: metrics.paddingX,
          borderWidth,
          borderColor,
          ...(boxShadow ? { boxShadow } : undefined),
        },
        style,
      ]}
      {...rest}
    >
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6 }}>
        {loading ? (
          <ActivityIndicator size="small" color={fg} />
        ) : icon ? (
          <Glyph name={icon} size={metrics.iconSize} color={fg} />
        ) : null}
        {!isIconOnly && title != null ? (
          <Text
            style={[{ color: fg, fontSize: metrics.fontSize, fontWeight, letterSpacing: 0 }, textStyle]}
            numberOfLines={1}
          >
            {title}
          </Text>
        ) : null}
        {!isIconOnly && children}
        {!loading && iconRight && !isIconOnly ? (
          <Glyph name={iconRight} size={metrics.iconSize} color={fg} />
        ) : null}
      </View>
    </Pressable>
  );
}
