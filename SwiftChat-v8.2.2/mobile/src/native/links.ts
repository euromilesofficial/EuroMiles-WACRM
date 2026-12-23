import * as Linking from "expo-linking";
import { env } from "@/lib/env";

/**
 * Deep link handler. Custom scheme (app.json → expo.scheme) and universal links
 * (`API_BASE_URL/*`) are both routed
 * through the same handler and mapped onto expo-router paths.
 */
export function parseDeepLink(url: string): string | null {
  try {
    const parsed = Linking.parse(url);
    const path = parsed.path ? `/${parsed.path}` : "/";
    const qs = parsed.queryParams
      ? "?" +
        Object.entries(parsed.queryParams)
          .filter(([, v]) => v != null)
          .map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(String(v))}`)
          .join("&")
      : "";
    return path + (qs === "?" ? "" : qs);
  } catch {
    return null;
  }
}

/**
 * Expo Router already opens incoming links (<scheme>://…, universal links and, in
 * Expo Go, exp://…/--/…) on the matching route. Pushing the URL again here
 * double-navigated: every cold start pushed "/" and custom-scheme links lost
 * their first path segment (Linking.parse puts it in hostname), which landed on
 * "Unmatched Route". Kept as a hook so the root layout API stays the same.
 */
export function useDeepLinks() {}

export function createShareableLink(path: string): string {
  const clean = path.startsWith("/") ? path : `/${path}`;
  return `${env.API_BASE_URL}${clean}`;
}
