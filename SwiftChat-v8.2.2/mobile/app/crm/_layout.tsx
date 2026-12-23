import { Stack } from 'expo-router';
import { useTheme } from '@/theme/ThemeProvider';
import { useFontsReady } from '@/theme/fontsReady';

export default function CRMLayout() {
  const t = useTheme();
  const fontsReady = useFontsReady();
  return (
    <Stack
      screenOptions={{
        headerShown: true,
        headerStyle: { backgroundColor: t.surfaces.header.background },
        headerTintColor: t.surfaces.header.foreground,
        headerTitleStyle: fontsReady
          ? { fontSize: 17, fontFamily: 'Inter_600SemiBold', color: t.surfaces.header.foreground }
          : { fontSize: 17, fontWeight: '600', color: t.surfaces.header.foreground },
        headerShadowVisible: false,
        contentStyle: { backgroundColor: t.surfaces.content.background },
      }}
    >
      <Stack.Screen name="new" options={{ title: 'New record' }} />
      <Stack.Screen name="contact" options={{ headerShown: false }} />
    </Stack>
  );
}
