import { Redirect } from 'expo-router';
import { ActivityIndicator, View } from 'react-native';
import { useAuth } from '@/auth/AuthProvider';
import { useTheme } from '@/theme/ThemeProvider';

export default function Index() {
  const { session, loading } = useAuth();
  const t = useTheme();
  if (loading) {
    return (
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: t.surfaces.content.background }}>
        <ActivityIndicator color={t.colors.primary} />
      </View>
    );
  }
  return <Redirect href={session ? '/(tabs)/inbox' : '/(auth)/sign-in'} />;
}
