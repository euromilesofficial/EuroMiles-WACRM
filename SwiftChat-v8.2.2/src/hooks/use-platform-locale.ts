import { useMemo } from "react";
import { usePlatformRuntime } from "@/hooks/use-platform-runtime";
import { CURRENCY_CODES, WORLD_TIMEZONES } from "@/lib/i18n/locale-data";

/**
 * Currencies and timezones the super admin enabled in Platform Settings →
 * Localization. Every picker in the app uses these so the platform choice is
 * respected everywhere. A value already saved on a record is kept in the list
 * so editing never silently changes it.
 */
export function usePlatformCurrencies(saved?: string | null): string[] {
  const { config } = usePlatformRuntime();
  const enabled = config.localization.enabledCurrencies;
  return useMemo(() => {
    const set = new Set((enabled ?? []).map((c) => c.trim().toUpperCase()).filter(Boolean));
    const list = set.size ? CURRENCY_CODES.filter((c) => set.has(c)) : CURRENCY_CODES;
    const s = saved?.toUpperCase();
    return s && !list.includes(s) ? [s, ...list] : list;
  }, [enabled, saved]);
}

export function usePlatformTimezones(saved?: string | null): string[] {
  const { config } = usePlatformRuntime();
  const enabled = config.localization.enabledTimezones;
  return useMemo(() => {
    const set = new Set((enabled ?? []).filter(Boolean));
    const list = set.size ? WORLD_TIMEZONES.filter((z) => set.has(z)) : [...WORLD_TIMEZONES];
    if (set.has("UTC") && !list.includes("UTC")) list.unshift("UTC");
    return saved && !list.includes(saved) ? [saved, ...list] : list;
  }, [enabled, saved]);
}
