/**
 * Navigation labels stay English in `nav-config.ts` (they double as stable
 * ids for categories and search). They are translated at render time through
 * `nav:labels.<slug>`, falling back to the English label itself.
 *
 * The slug rule must match scripts/i18n-check.mjs (`--sync-nav`).
 */
import { useCallback } from "react";
import { useTranslation } from "react-i18next";

export function navLabelKey(label: string): string {
  return label
    .toLowerCase()
    .replace(/&/g, " and ")
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "");
}

export function useNavLabel(): (label: string) => string {
  const { t } = useTranslation("nav");
  return useCallback(
    (label: string) =>
      // Dynamic key: the slug set is generated from nav-config, not literal.
      t(`labels.${navLabelKey(label)}` as never, { defaultValue: label }) as string,
    [t],
  );
}
