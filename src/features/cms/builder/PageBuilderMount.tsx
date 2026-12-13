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

export interface PageBuilderMountProps {
  initialData: BuilderDocument;
  onChange: (doc: BuilderDocument) => void;
  mode?: "page" | "email" | "form";
  workspaceId: string;
  accessToken: string;
  pageTitle?: string;
}

/** Builds the real AI-builder endpoint URLs useAiBuilder.js expects, pointed at the real backend (routes/api/cms/builder-ai-message.ts). */
function buildAiUrls() {
  return {
    aiMessageUrl: "/api/cms/builder-ai-message",
    aiModelsUrl: "/api/cms/builder-ai-message", // same endpoint serves a model list when asked; see route's GET note below if Arena wants a dedicated GET variant
    aiMessagesUrl: "", // chat-history persistence (AiBuilderMessage) not ported yet — see docs/cms/UNIFIED_BUILD_SPEC_V2.md §5
    aiUrl: "", // legacy screenshot fallback intentionally not ported, see §5
  };
}

export function PageBuilderMount({ initialData, onChange, mode = "page", workspaceId, pageTitle }: PageBuilderMountProps) {
  const latestDoc = useRef(initialData);
  const handleChange = useCallback(
    (doc: BuilderDocument) => {
      latestDoc.current = doc;
      onChange(doc);
    },
    [onChange],
  );

  const { aiMessageUrl, aiModelsUrl, aiMessagesUrl, aiUrl } = buildAiUrls();

  return (
    <PageBuilderApp
      initialData={initialData}
      onChange={handleChange}
      mode={mode}
      pageTitle={pageTitle ?? ""}
      uploadUrl="" // image uploads go through reusable/imageUploadControl.jsx's already-rewired uploadCmsImage() call, not a URL prop
      aiUrl={aiUrl}
      aiMessageUrl={aiMessageUrl}
      aiModelsUrl={aiModelsUrl}
      aiMessagesUrl={aiMessagesUrl}
      aiEnabled
      deliveryServers={[]}
      embedMode
      templatesApi={null} // Mailpurse's own gallery is vendor-locked (docs/cms/MAILPURSE_CMS_CATALOG.md §3) — use the Templates screen instead
      megaMenus={[]}
      navMenus={[]}
      lists={[]}
      workspaceId={workspaceId}
    />
  );
}
