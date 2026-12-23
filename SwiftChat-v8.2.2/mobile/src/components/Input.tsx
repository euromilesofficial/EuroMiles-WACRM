import { useState, type ReactNode } from 'react';
import {
  View,
  type StyleProp,
  type TextInputProps,
  type TextStyle,
  type ViewStyle,
} from 'react-native';
import { Glyph, type IconName } from '@/components/icon-map';
import { TextInput, Text } from '@/components/AppText';
import { useTheme } from '@/theme/ThemeProvider';

export type InputProps = TextInputProps & {
  label?: string;
  error?: string;
  hint?: string;
  leftIcon?: IconName;
  right?: ReactNode;
  size?: 'sm' | 'md' | 'lg';
  containerStyle?: StyleProp<ViewStyle>;
  inputStyle?: StyleProp<TextStyle>;
};

export function Input({
  label,
  error,
  hint,
  leftIcon,
  right,
  size = 'md',
  multiline,
  editable = true,
  containerStyle,
  inputStyle,
  style,
  onFocus,
  onBlur,
  ...rest
}: InputProps) {
  const t = useTheme();
  const [focused, setFocused] = useState(false);
  const inp = t.components.input;

  const height = size === 'sm' ? 36 : size === 'lg' ? 50 : t.controlHeight;
  const borderColor = error
    ? t.colors.destructive
    : focused
    ? inp.focusBorderColor
    : inp.borderColor;

  const focusShadow =
    focused && !error
      ? { boxShadow: `0px 0px 0px 3px ${inp.focusHaloColor}` }
      : error && focused
      ? { boxShadow: '0px 0px 0px 3px rgba(239, 68, 68, 0.16)' }
      : {};

  return (
    <View style={[{ gap: 6 }, containerStyle]}>
      {label ? (
        <Text style={{ color: t.colors.mutedFg, fontSize: 14, fontWeight: '500', letterSpacing: 0 }}>
          {label}
        </Text>
      ) : null}
      <View
        style={[
          {
            flexDirection: 'row',
            alignItems: multiline ? 'flex-start' : 'center',
            gap: 8,
            minHeight: multiline ? 96 : height,
            height: multiline ? undefined : height,
            borderWidth: inp.borderWidth,
            borderColor,
            borderRadius: inp.radius,
            paddingHorizontal: t.spacing.md,
            paddingTop: multiline ? 10 : 0,
            paddingBottom: multiline ? 10 : 0,
            backgroundColor: focused ? t.colors.inputBgHover : inp.background,
            opacity: editable ? 1 : t.disabledOpacity,
          },
          focusShadow,
        ]}
      >
        {leftIcon ? (
          <Glyph
            name={leftIcon}
            size={t.iconSize.sm}
            color={focused ? t.colors.foreground : t.colors.mutedFg}
            style={multiline ? { marginTop: 2 } : undefined}
          />
        ) : null}
        <TextInput
          editable={editable}
          multiline={multiline}
          placeholderTextColor={inp.placeholderColor}
          onFocus={(e) => {
            setFocused(true);
            onFocus?.(e);
          }}
          onBlur={(e) => {
            setFocused(false);
            onBlur?.(e);
          }}
          textAlignVertical={multiline ? 'top' : 'center'}
          style={[
            {
              flex: 1,
              minWidth: 0,
              height: multiline ? undefined : height - 2,
              minHeight: multiline ? 74 : undefined,
              paddingVertical: 0,
              color: inp.text,
              fontSize: 16,
              letterSpacing: 0,
            },
            style,
            inputStyle,
          ]}
          {...rest}
        />
        {right}
      </View>
      {error ? (
        <Text style={{ color: t.colors.destructive, fontSize: 13, letterSpacing: 0 }}>{error}</Text>
      ) : hint ? (
        <Text style={{ color: t.colors.mutedFg, fontSize: 13, letterSpacing: 0 }}>{hint}</Text>
      ) : null}
    </View>
  );
}
