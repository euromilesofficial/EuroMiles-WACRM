import { useCallback, useEffect, useMemo, useRef } from "react";
import { useLoaderData, useRouter } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import { usePlatformRuntime } from "@/hooks/use-platform-runtime";
import { useMyProfile, useUpdateProfile } from "@/hooks/use-profile";
import { useCurrentWorkspace } from "@/hooks/use-workspace";
import {
  availableUiLocales,
  encodeWorkspaceUiLanguage,
  localeNativeName,
  matchUiLocale,
  memberMayPickLanguage,
  readUiLangCookieFromDocument,
  readWorkspaceLangCookieFromDocument,
  workspaceUiLanguageFromPreferences,
  writeUiLangCookie,
  writeWorkspaceLangCookie,
} from "./ui";

/**
 * The interface-language switch, shared by every picker (user menu, sign-in
 * page). Options are the languages allowed by Platform Settings and the
 * active workspace; the picker hides itself when only one is allowed or when
 * members may not choose. The choice lives in the `swiftchat_lang` cookie so the
 * server renders the right language on the first paint; re-running the root
 * loader swaps the strings without a reload.
 */
export function useUiLanguage() {
  const router = useRouter();
  const { i18n } = useTranslation();
  const { config } = usePlatformRuntime();
  const { ui } = useLoaderData({ from: "__root__" });
  const workspace = ui.workspace;

  const allowed = useMemo(
    () => availableUiLocales(config.localization, workspace),
    [config.localization, workspace],
  );
  const enabled = memberMayPickLanguage(config.localization, workspace) && allowed.length > 1;

  const apply = useCallback(
    async (locale: string) => {
      writeUiLangCookie(locale);
      await router.invalidate();
    },
    [router],
  );

  return {
    enabled,
    current: i18n.language,
    options: allowed.map((code) => ({ code, label: localeNativeName(code) })),
    apply,
  };
}

/**
 * useUiLanguage for signed-in members: the choice is also saved on the
 * profile (as the ISO 639-1 code the profile picker uses), and a browser with
 * no cookie yet adopts the profile's language, so it follows the member
 * across browsers and devices.
 */
export function useMemberUiLanguage() {
  const base = useUiLanguage();
  const { data: profile } = useMyProfile();
  const update = useUpdateProfile();
  const { enabled, current, apply, options } = base;

  const setLanguage = useCallback(
    async (locale: string) => {
      await apply(locale);
      update.mutate({ language: locale.split("-")[0] });
    },
    [apply, update],
  );

  const synced = useRef(false);
  const saved = matchUiLocale(profile?.language);
  const savedAllowed = !!saved && options.some((o) => o.code === saved);
  useEffect(() => {
    if (synced.current || !enabled || !saved || !savedAllowed) return;
    synced.current = true;
    if (!readUiLangCookieFromDocument() && current !== saved) void apply(saved);
  }, [enabled, saved, savedAllowed, current, apply]);

  return { ...base, setLanguage };
}

/**
 * Keeps the `swiftchat_ws_lang` cookie equal to the active workspace's language
 * policy (Workspace Settings → General → Language) and re-runs the root
 * loader when it changes. A workspace switch or a saved setting takes effect
 * at once, and the next server render already uses it.
 * Mount once inside the signed-in app shell.
 */
export function useWorkspaceLanguageSync() {
  const router = useRouter();
  const { data: ws } = useCurrentWorkspace();
  const encoded = ws
    ? encodeWorkspaceUiLanguage(workspaceUiLanguageFromPreferences(ws.preferences))
    : undefined;

  useEffect(() => {
    // `undefined` = workspace not loaded yet: keep whatever the cookie says.
    if (encoded === undefined) return;
    if ((readWorkspaceLangCookieFromDocument() ?? null) === encoded) return;
    writeWorkspaceLangCookie(encoded);
    void router.invalidate();
  }, [encoded, router]);
}
