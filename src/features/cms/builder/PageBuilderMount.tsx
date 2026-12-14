/**
 * Mounts the real, prebuilt Mailpurse page-builder React app (PageBuilderApp,
 * page-builder.jsx — all 113 original files, unmodified apart from the one
 * export added to page-builder.jsx) as idiomatic JSX, wired to this repo's
 * real endpoints. This is NOT a rebuilt editor UI — same widget palette,
 * same inspectors, same drag/drop canvas Mailpurse shipped, converted tech
 * stack only: DOM-attribute/hidden-input wiring (main/init.js, built for a
 * Blade host page) replaced with real React props/callbacks.
 */
import { useCallback, useRef } from "react";
// @ts-expect-error -- page-builder.jsx is untyped JS, ported as-is from Mailpurse.
import { PageBuilderApp } from "./page-builder.jsx";
import type { BuilderDocument } from "./schema";
import { useMenusForEditor } from "../hooks/use-cms";

export interface PageBuilderMountProps {
  initialData: BuilderDocument;
  onChange: (doc: BuilderDocument) => void;
  mode?: "page" | "email" | "form";
  workspaceId: string;
  accessToken: string;
  pageTitle?: string;
  /** cms_pages.id — keys AI chat history (cms_ai_builder_messages). Omit for surfaces with no real page row yet (e.g. a template being authored). */
  pageId?: string;
}

/** Builds the real AI-builder endpoint URLs useAiBuilder.js expects, pointed at the real backend (routes/api/cms/builder-ai-message.ts). */
function buildAiUrls(pageId?: string) {
  return {
    aiMessageUrl: "/api/cms/builder-ai-message",
    // aiModelsUrl previously pointed at the SAME endpoint, which only exports a
    // POST handler — a GET to it would 404/405 on every mount (final audit,
    // round 4). The route doesn't expose a model-list GET variant, so leave
    // this unset: useAiBuilder.js's own MODEL_OPTIONS fallback list covers it.
    aiModelsUrl: "",
    // Chat-history persistence (AiBuilderMessage) — keyed per page, so only
    // wire it up when this mount actually has a real page id.
    aiMessagesUrl: pageId ? `/api/cms/builder-ai-messages?pageId=${pageId}` : "",
    aiUrl: "", // legacy screenshot fallback intentionally not ported, see §5
  };
}

export function PageBuilderMount({ initialData, onChange, mode = "page", workspaceId, accessToken, pageTitle, pageId }: PageBuilderMountProps) {
  // navMenus has no fetch of its own inside page-builder.jsx — it was
  // hardcoded to [] here, so the nav_menu widget's "— Select a menu —"
  // dropdown had nothing to show even when cms_menus had real rows
  // (final audit, round 5).
  const { data: navMenus } = useMenusForEditor(workspaceId);
  const latestDoc = useRef(initialData);
  const handleChange = useCallback(
    (doc: BuilderDocument) => {
      latestDoc.current = doc;
      onChange(doc);
    },
    [onChange],
  );

  const { aiMessageUrl, aiModelsUrl, aiMessagesUrl, aiUrl } = buildAiUrls(pageId);

  return (
    <PageBuilderApp
      initialData={initialData}
      onChange={handleChange}
      mode={mode}
      pageTitle={pageTitle ?? ""}
      // imageUploadControl.jsx's uploadImageFile() takes this prop and passes
      // it straight through as uploadCmsImage()'s workspaceId arg (see that
      // file's own comment) — it was hardcoded to "" here, so every upload
      // from inside the builder's own canvas (not the entry editor) silently
      // failed or mis-filed (final audit, round 4).
      uploadUrl={workspaceId}
      aiUrl={aiUrl}
      aiMessageUrl={aiMessageUrl}
      aiModelsUrl={aiModelsUrl}
      aiMessagesUrl={aiMessagesUrl}
      pageId={pageId ?? ""}
      accessToken={accessToken}
      aiEnabled
      deliveryServers={[]}
      embedMode
      templatesApi={null} // Mailpurse's own gallery is vendor-locked (docs/cms/MAILPURSE_CMS_CATALOG.md §3) — use the Templates screen instead
      megaMenus={[]}
      navMenus={navMenus ?? []}
      lists={[]}
      workspaceId={workspaceId}
    />
  );
}
