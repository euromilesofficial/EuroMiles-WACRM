import { createFileRoute } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import { CustomizationPage } from "@/components/settings/customization-page";
import {
  isDesignSectionKey,
  isEditorMode,
  type DesignSectionKey,
  type EditorMode,
} from "@/lib/themes/editor-step";
import { ThemeEditor } from "./settings.themes";

type ThemeEditorSearch = {
  from?: string;
  section?: DesignSectionKey;
  mode?: EditorMode;
};

/** Theme editor: /settings/themes/<id>, or /settings/themes/new[?from=<id>|default]. */
export const Route = createFileRoute("/_authenticated/settings/themes_/$themeId")({
  validateSearch: (search: Record<string, unknown>): ThemeEditorSearch => {
    const out: ThemeEditorSearch = {};
    if (typeof search.from === "string" && search.from) out.from = search.from;
    if (isDesignSectionKey(search.section)) out.section = search.section;
    if (isEditorMode(search.mode)) out.mode = search.mode;
    return out;
  },
  staticData: { breadcrumb: "Edit theme" },
  head: () => ({ meta: [{ title: "Edit theme — Settings" }] }),
  component: ThemeEditorPage,
});

function ThemeEditorPage() {
  const { t } = useTranslation("settings");
  const { themeId } = Route.useParams();
  const { from, section, mode } = Route.useSearch();
  return (
    <CustomizationPage
      title={t("settings:themes.themesPage.title")}
      subtitle={t("settings:themes.themesPage.subtitle")}
    >
      <ThemeEditor
        key={`${themeId}:${from ?? ""}`}
        themeId={themeId}
        from={from}
        initialSection={section}
        initialMode={mode}
      />
    </CustomizationPage>
  );
}
