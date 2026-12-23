import Constants from 'expo-constants';

const extra = (Constants.expoConfig?.extra ?? {}) as Record<string, string>;

function resolveValue(envVal: string | undefined, extraVal: string | undefined): string {
  const fromEnv = envVal?.trim();
  if (fromEnv) return fromEnv;
  const fromExtra = extraVal?.trim();
  if (fromExtra && !fromExtra.startsWith('${')) return fromExtra;
  return '';
}

export const env = {
  SUPABASE_URL: resolveValue(process.env.EXPO_PUBLIC_SUPABASE_URL, extra.SUPABASE_URL),
  SUPABASE_ANON_KEY: resolveValue(process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY, extra.SUPABASE_ANON_KEY),
  API_BASE_URL: resolveValue(process.env.EXPO_PUBLIC_API_BASE_URL, extra.API_BASE_URL),
};

if (!env.SUPABASE_URL || !env.SUPABASE_ANON_KEY) {
  console.warn('[env] Missing Supabase configuration — set EXPO_PUBLIC_SUPABASE_URL and EXPO_PUBLIC_SUPABASE_ANON_KEY');
}
