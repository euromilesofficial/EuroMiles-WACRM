import { Stack } from 'expo-router';
import { useTheme } from '@/theme/ThemeProvider';

export default function ConversationLayout() {
  const t = useTheme();
  return (
    <Stack
      screenOptions={{
        headerShown: false,
        contentStyle: { backgroundColor: t.surfaces.content.background },
      }}
    />
  );
}
