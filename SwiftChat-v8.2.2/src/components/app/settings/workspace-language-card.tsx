import { useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { Languages } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { usePlatformRuntime } from "@/hooks/use-platform-runtime";
import { useUpdateWorkspace, type WorkspaceRow } from "@/hooks/use-workspace";
import {
  availableUiLocales,
  localeNativeName,
  matchUiLocale,
  resolveUiLanguage,
  customerUiLanguageFromPreferences,
  workspaceUiLanguageFromPreferences,
} from "@/lib/i18n/ui";

const PLATFORM_DEFAULT = "__platform__";
const VISITOR_BROWSER = "__browser__";

/**
 * Workspace Settings → General → Language. Owners and admins choose the
 * language their team sees by default, which interface languages members may
 * pick, and whether members may pick at all. Limited to what Platform
 * Settings → Localization offers. Stored in `workspaces.preferences.localization`.
 */
export function WorkspaceLanguageCard({
  workspace,
  canEdit: canEditWorkspace,
}: {
  workspace: WorkspaceRow;
  canEdit: boolean;
}) {
  const { t } = useTranslation(["settings", "common"]);
  const { config } = usePlatformRuntime();
  // Super Admin can lock language settings for every workspace.
  const lockedByPlatform = config.localization.allowWorkspaceLanguage === false;
  const canEdit = canEditWorkspace && !lockedByPlatform;
  const update = useUpdateWorkspace(workspace.id);

  // Languages the platform offers: the ceiling for this workspace.
  const platformLocales = useMemo(
    () => availableUiLocales(config.localization, null),
    [config.localization],
  );
  const memberChoiceAllowedByPlatform = config.localization.allowUserLanguage !== false;

  const saved = useMemo(
    () => workspaceUiLanguageFromPreferences(workspace.preferences),
    [workspace.preferences],
  );
  const [defaultLang, setDefaultLang] = useState<string>(PLATFORM_DEFAULT);
  const [languages, setLanguages] = useState<string[]>(platformLocales);
  const [allowMemberChoice, setAllowMemberChoice] = useState(true);
  const [customerLang, setCustomerLang] = useState<string>(VISITOR_BROWSER);

  useEffect(() => {
    setDefaultLang(matchUiLocale(saved?.defaultLanguage) ?? PLATFORM_DEFAULT);
    const savedList = availableUiLocales(config.localization, saved);
    setLanguages(saved?.languages?.length ? savedList : platformLocales);
    setAllowMemberChoice(saved?.allowMemberChoice !== false);
    const savedCustomer = matchUiLocale(
      customerUiLanguageFromPreferences(workspace.preferences).language,
    );
    setCustomerLang(
      savedCustomer && platformLocales.includes(savedCustomer) ? savedCustomer : VISITOR_BROWSER,
    );
  }, [saved, platformLocales, config.localization, workspace.preferences]);

  const platformDefault = resolveUiLanguage({ platform: config.localization });
  const effectiveDefault = defaultLang === PLATFORM_DEFAULT ? platformDefault : defaultLang;

  function toggleLanguage(code: string, on: boolean) {
    setLanguages((prev) => {
      const next = on ? [...prev, code] : prev.filter((c) => c !== code);
      // Keep platform order, and never allow an empty list.
      const ordered = platformLocales.filter((l) => next.includes(l));
      return ordered.length ? ordered : prev;
    });
    // The default must stay one of the allowed languages.
    if (!on && code === defaultLang) setDefaultLang(PLATFORM_DEFAULT);
  }

  async function onSave() {
    const allSelected = languages.length === platformLocales.length;
    const localization = {
      defaultLanguage: defaultLang === PLATFORM_DEFAULT ? null : defaultLang,
      // An unrestricted list is stored as "all", so languages the platform adds later appear too.
      languages: allSelected ? [] : languages,
      allowMemberChoice,
      // Customer-facing pages (booking, quotes, surveys…). null = visitor's browser language.
      customerLanguage: customerLang === VISITOR_BROWSER ? null : customerLang,
    };
    try {
      await update.mutateAsync({
        preferences: { ...(workspace.preferences ?? {}), localization },
      });
      toast.success(t("settings:routes.general.language.saved"));
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : t("settings:routes.general.toasts.saveFailed"),
      );
    }
  }

  const defaultChoices = platformLocales.filter((l) => languages.includes(l));
  const shownDefault = languages.includes(effectiveDefault) ? effectiveDefault : languages[0];
  const onlyOne = platformLocales.length < 2;
  const membersPick = allowMemberChoice && memberChoiceAllowedByPlatform && languages.length > 1;

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Languages className="h-4 w-4" />
          {t("settings:routes.general.language.title")}
        </CardTitle>
        <CardDescription>{t("settings:routes.general.language.description")}</CardDescription>
      </CardHeader>
      <CardContent className="space-y-5">
        {lockedByPlatform && (
          <p className="rounded-control border bg-muted/30 p-3 text-base text-muted-foreground">
            {t("settings:routes.general.language.lockedByPlatform")}
          </p>
        )}
        {onlyOne && (
          <p className="rounded-control border bg-muted/30 p-3 text-base text-muted-foreground">
            {t("settings:routes.general.language.onlyOne")}
          </p>
        )}

        <div className="grid gap-2 max-w-sm">
          <Label>{t("settings:routes.general.language.defaultLabel")}</Label>
          <Select value={defaultLang} onValueChange={setDefaultLang} disabled={!canEdit}>
            <SelectTrigger className="normal-case">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={PLATFORM_DEFAULT} className="normal-case">
                {t("settings:routes.general.language.platformDefault", {
                  language: localeNativeName(platformDefault),
                })}
              </SelectItem>
              {defaultChoices.map((code) => (
                <SelectItem key={code} value={code} lang={code}>
                  {localeNativeName(code)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <p className="text-xs text-muted-foreground">
            {t("settings:routes.general.language.defaultHelp")}
          </p>
        </div>

        {!onlyOne && (
          <div className="grid gap-2">
            <Label>{t("settings:routes.general.language.allowedLabel")}</Label>
            <div className="flex flex-wrap gap-2">
              {platformLocales.map((code) => {
                const id = `ws-lang-${code}`;
                const checked = languages.includes(code);
                return (
                  <label
                    key={code}
                    htmlFor={id}
                    lang={code}
                    className="flex items-center gap-2 rounded-control border px-3 py-2 text-base"
                  >
                    <Checkbox
                      id={id}
                      checked={checked}
                      disabled={!canEdit || (checked && languages.length === 1)}
                      onCheckedChange={(v) => toggleLanguage(code, v === true)}
                    />
                    {localeNativeName(code)}
                  </label>
                );
              })}
            </div>
            <p className="text-xs text-muted-foreground">
              {t("settings:routes.general.language.allowedHelp")}
            </p>
          </div>
        )}

        <div className="flex items-center justify-between rounded-control border p-3">
          <div className="min-w-0">
            <Label htmlFor="ws-lang-member" className="text-base">
              {t("settings:routes.general.language.memberChoiceLabel")}
            </Label>
            <p className="text-xs text-muted-foreground">
              {memberChoiceAllowedByPlatform
                ? t("settings:routes.general.language.memberChoiceHelp")
                : t("settings:routes.general.language.memberChoiceOffByPlatform")}
            </p>
          </div>
          <Switch
            id="ws-lang-member"
            checked={allowMemberChoice && memberChoiceAllowedByPlatform}
            disabled={!canEdit || !memberChoiceAllowedByPlatform}
            onCheckedChange={setAllowMemberChoice}
          />
        </div>

        {!onlyOne && (
          <div className="grid gap-2 max-w-sm">
            <Label>{t("settings:routes.general.language.customerLabel")}</Label>
            <Select value={customerLang} onValueChange={setCustomerLang} disabled={!canEdit}>
              <SelectTrigger className="normal-case">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={VISITOR_BROWSER} className="normal-case">
                  {t("settings:routes.general.language.customerBrowser")}
                </SelectItem>
                {platformLocales.map((code) => (
                  <SelectItem key={code} value={code} lang={code} className="normal-case">
                    {localeNativeName(code)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <p className="text-xs text-muted-foreground">
              {t("settings:routes.general.language.customerHelp")}
            </p>
          </div>
        )}

        <p className="rounded-control border bg-muted/30 p-3 text-xs text-muted-foreground">
          {membersPick
            ? t("settings:routes.general.language.previewChoice", {
                language: localeNativeName(shownDefault),
                list: languages.map(localeNativeName).join(", "),
              })
            : t("settings:routes.general.language.previewFixed", {
                language: localeNativeName(shownDefault),
              })}
        </p>

        <div className="flex justify-end">
          <Button onClick={() => void onSave()} disabled={!canEdit || update.isPending}>
            {update.isPending ? t("common:actions.saving") : t("common:actions.saveChanges")}
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}
