import { createFileRoute, Link, useBlocker, useNavigate } from "@tanstack/react-router";
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { useTranslation } from "react-i18next";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import {
  listPublicThemes,
  listMyThemes,
  saveMyTheme,
  activateMyTheme,
  deleteMyTheme,
  resetWorkspaceTheme,
} from "@/lib/themes/themes.functions";
import { readActiveWorkspaceId, subscribeActiveTenant } from "@/lib/tenant/active-tenant";
import {
  ACCENT_PRESETS,
  ACCESSIBLE_ACCENT_PRESETS,
  isValidAccent,
  useTenantAccent,
  accentStrong,
  evaluateAccentContrast,
  suggestAccentPairings,
} from "@/lib/themes/tenant-accent";
import { DEFAULT_ACCENT } from "@/lib/themes/accent-color";
import {
  bumpVersion,
  isSemver,
  MAX_RELEASE_NOTES,
  normalizeChangelog,
  normalizeVersion,
  releaseVersion,
  type ChangelogEntry,
  type ReleaseKind,
} from "@/lib/themes/theme-version";
import { cn } from "@/lib/utils";
import {
  configFromTokens,
  LOOK_CONFIG_FIELDS,
  pickLookConfig,
  type ThemeConfig,
} from "@/lib/themes/theme-config-fields";
import { setThemeCssLayer, setThemeTokenLayer } from "@/lib/themes/apply";
import {
  compileDesign,
  designFromLegacy,
  DesignSchema,
  emptyDesign,
  legacyMirror,
  pruneDesign,
  resolveDesign,
  type Design,
} from "@/lib/themes/design";
import {
  DesignMenu,
  DesignModeBar,
  DesignPreviewCanvas,
  DesignSectionPanel,
  setDesignPath,
} from "@/components/settings/theme-design-editor";
import {
  buildThemeEditorSearch,
  isDesignSectionKey,
  isEditorMode,
  readStoredThemeEditorStep,
  resolveInitialThemeEditorStep,
  themeEditorStepKey,
  writeStoredThemeEditorStep,
  type DesignSectionKey,
  type EditorMode,
} from "@/lib/themes/editor-step";
import { useTheme } from "@/shared/providers/theme-provider";
import { useLayout } from "@/shared/contexts/layout-context";
import { Switch } from "@/components/ui/switch";
import { CustomizationPage } from "@/components/settings/customization-page";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import {
  AlertDialog,
  AlertDialogContent,
  AlertDialogHeader,
  AlertDialogFooter,
  AlertDialogTitle,
  AlertDialogDescription,
  AlertDialogAction,
  AlertDialogCancel,
} from "@/components/ui/alert-dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { toast } from "sonner";
import {
  CheckCircle2,
  ChevronDown,
  Loader2,
  Trash2,
  Plus,
  Save,
  Sparkles,
  LogIn,
  Mail,
  ShieldAlert,
  AlertTriangle,
  ArrowLeft,
  Copy,
  Download,
  Upload,
  Lock,
  Pencil,
  X,
  History,
  Rocket,
  Tag,
} from "lucide-react";
import { Field, ColorField } from "@/components/settings/white-label-fields";
import { ColorPicker } from "@/components/ui/color-picker";
import { ImageDropUpload } from "@/components/branding/image-drop-upload";
import type { BrandingScope } from "@/lib/branding/upload";

export const Route = createFileRoute("/_authenticated/settings/themes")({
  staticData: { breadcrumb: "Themes" },
  head: () => ({
    meta: [
      { title: "Themes — Settings" },
      {
        name: "description",
        content:
          "Create, edit, and activate workspace themes — colors, typography, layout, and display mode.",
      },
    ],
  }),
  component: ThemesPage,
});

function ThemesPage() {
  const { t } = useTranslation("settings");
  return (
    <CustomizationPage
      title={t("settings:themes.themesPage.title")}
      subtitle={t("settings:themes.themesPage.subtitle")}
    >
      <ThemeGallery />
    </CustomizationPage>
  );
}

export function errorText(e: unknown, fallback: string): string {
  if (!(e instanceof Error)) return fallback;
  try {
    const issues = JSON.parse(e.message) as Array<{ message?: string; path?: unknown[] }>;
    const first = Array.isArray(issues) ? issues[0] : null;
    if (first?.message) {
      const field = first.path?.at(-1);
      return typeof field === "string"
        ? `${field.replace(/_/g, " ")}: ${first.message}`
        : first.message;
    }
  } catch {
    // plain message
  }
  return e.message || fallback;
}

type MyTheme = {
  id: string;
  name: string;
  description: string | null;
  config: ThemeConfig;
  tags?: string[] | null;
  version?: string | null;
  changelog?: unknown;
  created_at?: string;
};

const themeTags = (theme: { tags?: string[] | null }) => theme.tags ?? [];

type PublicTheme = {
  id: string;
  name: string;
  description: string | null;
  config: ThemeConfig | null;
  tokens: Record<string, string> | null;
  is_default?: boolean | null;
};

function useActiveWorkspaceId() {
  return useSyncExternalStore(subscribeActiveTenant, readActiveWorkspaceId, () => null);
}

function useMyThemes(workspaceId: string | null) {
  const q = useQuery({
    queryKey: ["my-themes", workspaceId],
    queryFn: () => listMyThemes({ data: { workspaceId } }),
    enabled: Boolean(workspaceId),
  });
  return {
    q,
    themes: (q.data?.themes ?? []) as MyTheme[],
    activeThemeId: (q.data?.activeThemeId ?? null) as string | null,
  };
}

/** Palette bands: primary dominant, accent and background below. */
function ThemeSwatch({ config }: { config: ThemeConfig | null }) {
  const colors = resolveDesign(config?.design, "light").colors ?? {};
  const c: ThemeConfig = {
    ...(config ?? {}),
    background_color: colors.background || config?.background_color,
    primary_color: colors.primary || config?.primary_color,
    accent_color: colors.accent || config?.accent_color,
  };
  return (
    <div
      className="flex h-28 w-full flex-col"
      style={{ background: str(c.background_color) || "#f8fafc" }}
    >
      <div className="h-[55%] w-full" style={{ background: str(c.primary_color) || "#0dbf84" }} />
      <div className="h-[25%] w-full" style={{ background: str(c.accent_color) || "#189a6b" }} />
      <div className="h-[20%] w-full border-t" />
    </div>
  );
}

/**
 * Themes gallery. The built-in Default theme is always listed and can never be
 * edited or deleted: it is what applies whenever no custom theme is live.
 * Customize it by duplicating. Marketplace themes install as editable copies.
 */
export function ThemeGallery() {
  const { t } = useTranslation(["settings", "common"]);
  const qc = useQueryClient();
  const workspaceId = useActiveWorkspaceId();
  const { themes, activeThemeId } = useMyThemes(workspaceId);
  const marketplaceQ = useQuery({ queryKey: ["themes"], queryFn: () => listPublicThemes({}) });
  // The marketplace's own "Default" is the built-in Default card above.
  const publicThemes = ((marketplaceQ.data?.themes ?? []) as PublicTheme[]).filter(
    (theme) => !theme.is_default,
  );
  // A theme already copied into My themes (same name) is not installed twice.
  const isInstalled = (theme: PublicTheme) => themes.some((mine) => mine.name === theme.name);
  const [confirmPrompt, setConfirmPrompt] = useState<{
    title: string;
    description: string;
    confirmLabel: string;
    onConfirm: () => void;
  } | null>(null);

  const refreshLive = async () => {
    await qc.invalidateQueries({ queryKey: ["my-themes"] });
    await qc.invalidateQueries({ queryKey: ["active-theme"] });
    await qc.invalidateQueries({ queryKey: ["white-label"] });
  };

  const activate = useMutation({
    mutationFn: (theme: MyTheme) =>
      activateMyTheme({ data: { themeId: theme.id, workspaceId } }).then(() => theme),
    onSuccess: async (theme) => {
      await refreshLive();
      toast.success(t("settings:themes.toasts.activatedLive", { name: theme.name }));
    },
    onError: (e: unknown) => toast.error(errorText(e, t("settings:themes.toasts.activateFailed"))),
  });

  const useDefault = useMutation({
    mutationFn: () => resetWorkspaceTheme({ data: { workspaceId } }),
    onSuccess: async () => {
      await refreshLive();
      toast.success(t("settings:themes.toasts.resetSuccess"));
    },
    onError: (e: unknown) => toast.error(errorText(e, t("settings:themes.toasts.resetFailed"))),
  });

  const remove = useMutation({
    mutationFn: (id: string) => deleteMyTheme({ data: { themeId: id, workspaceId } }),
    onSuccess: async () => {
      await refreshLive();
      toast.success(t("settings:themes.toasts.deleted"));
    },
    onError: (e: unknown) => toast.error(errorText(e, t("settings:themes.toasts.deleteFailed"))),
  });

  const install = useMutation({
    mutationFn: (theme: PublicTheme) =>
      saveMyTheme({
        data: {
          themeId: null,
          workspaceId,
          name: theme.name,
          description: theme.description ?? null,
          config: { ...configFromTokens(theme.tokens), ...(theme.config ?? {}) },
        },
      }).then(() => theme),
    onSuccess: async (theme) => {
      await qc.invalidateQueries({ queryKey: ["my-themes"] });
      toast.success(t("settings:themes.gallery.installed", { name: theme.name }));
    },
    onError: (e: unknown) => toast.error(errorText(e, t("settings:themes.gallery.installFailed"))),
  });

  const busy = activate.isPending || useDefault.isPending || remove.isPending;
  // Tags set in the editor's General section filter the list.
  const [tagFilter, setTagFilter] = useState<string | null>(null);
  const allTags = [
    ...new Map(
      themes.flatMap((theme) => themeTags(theme)).map((tag) => [tag.toLowerCase(), tag]),
    ).values(),
  ].sort((a, b) => a.localeCompare(b));
  const shownThemes = tagFilter
    ? themes.filter((theme) =>
        themeTags(theme).some((tag) => tag.toLowerCase() === tagFilter.toLowerCase()),
      )
    : themes;
  const liveBadge = (
    <Badge className="shrink-0 gap-1 text-[10px]">
      <CheckCircle2 className="size-3" />
      {t("settings:themes.badges.live")}
    </Badge>
  );

  return (
    <div className="space-y-8">
      <section className="space-y-3">
        <div>
          <h2 className="text-lg font-semibold">{t("settings:themes.gallery.myThemes")}</h2>
          <p className="text-sm text-muted-foreground">
            {t("settings:themes.gallery.myThemesHint")}
          </p>
        </div>
        {allTags.length > 0 && (
          <div
            className="flex flex-wrap items-center gap-1.5"
            role="group"
            aria-label={t("settings:themes.gallery.filterByTag")}
          >
            <Tag className="size-3.5 text-muted-foreground" />
            {[null, ...allTags].map((tag) => {
              const on = tag === null ? tagFilter === null : tagFilter === tag;
              return (
                <Button
                  key={tag ?? "__all"}
                  type="button"
                  size="sm"
                  variant={on ? "default" : "outline"}
                  aria-pressed={on}
                  className="h-7 rounded-full px-3 text-xs"
                  onClick={() => setTagFilter(tag)}
                >
                  {tag ?? t("settings:themes.gallery.allTags")}
                </Button>
              );
            })}
          </div>
        )}
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          <Card className={`overflow-hidden ${!activeThemeId ? "border-2 border-primary" : ""}`}>
            <ThemeSwatch config={null} />
            <CardContent className="space-y-2 p-3">
              <div className="flex items-center gap-1.5">
                <span className="flex-1 truncate font-medium">
                  {t("settings:themes.gallery.defaultName")}
                </span>
                <span title={t("settings:themes.gallery.locked")}>
                  <Lock className="size-3.5 text-muted-foreground" />
                </span>
                {!activeThemeId && liveBadge}
              </div>
              <p className="min-h-[2rem] text-xs text-muted-foreground">
                {t("settings:themes.gallery.defaultDescription")}
              </p>
              <div className="flex gap-2">
                {activeThemeId && (
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => useDefault.mutate()}
                    disabled={busy}
                  >
                    {t("settings:themes.actions.activate")}
                  </Button>
                )}
                <Button size="sm" variant="outline" asChild>
                  <Link
                    to="/settings/themes/$themeId"
                    params={{ themeId: "new" }}
                    search={{ from: "default" }}
                  >
                    <Copy className="size-4 mr-1.5" />
                    {t("settings:themes.gallery.duplicate")}
                  </Link>
                </Button>
              </div>
            </CardContent>
          </Card>

          {shownThemes.map((theme) => {
            const live = theme.id === activeThemeId;
            const tags = themeTags(theme);
            return (
              <Card
                key={theme.id}
                className={`overflow-hidden ${live ? "border-2 border-primary" : ""}`}
              >
                <ThemeSwatch config={theme.config} />
                <CardContent className="space-y-2 p-3">
                  <div className="flex items-center gap-1.5">
                    <span className="flex-1 truncate font-medium">{theme.name}</span>
                    <Badge
                      variant="outline"
                      className="shrink-0 font-mono text-[10px]"
                      title={t("settings:themes.design.general.currentVersion")}
                    >
                      {`v${normalizeVersion(theme.version)}`}
                    </Badge>
                    {live && liveBadge}
                  </div>
                  <p className="min-h-[2rem] text-xs text-muted-foreground line-clamp-2">
                    {theme.description ?? ""}
                  </p>
                  {tags.length > 0 && (
                    <div className="flex flex-wrap gap-1">
                      {tags.slice(0, 4).map((tag) => (
                        <button
                          key={tag}
                          type="button"
                          onClick={() => setTagFilter(tag)}
                          className="rounded-full bg-muted px-2 py-0.5 text-[10px] text-muted-foreground transition hover:bg-muted/70 hover:text-foreground"
                          title={t("settings:themes.gallery.filterByTag")}
                        >
                          {tag}
                        </button>
                      ))}
                      {tags.length > 4 && (
                        <span className="px-1 text-[10px] text-muted-foreground">
                          {`+${tags.length - 4}`}
                        </span>
                      )}
                    </div>
                  )}
                  <div className="flex flex-wrap gap-2">
                    {!live && (
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => activate.mutate(theme)}
                        disabled={busy}
                      >
                        <Sparkles className="size-4 mr-1.5" />
                        {t("settings:themes.actions.activate")}
                      </Button>
                    )}
                    <Button size="sm" variant="outline" asChild>
                      <Link to="/settings/themes/$themeId" params={{ themeId: theme.id }}>
                        <Pencil className="size-4 mr-1.5" />
                        {t("settings:themes.gallery.edit")}
                      </Link>
                    </Button>
                    <Button
                      size="iconSM"
                      variant="ghost"
                      asChild
                      title={t("settings:themes.gallery.duplicate")}
                    >
                      <Link
                        to="/settings/themes/$themeId"
                        params={{ themeId: "new" }}
                        search={{ from: theme.id }}
                      >
                        <Copy className="size-4" />
                      </Link>
                    </Button>
                    <Button
                      size="iconSM"
                      variant="ghost"
                      className="text-muted-foreground hover:text-destructive"
                      title={t("settings:themes.actions.deleteTitle")}
                      disabled={busy}
                      onClick={() =>
                        setConfirmPrompt({
                          title: t("settings:themes.deleteConfirm.title"),
                          description: live
                            ? t("settings:themes.gallery.deleteLiveDescription", {
                                name: theme.name,
                              })
                            : t("settings:themes.deleteConfirm.description", { name: theme.name }),
                          confirmLabel: t("settings:themes.deleteConfirm.confirm"),
                          onConfirm: () => remove.mutate(theme.id),
                        })
                      }
                    >
                      <Trash2 className="size-4" />
                    </Button>
                  </div>
                </CardContent>
              </Card>
            );
          })}

          <Link
            to="/settings/themes/$themeId"
            params={{ themeId: "new" }}
            className="flex min-h-[14rem] flex-col items-center justify-center gap-2 rounded-card border-2 border-dashed text-muted-foreground transition hover:border-primary/50 hover:text-foreground"
          >
            <Plus className="size-6" />
            <span className="font-medium">{t("settings:themes.gallery.newTheme")}</span>
            <span className="text-xs">{t("settings:themes.gallery.newThemeHint")}</span>
          </Link>
        </div>
      </section>

      <section className="space-y-3">
        <div>
          <h2 className="text-lg font-semibold">{t("settings:themes.gallery.browse")}</h2>
          <p className="text-sm text-muted-foreground">{t("settings:themes.gallery.browseHint")}</p>
        </div>
        {publicThemes.length === 0 ? (
          <p className="text-sm text-muted-foreground">{t("settings:themes.marketplace.empty")}</p>
        ) : (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            {publicThemes.map((theme) => (
              <Card key={theme.id} className="overflow-hidden">
                <ThemeSwatch
                  config={{ ...configFromTokens(theme.tokens), ...(theme.config ?? {}) }}
                />
                <CardContent className="space-y-2 p-3">
                  <span className="block truncate font-medium">{theme.name}</span>
                  <p className="min-h-[2rem] text-xs text-muted-foreground line-clamp-2">
                    {theme.description ?? ""}
                  </p>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => install.mutate(theme)}
                    disabled={install.isPending || isInstalled(theme)}
                  >
                    {isInstalled(theme) ? (
                      <>
                        <CheckCircle2 className="size-4 mr-1.5" />
                        {t("settings:themes.gallery.alreadyInstalled")}
                      </>
                    ) : (
                      <>
                        <Download className="size-4 mr-1.5" />
                        {t("settings:themes.gallery.install")}
                      </>
                    )}
                  </Button>
                </CardContent>
              </Card>
            ))}
          </div>
        )}
      </section>

      <AlertDialog
        open={confirmPrompt !== null}
        onOpenChange={(open) => {
          if (!open) setConfirmPrompt(null);
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{confirmPrompt?.title}</AlertDialogTitle>
            <AlertDialogDescription>{confirmPrompt?.description}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{t("common:actions.cancel")}</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                confirmPrompt?.onConfirm();
                setConfirmPrompt(null);
              }}
            >
              {confirmPrompt?.confirmLabel}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

/** A small mock of the app, styled only by the look being edited. */
/**
 * Theme editor (/settings/themes/$themeId). `themeId` "new" starts a theme:
 * from the Default look, or as a copy when `from` names one of My themes.
 */
export function ThemeEditor({
  themeId,
  from,
  initialSection,
  initialMode,
}: {
  themeId: string;
  from?: string;
  initialSection?: DesignSectionKey;
  initialMode?: EditorMode;
}) {
  const { t } = useTranslation(["settings", "common"]);
  const qc = useQueryClient();
  const navigate = useNavigate();
  const workspaceId = useActiveWorkspaceId();
  const { q, themes, activeThemeId } = useMyThemes(workspaceId);
  const isNew = themeId === "new";
  const theme = isNew ? null : (themes.find((x) => x.id === themeId) ?? null);
  const source =
    isNew && from && from !== "default" ? (themes.find((x) => x.id === from) ?? null) : null;

  const stepStorageKey = themeEditorStepKey(themeId, from);
  const [initialStep] = useState(() =>
    resolveInitialThemeEditorStep({
      urlSection: initialSection,
      urlMode: initialMode,
      stored: readStoredThemeEditorStep(stepStorageKey),
    }),
  );
  const [section, setSection] = useState<DesignSectionKey>(initialStep.section);
  // Which mode is being edited; "system" follows this device. The preview
  // canvas shows the same mode.
  const [editorMode, setEditorMode] = useState<EditorMode>(initialStep.mode);

  const syncedMountUrlRef = useRef(false);
  useEffect(() => {
    if (syncedMountUrlRef.current) return;
    syncedMountUrlRef.current = true;
    const needsSectionSync =
      initialStep.section !== "general" && initialSection !== initialStep.section;
    const needsModeSync = initialStep.mode !== "light" && initialMode !== initialStep.mode;
    if (needsSectionSync || needsModeSync) {
      void navigate({
        to: "/settings/themes/$themeId",
        params: { themeId },
        search: (prev) => buildThemeEditorSearch(prev as Record<string, unknown>, initialStep),
        replace: true,
      });
    }
  }, [initialMode, initialSection, initialStep, navigate, themeId]);

  const prevUrlStepRef = useRef({ section: initialSection, mode: initialMode });
  useEffect(() => {
    const prev = prevUrlStepRef.current;
    if (prev.section === initialSection && prev.mode === initialMode) return;
    prevUrlStepRef.current = { section: initialSection, mode: initialMode };
    if (isDesignSectionKey(initialSection)) {
      setSection((cur) => (cur === initialSection ? cur : initialSection));
    } else if (prev.section !== undefined && initialSection === undefined) {
      setSection((cur) => (cur === "general" ? cur : "general"));
    }
    if (isEditorMode(initialMode)) {
      setEditorMode((cur) => (cur === initialMode ? cur : initialMode));
    } else if (prev.mode !== undefined && initialMode === undefined) {
      setEditorMode((cur) => (cur === "light" ? cur : "light"));
    }
  }, [initialMode, initialSection]);

  const handleSelectSection = useCallback(
    (nextSection: DesignSectionKey) => {
      setSection(nextSection);
      writeStoredThemeEditorStep(stepStorageKey, { section: nextSection, mode: editorMode });
      void navigate({
        to: "/settings/themes/$themeId",
        params: { themeId },
        search: (prev) =>
          buildThemeEditorSearch(prev as Record<string, unknown>, {
            section: nextSection,
            mode: editorMode,
          }),
        replace: true,
      });
    },
    [editorMode, navigate, stepStorageKey, themeId],
  );

  const handleModeChange = useCallback(
    (nextMode: EditorMode) => {
      setEditorMode(nextMode);
      writeStoredThemeEditorStep(stepStorageKey, { section, mode: nextMode });
      void navigate({
        to: "/settings/themes/$themeId",
        params: { themeId },
        search: (prev) =>
          buildThemeEditorSearch(prev as Record<string, unknown>, {
            section,
            mode: nextMode,
          }),
        replace: true,
      });
    },
    [navigate, section, stepStorageKey, themeId],
  );
  const systemDark = useSystemDark();
  const mode: "light" | "dark" =
    editorMode === "system" ? (systemDark ? "dark" : "light") : editorMode;
  // Workspace-level settings outside the design document.
  const [form, setForm] = useState<ThemeConfig>({});
  const [design, setDesign] = useState<Design>(emptyDesign);
  const initialRef = useRef("");
  const [nameDraft, setNameDraft] = useState("");
  const [descDraft, setDescDraft] = useState("");
  const [tagsDraft, setTagsDraft] = useState<string[]>([]);
  // Optional release with the next save: bump + what changed.
  const [releaseBump, setReleaseBump] = useState<ReleaseKind>("patch");
  const [releaseNotes, setReleaseNotes] = useState("");
  // Exact version for a "custom" release (x.y.z).
  const [customVersion, setCustomVersion] = useState("");
  const [confirmDelete, setConfirmDelete] = useState(false);
  // Load the form once per theme; reset to null to reload after a save.
  const loadedRef = useRef<string | null>(null);
  useEffect(() => {
    if (!q.data) return;
    const key = `${themeId}:${from ?? ""}`;
    if (loadedRef.current === key) return;
    loadedRef.current = key;
    const load = (config: ThemeConfig | null) => {
      const look = pickLookConfig(config ?? {});
      const nextForm: ThemeConfig = {
        default_color_mode: look.default_color_mode ?? null,
        icon_style: look.icon_style ?? null,
      };
      const nextDesign = pruneDesign(designFromLegacy(look));
      setForm(nextForm);
      setDesign(nextDesign);
      initialRef.current = JSON.stringify({ form: nextForm, design: nextDesign });
    };
    if (theme) {
      load(theme.config);
      setNameDraft(theme.name);
      setDescDraft(theme.description ?? "");
      setTagsDraft(themeTags(theme));
      setReleaseNotes("");
      setCustomVersion("");
      setReleaseBump("patch");
    } else if (isNew) {
      load(source ? source.config : null);
      setNameDraft(
        source
          ? t("settings:themes.gallery.copyName", { name: source.name })
          : from === "default"
            ? t("settings:themes.gallery.copyName", {
                name: t("settings:themes.gallery.defaultName"),
              })
            : t("settings:themes.newThemeDefaultName"),
      );
      setDescDraft(source?.description ?? "");
      setTagsDraft(source ? themeTags(source) : []);
    }
  }, [q.data, theme, source, isNew, themeId, from, t]);

  const set = (k: keyof ThemeConfig, v: string | number | null) =>
    setForm((f) => ({ ...f, [k]: v }));
  /** Edit one value of the design for the mode being edited. */
  const { setSidebarWidth } = useLayout();
  const update = useCallback(
    (path: string[], value: unknown) => {
      if (path[0] === "sidebar" && (path.length === 1 || path[1] === "width")) {
        setSidebarWidth(null);
      }
      setDesign((d) => ({ ...d, [mode]: setDesignPath(d[mode] ?? {}, path, value) }));
    },
    [mode, setSidebarWidth],
  );
  const contentChanged =
    JSON.stringify({ form, design: pruneDesign(design) }) !== initialRef.current;

  const dirty = isNew
    ? contentChanged || Boolean(from)
    : Boolean(theme) &&
      (nameDraft !== theme!.name ||
        descDraft !== (theme!.description ?? "") ||
        JSON.stringify(tagsDraft) !== JSON.stringify(themeTags(theme!)) ||
        releaseNotes.trim() !== "" ||
        contentChanged);

  // Leaving with unsaved edits asks first; a save that navigates skips it.
  const skipBlockRef = useRef(false);
  // In-app dialog (not the browser's confirm) when leaving with unsaved edits.
  const blocker = useBlocker({
    shouldBlockFn: ({ current, next }) =>
      dirty && !skipBlockRef.current && next.pathname !== current.pathname,
    enableBeforeUnload: () => dirty && !skipBlockRef.current,
    withResolver: true,
  });

  // Live preview across the whole app while editing.
  const { resolvedTheme } = useTheme();
  const [livePreview, setLivePreview] = useState(true);
  useEffect(() => {
    const compiled = livePreview
      ? compileDesign(resolveDesign(design, resolvedTheme === "dark" ? "dark" : "light"))
      : null;
    setThemeTokenLayer("preview", compiled?.tokens ?? null);
    setThemeCssLayer("preview", compiled ? compiled.css : null);
  }, [design, livePreview, resolvedTheme]);
  useEffect(
    () => () => {
      setThemeTokenLayer("preview", null);
      setThemeCssLayer("preview", null);
    },
    [],
  );

  // Theme file: the design plus the workspace-level mode, portable between
  // workspaces and installations (marketplace themes use the same shape).
  const exportTheme = () => {
    const file = {
      format: "swiftchat-theme",
      version: 2,
      name: nameDraft.trim() || t("settings:themes.untitled"),
      description: descDraft.trim() || null,
      default_color_mode: form.default_color_mode ?? null,
      tags: tagsDraft,
      theme_version: theme ? normalizeVersion(theme.version) : null,
      changelog: theme ? normalizeChangelog(theme.changelog) : [],
      design: pruneDesign(design),
    };
    const url = URL.createObjectURL(
      new Blob([JSON.stringify(file, null, 2)], { type: "application/json" }),
    );
    const a = document.createElement("a");
    a.href = url;
    a.download = `${file.name.replace(/[^\w.-]+/g, "-").toLowerCase() || "theme"}.theme.json`;
    a.click();
    URL.revokeObjectURL(url);
  };
  const importTheme = async (file: File) => {
    try {
      if (file.size > 200_000) throw new Error("too large");
      const parsed = JSON.parse(await file.text()) as Record<string, unknown>;
      const design = DesignSchema.parse(parsed.design);
      setDesign(pruneDesign(design as Design));
      const modeValue = parsed.default_color_mode;
      if (modeValue === "light" || modeValue === "dark" || modeValue === "system")
        setForm((f) => ({ ...f, default_color_mode: modeValue }));
      if (isNew && typeof parsed.name === "string" && parsed.name.trim())
        setNameDraft(parsed.name.trim().slice(0, 80));
      // Tags travel with the file; version history stays with each saved theme.
      if (Array.isArray(parsed.tags))
        setTagsDraft(
          [
            ...new Set(
              parsed.tags
                .filter((x): x is string => typeof x === "string" && x.trim() !== "")
                .map((x) => x.trim().slice(0, 32)),
            ),
          ].slice(0, 12),
        );
      toast.success(t("settings:themes.design.io.imported"));
    } catch {
      toast.error(t("settings:themes.design.io.importFailed"));
    }
  };

  const save = useMutation({
    mutationFn: async (andActivate: boolean) => {
      // A custom release with a malformed version would be rejected by the server.
      if (!isNew && releaseNotes.trim() && releaseBump === "custom" && !isSemver(customVersion))
        throw new Error(t("settings:themes.design.general.customVersionHint"));
      const res = await saveMyTheme({
        data: {
          themeId: isNew ? null : themeId,
          workspaceId,
          name: nameDraft.trim() || t("settings:themes.untitled"),
          description: descDraft.trim() || null,
          tags: tagsDraft,
          release:
            !isNew && releaseNotes.trim()
              ? {
                  bump: releaseBump,
                  version: releaseBump === "custom" ? customVersion.trim() : null,
                  notes: releaseNotes.trim(),
                }
              : null,
          config: buildSaveConfig(form, design),
        },
      });
      if (andActivate) await activateMyTheme({ data: { themeId: res.themeId, workspaceId } });
      return { id: res.themeId as string, andActivate };
    },
    onSuccess: async ({ id, andActivate }) => {
      loadedRef.current = null;
      await qc.invalidateQueries({ queryKey: ["my-themes"] });
      if (andActivate) {
        await qc.invalidateQueries({ queryKey: ["active-theme"] });
        await qc.invalidateQueries({ queryKey: ["white-label"] });
      }
      const name = nameDraft.trim() || t("settings:themes.themeFallback");
      toast.success(
        andActivate
          ? t("settings:themes.toasts.activatedLive", { name })
          : t("settings:themes.toasts.saved", { name }),
      );
      if (isNew) {
        writeStoredThemeEditorStep(themeEditorStepKey(id), { section, mode: editorMode });
        skipBlockRef.current = true;
        await navigate({
          to: "/settings/themes/$themeId",
          params: { themeId: id },
          search: (prev) => {
            const nextSearch = buildThemeEditorSearch(prev as Record<string, unknown>, {
              section,
              mode: editorMode,
            });
            delete nextSearch.from;
            return nextSearch;
          },
          replace: true,
        });
        skipBlockRef.current = false;
      }
    },
    onError: (e: unknown) => toast.error(errorText(e, t("settings:themes.toasts.saveFailed"))),
  });

  const activateCurrent = useMutation({
    mutationFn: () => activateMyTheme({ data: { themeId, workspaceId } }),
    onSuccess: async () => {
      await qc.invalidateQueries({ queryKey: ["my-themes"] });
      await qc.invalidateQueries({ queryKey: ["active-theme"] });
      await qc.invalidateQueries({ queryKey: ["white-label"] });
      const name = nameDraft.trim() || t("settings:themes.themeFallback");
      toast.success(t("settings:themes.toasts.activatedLive", { name }));
    },
    onError: (e: unknown) => toast.error(errorText(e, t("settings:themes.toasts.saveFailed"))),
  });

  const saveBusy = save.isPending || activateCurrent.isPending;

  const remove = useMutation({
    mutationFn: () => deleteMyTheme({ data: { themeId, workspaceId } }),
    onSuccess: async () => {
      await qc.invalidateQueries({ queryKey: ["my-themes"] });
      await qc.invalidateQueries({ queryKey: ["active-theme"] });
      await qc.invalidateQueries({ queryKey: ["white-label"] });
      toast.success(t("settings:themes.toasts.deleted"));
      skipBlockRef.current = true;
      await navigate({ to: "/settings/themes" });
    },
    onError: (e: unknown) => toast.error(errorText(e, t("settings:themes.toasts.deleteFailed"))),
  });

  if (!isNew && q.data && !theme) {
    return (
      <div className="space-y-3 text-muted-foreground">
        <p>{t("settings:themes.editor.notFound")}</p>
        <Button variant="outline" size="sm" asChild>
          <Link to="/settings/themes">
            <ArrowLeft className="size-4 mr-1.5" />
            {t("settings:themes.editor.back")}
          </Link>
        </Button>
      </div>
    );
  }

  const isLive = !isNew && themeId === activeThemeId;
  const noSaveActions = saveBusy || !workspaceId || (isLive && !dirty);

  return (
    <div className="space-y-3">
      {/* Unified sticky header bar across the full editor width. */}
      <Card className="sticky top-[calc(var(--topbar-height,3.75rem)+1rem)] z-20">
        <CardContent className="flex min-h-[60px] flex-wrap items-center gap-3.5 px-5 py-3.5 lg:flex-nowrap">
          <div className="flex items-center gap-3 shrink-0">
            <Button
              variant="ghost"
              size="sm"
              asChild
              className="-ml-1.5 h-8 px-2.5 text-muted-foreground hover:text-foreground"
            >
              <Link to="/settings/themes">
                <ArrowLeft className="size-4 mr-1.5" />
                {t("settings:themes.editor.back")}
              </Link>
            </Button>
            <span aria-hidden="true" className="h-6 w-px shrink-0 bg-foreground/20" />
          </div>
          <div className="flex min-w-0 flex-1 items-center gap-2">
            <p
              className="min-w-0 truncate text-sm font-semibold"
              title={
                isNew
                  ? t("settings:themes.editor.editingNew")
                  : t("settings:themes.editor.editingExisting")
              }
            >
              {nameDraft.trim() || t("settings:themes.untitled")}
            </p>
            {isLive && (
              <Badge className="shrink-0 gap-1 whitespace-nowrap">
                <CheckCircle2 className="size-3" />
                {t("settings:themes.badges.live")}
              </Badge>
            )}
            {theme && (
              <Badge variant="outline" className="shrink-0 font-mono text-[11px]">
                {`v${normalizeVersion(theme.version)}`}
              </Badge>
            )}
            {dirty && (
              <Badge variant="secondary" className="shrink-0 whitespace-nowrap">
                {t("settings:themes.badges.unsaved")}
              </Badge>
            )}
          </div>
          <div className="ml-auto flex shrink-0 items-center gap-2">
            {/* Other sections switch mode from each card's header. */}
            {section === "preview" && (
              <DesignModeBar
                compact
                mode={editorMode}
                onChange={handleModeChange}
                systemResolved={systemDark ? "dark" : "light"}
              />
            )}
            <div className="inline-flex shrink-0 items-stretch">
              <Button
                type="button"
                size="md"
                onClick={() => save.mutate(true)}
                disabled={noSaveActions}
                className="rounded-r-none pr-3.5"
              >
                {saveBusy ? (
                  <Loader2 className="size-4 animate-spin" />
                ) : (
                  <Sparkles className="size-4" />
                )}
                <span>{t("settings:themes.editor.saveAndActivate")}</span>
              </Button>
              <span
                aria-hidden="true"
                className={`relative w-px self-stretch bg-primary ${noSaveActions ? "opacity-50" : ""}`}
              >
                <span className="absolute inset-0 bg-white/25" />
              </span>
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button
                    type="button"
                    size="md"
                    disabled={noSaveActions}
                    aria-label={t("settings:themes.actions.saveTheme")}
                    className="rounded-l-none px-2.5"
                  >
                    <ChevronDown className="size-4" />
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" side="top" sideOffset={6} className="w-48">
                  <DropdownMenuItem disabled={noSaveActions} onSelect={() => save.mutate(true)}>
                    <Sparkles className="size-4" />
                    <span>{t("settings:themes.editor.saveAndActivate")}</span>
                  </DropdownMenuItem>
                  <DropdownMenuItem
                    disabled={!dirty || saveBusy || !workspaceId}
                    onSelect={() => save.mutate(false)}
                  >
                    <Save className="size-4" />
                    <span>{t("settings:themes.actions.saveTheme")}</span>
                  </DropdownMenuItem>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem
                    disabled={noSaveActions}
                    onSelect={() => {
                      if (isNew || dirty) save.mutate(true);
                      else activateCurrent.mutate();
                    }}
                  >
                    <CheckCircle2 className="size-4" />
                    <span>{t("settings:themes.actions.activate")}</span>
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            </div>
          </div>
        </CardContent>
      </Card>

      <div className="flex flex-col gap-6 lg:flex-row lg:items-start">
        <aside className="w-full shrink-0 space-y-6 lg:w-64 lg:sticky lg:top-[calc(var(--topbar-height,3.75rem)+5.5rem)] lg:max-h-[calc(100dvh-var(--topbar-height,3.75rem)-6.5rem)] lg:overflow-y-auto self-start">
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-base">
                {t("settings:themes.groups.visualDesign")}
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-1 pt-0">
              <DesignMenu section={section} onSelect={handleSelectSection} />
            </CardContent>
          </Card>
        </aside>

        <div className="min-w-0 flex-1 space-y-4">
          <DesignSectionPanel
            section={section}
            mode={mode}
            values={design[mode] ?? {}}
            resolved={resolveDesign(design, mode)}
            modeControl={{
              mode: editorMode,
              onMode: handleModeChange,
              systemResolved: systemDark ? "dark" : "light",
              modeValues: { light: design.light ?? {}, dark: design.dark ?? {} },
            }}
            update={update}
            scope={workspaceId ? { kind: "workspace", workspaceId } : null}
            generalSlot={
              <GeneralSection
                isNew={isNew}
                isLive={isLive}
                disabled={!workspaceId}
                name={nameDraft}
                onName={setNameDraft}
                description={descDraft}
                onDescription={setDescDraft}
                tags={tagsDraft}
                onTags={setTagsDraft}
                version={theme ? normalizeVersion(theme.version) : null}
                changelog={theme ? normalizeChangelog(theme.changelog) : []}
                releaseBump={releaseBump}
                onReleaseBump={setReleaseBump}
                releaseNotes={releaseNotes}
                onReleaseNotes={setReleaseNotes}
                customVersion={customVersion}
                onCustomVersion={setCustomVersion}
                onRelease={() => save.mutate(false)}
                releasing={save.isPending}
                livePreview={livePreview}
                onLivePreview={setLivePreview}
                defaultColorMode={str(form.default_color_mode) || "system"}
                onDefaultColorMode={(v) => set("default_color_mode", v)}
                onExport={exportTheme}
                onImport={importTheme}
                duplicateFrom={isNew ? null : themeId}
                onDelete={() => setConfirmDelete(true)}
                deleting={remove.isPending}
              />
            }
            previewSlot={
              <DesignPreviewCanvas
                values={resolveDesign(design, mode)}
                mode={mode}
                legacyTokens={{}}
              />
            }
            accentSlot={
              <BrandColorsSection
                form={{
                  primary_color: design.light?.colors?.primary ?? null,
                  accent_color: design.light?.colors?.accent ?? null,
                }}
                set={(k, v) => update(["colors", k === "primary_color" ? "primary" : "accent"], v)}
              />
            }
          />
        </div>
      </div>

      <AlertDialog open={confirmDelete} onOpenChange={setConfirmDelete}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t("settings:themes.deleteConfirm.title")}</AlertDialogTitle>
            <AlertDialogDescription>
              {isLive
                ? t("settings:themes.gallery.deleteLiveDescription", { name: theme?.name ?? "" })
                : t("settings:themes.deleteConfirm.description", { name: theme?.name ?? "" })}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{t("common:actions.cancel")}</AlertDialogCancel>
            <AlertDialogAction onClick={() => remove.mutate()}>
              {t("settings:themes.deleteConfirm.confirm")}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog
        open={blocker.status === "blocked"}
        onOpenChange={(open) => {
          if (!open && blocker.status === "blocked") blocker.reset();
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t("settings:themes.discardConfirm.title")}</AlertDialogTitle>
            <AlertDialogDescription>
              {t("settings:themes.editor.leaveConfirm")}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel onClick={() => blocker.reset?.()}>
              {t("common:actions.cancel")}
            </AlertDialogCancel>
            <AlertDialogAction onClick={() => blocker.proceed?.()}>
              {t("settings:themes.discardConfirm.confirm")}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

/** Whether this device prefers dark mode (for the editor's System option). */
function useSystemDark(): boolean {
  return useSyncExternalStore(
    (cb) => {
      const mq = window.matchMedia("(prefers-color-scheme: dark)");
      mq.addEventListener("change", cb);
      return () => mq.removeEventListener("change", cb);
    },
    () => window.matchMedia("(prefers-color-scheme: dark)").matches,
    () => false,
  );
}

/**
 * The config a v2 theme saves: the design document, the workspace-level
 * settings, brand colours mirrored onto their columns (the tenant accent reads
 * them there), and every other legacy look column cleared, because the design
 * now holds those values.
 */
function buildSaveConfig(form: ThemeConfig, design: Design): ThemeConfig {
  const pruned = pruneDesign(design);
  return {
    ...(Object.fromEntries(LOOK_CONFIG_FIELDS.map((field) => [field, null])) as ThemeConfig),
    ...legacyMirror(pruned),
    default_color_mode: form.default_color_mode ?? null,
    icon_style: form.icon_style ?? null,
    design: pruned,
  };
}

type SectionProps = {
  form: ThemeConfig;
  set: (k: keyof ThemeConfig, v: string | number | null) => void;
};

function str(v: string | number | null | undefined): string {
  return v == null ? "" : String(v);
}

function BrandColorsSection({ form, set }: SectionProps) {
  const { t } = useTranslation("settings");
  const { accent, setPreviewAccent } = useTenantAccent();
  const draft = str(form.accent_color) || DEFAULT_ACCENT;
  const contrast = useMemo(() => evaluateAccentContrast(draft), [draft]);
  const suggestions = useMemo(
    () =>
      contrast.valid && (!contrast.safe || contrast.issues.length > 0)
        ? suggestAccentPairings(draft)
        : [],
    [draft, contrast],
  );
  const previewFill = useMemo(() => accentStrong(accent), [accent]);

  useEffect(() => () => setPreviewAccent(null), [setPreviewAccent]);

  const pick = (hex: string) => {
    set("accent_color", hex);
    setPreviewAccent(hex);
  };

  return (
    <>
      <Card>
        <CardHeader>
          <CardTitle>{t("themes.brandColors.brandColorTitle")}</CardTitle>
          <CardDescription>{t("themes.brandColors.brandColorDesc")}</CardDescription>
        </CardHeader>
        <CardContent>
          <ColorField
            label={t("themes.brandColors.primaryColorLabel")}
            value={str(form.primary_color)}
            onChange={(v) => set("primary_color", v)}
          />
        </CardContent>
      </Card>
      <Card>
        <CardHeader>
          <CardTitle>{t("themes.brandColors.brandAccentTitle")}</CardTitle>
          <CardDescription>{t("themes.brandColors.brandAccentDesc")}</CardDescription>
        </CardHeader>
        <CardContent className="space-y-5">
          <div className="flex flex-wrap items-center gap-2">
            {ACCENT_PRESETS.map((p) => (
              <button
                key={p.value}
                type="button"
                aria-label={t("themes.brandColors.accentAria", { label: p.label })}
                onClick={() => pick(p.value)}
                className={`size-8 rounded-full border-2 transition ${draft.toLowerCase() === p.value.toLowerCase() ? "border-foreground" : "border-transparent"}`}
                style={{ background: p.value }}
              />
            ))}
            <ColorPicker
              value={str(form.accent_color)}
              onChange={(v) => {
                set("accent_color", v);
                if (isValidAccent(v)) setPreviewAccent(v);
              }}
              placeholder={DEFAULT_ACCENT}
              allowOpacity={false}
              ariaLabel={t("themes.brandColors.brandAccentTitle")}
              className="ml-1 w-48"
            />
          </div>
          <div className="space-y-2">
            <div className="flex items-center gap-2">
              <p className="text-xs font-medium text-muted-foreground">
                {t("themes.brandColors.accessiblePresets")}
              </p>
              <Badge variant="outline" className="text-xs">
                {t("themes.brandColors.wcagVerified")}
              </Badge>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {ACCESSIBLE_ACCENT_PRESETS.map((p) => (
                <button
                  key={p.value}
                  type="button"
                  title={`${p.label} · ${p.value}`}
                  onClick={() => pick(p.value)}
                  className={`size-8 rounded-full border-2 transition ${draft.toLowerCase() === p.value.toLowerCase() ? "border-foreground" : "border-transparent"}`}
                  style={{ background: p.value }}
                />
              ))}
            </div>
          </div>
          {contrast.valid && (
            <div
              className={`rounded-control border p-3 space-y-2 ${
                !contrast.safe
                  ? "border-destructive/50 bg-destructive/5"
                  : contrast.issues.length > 0
                    ? "border-amber-500/50 bg-amber-500/5"
                    : "border-emerald-500/40 bg-emerald-500/5"
              }`}
            >
              <div className="flex items-center gap-2 text-base font-medium">
                {!contrast.safe ? (
                  <>
                    <ShieldAlert className="size-4 text-destructive" aria-hidden />
                    {t("themes.brandColors.contrastUnsafe")}
                  </>
                ) : contrast.issues.length > 0 ? (
                  <>
                    <AlertTriangle className="size-4 text-amber-600" aria-hidden />
                    {t("themes.brandColors.contrastTight")}
                  </>
                ) : (
                  <>
                    <CheckCircle2 className="size-4 text-emerald-600" aria-hidden />
                    {t("themes.brandColors.contrastPass")}
                  </>
                )}
              </div>
              {suggestions.length > 0 && (
                <div className="space-y-2 border-t pt-3">
                  <p className="text-xs font-medium">
                    {t("themes.brandColors.accessibleAlternatives")}
                  </p>
                  <div className="grid gap-2 sm:grid-cols-2">
                    {suggestions.map((s) => (
                      <button
                        key={s.value}
                        type="button"
                        onClick={() => pick(s.value)}
                        className="flex items-center gap-3 rounded-control border p-2 text-left transition hover:bg-muted/60"
                      >
                        <span
                          className="flex size-9 shrink-0 items-center justify-center rounded text-xs font-semibold"
                          style={{ background: s.value, color: s.foreground }}
                        >
                          Aa
                        </span>
                        <span className="min-w-0">
                          <span className="block font-mono text-xs">{s.value}</span>
                          <span className="block truncate text-xs text-muted-foreground">
                            {s.label}
                          </span>
                        </span>
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
          <span
            className="inline-block rounded-control px-3 py-2 text-base font-medium text-white"
            style={{ background: previewFill }}
          >
            {t("themes.brandColors.preview")}
          </span>
        </CardContent>
      </Card>
    </>
  );
}

type GeneralKey =
  | "title"
  | "description"
  | "name"
  | "descriptionLabel"
  | "tags"
  | "tagsHint"
  | "tagsPlaceholder"
  | "statusTitle"
  | "statusLive"
  | "statusDraft"
  | "statusNew"
  | "livePreviewHint"
  | "fileTitle"
  | "fileDescription"
  | "duplicate"
  | "dangerTitle"
  | "dangerDescription"
  | "versionTitle"
  | "versionDescription"
  | "versionNew"
  | "currentVersion"
  | "releaseTitle"
  | "bumpLabel"
  | "bumpPatch"
  | "bumpMinor"
  | "bumpMajor"
  | "releaseNotes"
  | "releaseNotesPlaceholder"
  | "releaseHint"
  | "historyTitle"
  | "historyCreated"
  | "bumpCustom"
  | "customVersion"
  | "customVersionHint"
  | "currentBadge";

/** Editor → General: the theme's own details (name, description, tags,
 * status) and its file / delete actions. Design values live in the other
 * sections; saving stays in the bar above every section. */
function GeneralSection({
  isNew,
  isLive,
  disabled,
  name,
  onName,
  description,
  onDescription,
  tags,
  onTags,
  version,
  changelog,
  releaseBump,
  onReleaseBump,
  releaseNotes,
  onReleaseNotes,
  customVersion,
  onCustomVersion,
  onRelease,
  releasing,
  livePreview,
  onLivePreview,
  defaultColorMode,
  onDefaultColorMode,
  onExport,
  onImport,
  duplicateFrom,
  onDelete,
  deleting,
}: {
  isNew: boolean;
  isLive: boolean;
  disabled: boolean;
  name: string;
  onName: (v: string) => void;
  description: string;
  onDescription: (v: string) => void;
  tags: string[];
  onTags: (v: string[]) => void;
  /** Null for a theme that isn't saved yet. */
  version: string | null;
  changelog: ChangelogEntry[];
  releaseBump: ReleaseKind;
  onReleaseBump: (v: ReleaseKind) => void;
  releaseNotes: string;
  onReleaseNotes: (v: string) => void;
  customVersion: string;
  onCustomVersion: (v: string) => void;
  /** Save now with this release (keeps the live status as is). */
  onRelease: () => void;
  releasing: boolean;
  livePreview: boolean;
  onLivePreview: (v: boolean) => void;
  defaultColorMode: string;
  onDefaultColorMode: (v: string) => void;
  onExport: () => void;
  onImport: (file: File) => void;
  duplicateFrom: string | null;
  onDelete: () => void;
  deleting: boolean;
}) {
  const { t, i18n } = useTranslation(["settings", "common"]);
  const G = (k: GeneralKey) => t(`themes.design.general.${k}`);
  const bumpLabel: Record<ReleaseKind, GeneralKey> = {
    patch: "bumpPatch",
    minor: "bumpMinor",
    major: "bumpMajor",
    custom: "bumpCustom",
  };
  const customValid = isSemver(customVersion);
  // No next version while a custom one is still being typed.
  const nextVersion =
    version && (releaseBump !== "custom" || customValid)
      ? releaseVersion(version, { bump: releaseBump, version: customVersion })
      : null;
  const canRelease =
    !disabled &&
    !releasing &&
    releaseNotes.trim() !== "" &&
    (releaseBump !== "custom" || customValid);
  const formatDate = (iso: string) => {
    const d = new Date(iso);
    return Number.isNaN(d.getTime())
      ? iso
      : d.toLocaleDateString(i18n.language, { year: "numeric", month: "short", day: "numeric" });
  };
  const importRef = useRef<HTMLInputElement>(null);
  const [tagDraft, setTagDraft] = useState("");
  const addTag = () => {
    const v = tagDraft.trim().slice(0, 32);
    setTagDraft("");
    if (!v || tags.length >= 12 || tags.some((x) => x.toLowerCase() === v.toLowerCase())) return;
    onTags([...tags, v]);
  };
  return (
    <>
      <Card>
        <CardHeader>
          <CardTitle>{G("title")}</CardTitle>
          <CardDescription>{G("description")}</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <Field label={G("name")}>
            <Input
              value={name}
              onChange={(e) => onName(e.target.value)}
              placeholder={t("themes.editor.namePlaceholder")}
              maxLength={80}
              disabled={disabled}
            />
          </Field>
          <Field label={G("descriptionLabel")}>
            <Textarea
              value={description}
              onChange={(e) => onDescription(e.target.value)}
              placeholder={t("themes.editor.descriptionPlaceholder")}
              rows={3}
              maxLength={2000}
              disabled={disabled}
            />
          </Field>
          {/* Not a <label>: it would forward clicks to the first remove button. */}
          <div className="space-y-1.5">
            <span id="theme-tags-label" className="text-xs font-medium text-muted-foreground">
              {G("tags")}
            </span>
            <div className="flex min-h-10 flex-wrap items-center gap-1.5 rounded-control border px-2 py-1.5">
              {tags.map((tag) => (
                <Badge key={tag} variant="secondary" className="gap-1 pr-1">
                  {tag}
                  <button
                    type="button"
                    className="rounded-full p-0.5 hover:bg-muted"
                    aria-label={t("themes.design.general.removeTag", { tag })}
                    onClick={() => onTags(tags.filter((x) => x !== tag))}
                    disabled={disabled}
                  >
                    <X className="size-3" />
                  </button>
                </Badge>
              ))}
              <input
                value={tagDraft}
                onChange={(e) => setTagDraft(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === ",") {
                    e.preventDefault();
                    addTag();
                  } else if (e.key === "Backspace" && !tagDraft && tags.length) {
                    onTags(tags.slice(0, -1));
                  }
                }}
                onBlur={addTag}
                placeholder={tags.length >= 12 ? "" : G("tagsPlaceholder")}
                disabled={disabled || tags.length >= 12}
                aria-labelledby="theme-tags-label"
                className="min-w-24 flex-1 bg-transparent text-sm outline-none"
              />
            </div>
            <p className="text-xs text-muted-foreground">{G("tagsHint")}</p>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <div className="flex items-center justify-between gap-3">
            <CardTitle>{G("versionTitle")}</CardTitle>
            {version && (
              <Badge variant="outline" className="font-mono" title={G("currentVersion")}>
                v{version}
              </Badge>
            )}
          </div>
          <CardDescription>{version ? G("versionDescription") : G("versionNew")}</CardDescription>
        </CardHeader>
        {version && (
          <CardContent className="space-y-5">
            <div className="space-y-3 rounded-control border p-3">
              <p className="text-sm font-medium">{G("releaseTitle")}</p>
              <Field label={G("bumpLabel")}>
                <Select
                  value={releaseBump}
                  onValueChange={(v) => onReleaseBump(v as ReleaseKind)}
                  disabled={disabled}
                >
                  <SelectTrigger className="sm:w-72 normal-case">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {(["patch", "minor", "major"] as const).map((b) => (
                      <SelectItem key={b} value={b} className="normal-case">
                        {`${G(bumpLabel[b])} · v${version} → v${bumpVersion(version, b)}`}
                      </SelectItem>
                    ))}
                    <SelectItem value="custom" className="normal-case">
                      {G("bumpCustom")}
                    </SelectItem>
                  </SelectContent>
                </Select>
              </Field>
              {releaseBump === "custom" && (
                <Field label={G("customVersion")}>
                  <Input
                    value={customVersion}
                    onChange={(e) => onCustomVersion(e.target.value)}
                    placeholder={bumpVersion(version, "minor")}
                    className="font-mono sm:w-40"
                    maxLength={20}
                    disabled={disabled}
                    aria-invalid={customVersion !== "" && !customValid}
                  />
                  <p
                    className={cn(
                      "text-xs",
                      customVersion !== "" && !customValid
                        ? "text-destructive"
                        : "text-muted-foreground",
                    )}
                  >
                    {G("customVersionHint")}
                  </p>
                </Field>
              )}
              <Field label={G("releaseNotes")}>
                <Textarea
                  value={releaseNotes}
                  onChange={(e) => onReleaseNotes(e.target.value)}
                  placeholder={G("releaseNotesPlaceholder")}
                  rows={2}
                  maxLength={MAX_RELEASE_NOTES}
                  disabled={disabled}
                />
              </Field>
              <div className="flex flex-wrap items-center justify-between gap-3">
                <p className="text-xs text-muted-foreground">
                  {!releaseNotes.trim()
                    ? G("releaseHint")
                    : nextVersion
                      ? t("themes.design.general.releaseNext", { version: nextVersion })
                      : G("customVersionHint")}
                </p>
                <Button type="button" size="sm" onClick={onRelease} disabled={!canRelease}>
                  {releasing ? (
                    <Loader2 className="size-4 mr-1.5 animate-spin" />
                  ) : (
                    <Rocket className="size-4 mr-1.5" />
                  )}
                  {nextVersion
                    ? t("themes.design.general.releaseButton", { version: nextVersion })
                    : G("releaseTitle")}
                </Button>
              </div>
            </div>

            <div className="space-y-2">
              <p className="flex items-center gap-1.5 text-sm font-medium">
                <History className="size-4" />
                {G("historyTitle")}
              </p>
              <ol className="space-y-3 border-l pl-4">
                {changelog.map((entry, i) => (
                  <li key={entry.version + entry.date + i} className="relative">
                    <span
                      className={
                        "absolute -left-[21px] top-1.5 size-2.5 rounded-full border-2 border-background " +
                        (i === 0 ? "bg-primary" : "bg-muted-foreground/40")
                      }
                      aria-hidden
                    />
                    <div className="flex flex-wrap items-baseline gap-x-2">
                      <span className="font-mono text-sm font-medium">v{entry.version}</span>
                      {i === 0 && (
                        <Badge variant="secondary" className="h-5 px-1.5 text-[10px]">
                          {G("currentBadge")}
                        </Badge>
                      )}
                      <span className="text-xs text-muted-foreground">
                        {formatDate(entry.date)}
                      </span>
                    </div>
                    <p className="whitespace-pre-line text-sm text-muted-foreground">
                      {entry.notes ?? G("historyCreated")}
                    </p>
                  </li>
                ))}
                {changelog.length === 0 && (
                  <li className="text-sm text-muted-foreground">
                    v{version} · {G("historyCreated")}
                  </li>
                )}
              </ol>
            </div>
          </CardContent>
        )}
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>{G("statusTitle")}</CardTitle>
          <CardDescription>
            {isNew ? G("statusNew") : isLive ? G("statusLive") : G("statusDraft")}
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <label className="flex items-start gap-3">
            <Switch checked={livePreview} onCheckedChange={onLivePreview} />
            <span>
              <span className="block text-sm font-medium">{t("themes.editor.livePreview")}</span>
              <span className="block text-xs text-muted-foreground">{G("livePreviewHint")}</span>
            </span>
          </label>
          <Field label={t("themes.modes.defaultColorMode")}>
            <Select value={defaultColorMode} onValueChange={onDefaultColorMode} disabled={disabled}>
              <SelectTrigger className="w-56">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="light">{t("common:theme.light")}</SelectItem>
                <SelectItem value="dark">{t("common:theme.dark")}</SelectItem>
                <SelectItem value="system">{t("themes.modes.followSystem")}</SelectItem>
              </SelectContent>
            </Select>
          </Field>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>{G("fileTitle")}</CardTitle>
          <CardDescription>{G("fileDescription")}</CardDescription>
        </CardHeader>
        <CardContent className="flex flex-wrap gap-2">
          <Button variant="outline" size="sm" onClick={onExport} disabled={disabled}>
            <Download className="size-4 mr-1.5" />
            {t("themes.design.io.export")}
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={() => importRef.current?.click()}
            disabled={disabled}
          >
            <Upload className="size-4 mr-1.5" />
            {t("themes.design.io.import")}
          </Button>
          <input
            ref={importRef}
            type="file"
            accept="application/json,.json"
            className="hidden"
            onChange={(e) => {
              const file = e.target.files?.[0];
              e.target.value = "";
              if (file) onImport(file);
            }}
          />
          {duplicateFrom && (
            <Button variant="outline" size="sm" asChild>
              <Link
                to="/settings/themes/$themeId"
                params={{ themeId: "new" }}
                search={{ from: duplicateFrom }}
              >
                <Copy className="size-4 mr-1.5" />
                {G("duplicate")}
              </Link>
            </Button>
          )}
        </CardContent>
      </Card>

      {!isNew && (
        <Card className="border-destructive/40">
          <CardHeader>
            <CardTitle>{G("dangerTitle")}</CardTitle>
            <CardDescription>{G("dangerDescription")}</CardDescription>
          </CardHeader>
          <CardContent>
            <Button
              variant="destructive"
              size="sm"
              onClick={onDelete}
              disabled={disabled || deleting}
            >
              {deleting ? (
                <Loader2 className="size-4 mr-1.5 animate-spin" />
              ) : (
                <Trash2 className="size-4 mr-1.5" />
              )}
              {t("themes.actions.deleteTitle")}
            </Button>
          </CardContent>
        </Card>
      )}
    </>
  );
}

export function IdentitySection({
  form,
  set,
  brandScope,
}: SectionProps & { brandScope: BrandingScope }) {
  const { t } = useTranslation("settings");
  return (
    <>
      <Card>
        <CardHeader>
          <CardTitle>{t("themes.identity.title")}</CardTitle>
          <CardDescription>{t("themes.identity.description")}</CardDescription>
        </CardHeader>
        <CardContent className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <Field label={t("themes.identity.brandName")}>
            <Input
              value={str(form.brand_name)}
              onChange={(e) => set("brand_name", e.target.value)}
              placeholder={t("themes.identity.brandNamePlaceholder")}
            />
          </Field>
          <Field label={t("themes.identity.supportEmail")}>
            <Input
              value={str(form.support_email)}
              onChange={(e) => set("support_email", e.target.value)}
              placeholder="help@acme.com"
            />
          </Field>
          <ImageDropUpload
            label={t("themes.identity.logoLight")}
            value={str(form.logo_url)}
            onChange={(v) => set("logo_url", v)}
            scope={brandScope}
            slot="logo-light"
          />
          <ImageDropUpload
            label={t("themes.identity.logoDark")}
            value={str(form.logo_dark_url)}
            onChange={(v) => set("logo_dark_url", v)}
            scope={brandScope}
            slot="logo-dark"
            dark
          />
          <ImageDropUpload
            label={t("themes.identity.favicon")}
            value={str(form.favicon_url)}
            onChange={(v) => set("favicon_url", v)}
            scope={brandScope}
            slot="favicon"
            hint={t("themes.identity.faviconHint")}
          />
          <Field label={t("themes.identity.supportUrl")}>
            <Input
              value={str(form.support_url)}
              onChange={(e) => set("support_url", e.target.value)}
              placeholder="https://acme.com/help"
            />
          </Field>
          <Field label={t("themes.identity.metaTitle")} className="md:col-span-2">
            <Input
              value={str(form.meta_title)}
              onChange={(e) => set("meta_title", e.target.value)}
              placeholder={t("themes.identity.metaTitlePlaceholder")}
            />
          </Field>
          {/* PARKED with Custom Domain: meta description is only served on a
              workspace's own hostname (search engines never see signed-in pages).
          <Field label={t("themes.identity.metaDescription")} className="md:col-span-2">
            <Textarea
              rows={2}
              value={str(form.meta_description)}
              onChange={(e) => set("meta_description", e.target.value)}
            />
          </Field> */}
        </CardContent>
      </Card>
      <Card>
        <CardHeader>
          <CardTitle>{t("themes.socialHandles.title")}</CardTitle>
          <CardDescription>{t("themes.socialHandles.description")}</CardDescription>
        </CardHeader>
        <CardContent className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <Field label="X (Twitter)">
            <Input value={str(form.social_x)} onChange={(e) => set("social_x", e.target.value)} />
          </Field>
          <Field label="Instagram">
            <Input
              value={str(form.social_instagram)}
              onChange={(e) => set("social_instagram", e.target.value)}
            />
          </Field>
          <Field label={t("themes.socialHandles.facebookPage")}>
            <Input
              value={str(form.social_facebook)}
              onChange={(e) => set("social_facebook", e.target.value)}
            />
          </Field>
          <Field label="TikTok">
            <Input
              value={str(form.social_tiktok)}
              onChange={(e) => set("social_tiktok", e.target.value)}
            />
          </Field>
          <Field label="Threads">
            <Input
              value={str(form.social_threads)}
              onChange={(e) => set("social_threads", e.target.value)}
            />
          </Field>
          <Field label="YouTube">
            <Input
              value={str(form.social_youtube)}
              onChange={(e) => set("social_youtube", e.target.value)}
            />
          </Field>
          <Field label="LinkedIn">
            <Input
              value={str(form.social_linkedin)}
              onChange={(e) => set("social_linkedin", e.target.value)}
            />
          </Field>
          <Field label={t("themes.socialHandles.website")}>
            <Input
              value={str(form.social_website)}
              onChange={(e) => set("social_website", e.target.value)}
            />
          </Field>
        </CardContent>
      </Card>
    </>
  );
}

/** PARKED with Custom Domain — see the Brand page. */
export function LoginSection({ form, set }: SectionProps) {
  const { t } = useTranslation("settings");
  return (
    <>
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <LogIn className="size-4" />
            {t("themes.login.title")}
          </CardTitle>
        </CardHeader>
        <CardContent className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <Field label={t("themes.login.layoutLabel")}>
            <Select
              value={str(form.login_layout) || "centered"}
              onValueChange={(v) => set("login_layout", v)}
            >
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="centered">{t("themes.login.layouts.centered")}</SelectItem>
                <SelectItem value="split">{t("themes.login.layouts.split")}</SelectItem>
                <SelectItem value="minimal">{t("themes.login.layouts.minimal")}</SelectItem>
              </SelectContent>
            </Select>
          </Field>
          <Field label={t("themes.login.backgroundUrl")}>
            <Input
              value={str(form.login_background_url)}
              onChange={(e) => set("login_background_url", e.target.value)}
            />
          </Field>
          <Field label={t("themes.login.headline")} className="md:col-span-2">
            <Input
              value={str(form.login_headline)}
              onChange={(e) => set("login_headline", e.target.value)}
              placeholder={t("themes.login.headlinePlaceholder")}
            />
          </Field>
          <Field label={t("themes.login.subheadline")} className="md:col-span-2">
            <Textarea
              rows={2}
              value={str(form.login_subheadline)}
              onChange={(e) => set("login_subheadline", e.target.value)}
            />
          </Field>
        </CardContent>
      </Card>
      <Card>
        <CardHeader>
          <CardTitle>{t("themes.loader.title")}</CardTitle>
        </CardHeader>
        <CardContent className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <Field label={t("themes.loader.styleLabel")}>
            <Select
              value={str(form.loader_style) || "spinner"}
              onValueChange={(v) => set("loader_style", v)}
            >
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="spinner">{t("themes.loader.styles.spinner")}</SelectItem>
                <SelectItem value="dots">{t("themes.loader.styles.dots")}</SelectItem>
                <SelectItem value="bar">{t("themes.loader.styles.bar")}</SelectItem>
                <SelectItem value="logo">{t("themes.loader.styles.logo")}</SelectItem>
                <SelectItem value="custom">{t("themes.loader.styles.custom")}</SelectItem>
              </SelectContent>
            </Select>
          </Field>
          <Field label={t("themes.loader.imageUrl")}>
            <Input
              value={str(form.loader_url)}
              onChange={(e) => set("loader_url", e.target.value)}
            />
          </Field>
        </CardContent>
      </Card>
    </>
  );
}

export function EmailSection({
  form,
  set,
  brandScope,
}: SectionProps & { brandScope: BrandingScope }) {
  const { t } = useTranslation("settings");
  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Mail className="size-4" />
          {t("themes.email.title")}
        </CardTitle>
        <CardDescription>{t("themes.email.description")}</CardDescription>
      </CardHeader>
      <CardContent className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <Field label={t("themes.email.fromName")}>
          <Input
            value={str(form.email_from_name)}
            onChange={(e) => set("email_from_name", e.target.value)}
            placeholder={t("themes.email.fromNamePlaceholder")}
          />
        </Field>
        <ImageDropUpload
          label={t("themes.email.emailLogo")}
          value={str(form.email_logo_url)}
          onChange={(v) => set("email_logo_url", v)}
          scope={brandScope}
          slot="email-logo"
        />
        <ColorField
          label={t("themes.email.primaryColor")}
          value={str(form.email_primary_color)}
          onChange={(v) => set("email_primary_color", v)}
        />
        <ColorField
          label={t("themes.email.headerColor")}
          value={str(form.email_header_color)}
          onChange={(v) => set("email_header_color", v)}
        />
        <Field label={t("themes.email.footerLabel")} className="md:col-span-2">
          <Textarea
            rows={4}
            value={str(form.custom_email_footer)}
            onChange={(e) => set("custom_email_footer", e.target.value)}
          />
        </Field>
      </CardContent>
    </Card>
  );
}
