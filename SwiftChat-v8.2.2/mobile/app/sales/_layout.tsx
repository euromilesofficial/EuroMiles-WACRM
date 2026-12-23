import { Stack } from 'expo-router';
import { useTheme } from '@/theme/ThemeProvider';
import { useFontsReady } from '@/theme/fontsReady';

export default function SalesLayout() {
  const t = useTheme();
  const fontsReady = useFontsReady();
  return (
    <Stack
      screenOptions={{
        headerStyle: { backgroundColor: t.surfaces.header.background },
        headerTintColor: t.surfaces.header.foreground,
        headerTitleStyle: fontsReady
          ? { fontSize: 17, fontFamily: 'Inter_600SemiBold', color: t.surfaces.header.foreground }
          : { fontSize: 17, fontWeight: '600', color: t.surfaces.header.foreground },
        headerShadowVisible: false,
        contentStyle: { backgroundColor: t.surfaces.content.background },
      }}
    >
      <Stack.Screen name="kanban" options={{ title: 'Pipeline' }} />
      <Stack.Screen name="deal/[id]" options={{ title: 'Deal' }} />
      <Stack.Screen name="quotes" options={{ title: 'Quotes' }} />
      <Stack.Screen name="invoices" options={{ title: 'Invoices' }} />
      <Stack.Screen name="appointments" options={{ title: 'Appointments' }} />
      <Stack.Screen name="calendar" options={{ title: 'Calendar' }} />
      <Stack.Screen name="notifications" options={{ title: 'Notifications' }} />
    </Stack>
  );
}
