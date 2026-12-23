import Constants from "expo-constants";

const extra = (Constants.expoConfig?.extra ?? {}) as Record<string, string>;

/** Placeholder values shipped in app.json until the owner fills in their own backend. */
const PLACEHOLDER = /YOUR-PROJECT-REF|YOUR_SUPABASE_|^https:\/\/your-domain\.com$/;

export const env = {
  SUPABASE_URL: extra.SUPABASE_URL,
  SUPABASE_ANON_KEY: extra.SUPABASE_ANON_KEY,
  API_BASE_URL: (extra.API_BASE_URL ?? "").replace(/\/+$/, ""),
};

/** True once app.json → expo.extra points at a real backend. */
export const isConfigured = [env.SUPABASE_URL, env.SUPABASE_ANON_KEY, env.API_BASE_URL].every(
  (v) => !!v && !PLACEHOLDER.test(v),
);

export const NOT_CONFIGURED_MESSAGE =
  "This app is not connected to a server yet. Set SUPABASE_URL, SUPABASE_ANON_KEY and API_BASE_URL in app.json → expo.extra, then restart.";

if (!isConfigured) {
  console.warn(`[env] ${NOT_CONFIGURED_MESSAGE}`);
}
