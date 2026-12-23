import { SafeAreaView, type Edge } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { useContext } from 'react';
import { View, type ViewProps } from 'react-native';
import { HeaderHeightContext } from 'expo-router/react-navigation';
import { useTheme } from '@/theme/ThemeProvider';

export function Screen({
  children,
  style,
  surface = 'default',
  edges,
  safeBottom = false,
  ...rest
}: ViewProps & {
  surface?: 'default' | 'chrome';
  edges?: Edge[];
  safeBottom?: boolean;
}) {
  const t = useTheme();
  // Under a stack header the header already covers the status bar; a second top inset left a blank band.
  const headerHeight = useContext(HeaderHeightContext) ?? 0;
  const bg = surface === 'chrome' ? t.colors.surfaceChrome : t.surfaces.content.background;
  const baseEdges: Edge[] = edges ?? (headerHeight > 0 ? ['left', 'right'] : ['top', 'left', 'right']);
  const resolvedEdges: Edge[] =
    safeBottom && !baseEdges.includes('bottom') ? [...baseEdges, 'bottom'] : baseEdges;

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: bg }} edges={resolvedEdges}>
      <StatusBar style={t.isDark ? 'light' : 'dark'} />
      <View style={[{ flex: 1, padding: t.spacing.lg }, style]} {...rest}>
        {children}
      </View>
    </SafeAreaView>
  );
}
