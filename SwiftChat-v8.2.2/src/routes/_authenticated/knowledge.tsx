import { createFileRoute } from "@tanstack/react-router";
import { KnowledgeBase } from "@/components/app/knowledge/knowledge-base";
import { useCurrentWorkspace } from "@/hooks/use-workspace";
import { AppTopbar } from "@/components/app/app-topbar";
import { Loader2 } from "lucide-react";
import { useTranslation } from "react-i18next";

export const Route = createFileRoute("/_authenticated/knowledge")({
  head: () => ({
    meta: [
      { title: "Knowledge Base" },
      {
        name: "description",
        content:
          "AI-powered knowledge articles, FAQs, and training documents grounding your assistant.",
      },
    ],
  }),
  staticData: {
    breadcrumb: "Knowledge Base",
  },
  component: KnowledgePage,
  errorComponent: function RouteErrorComponent({ error }) {
    const { t } = useTranslation("features");
    return (
      <>
        <AppTopbar title={t("page.knowledgeBase")} />
        <div className="p-8 text-base text-destructive">
          {t("page.failedToLoadKnowledgeBase")} {(error as Error).message}
        </div>
      </>
    );
  },
  notFoundComponent: function RouteNotFoundComponent() {
    const { t } = useTranslation("features");
    return (
      <>
        <AppTopbar title={t("page.knowledgeBase")} />
        <div className="p-8 text-base text-muted-foreground">{t("page.notFound")}</div>
      </>
    );
  },
});

function KnowledgePage() {
  const { t } = useTranslation("features");
  const ws = useCurrentWorkspace();
  if (ws.isLoading) {
    return (
      <>
        <AppTopbar title={t("knowledgePage.knowledgeBase")} />
        <div className="flex h-full items-center justify-center p-12 text-muted-foreground">
          <Loader2 className="h-5 w-5 animate-spin" />
        </div>
      </>
    );
  }
  if (!ws.data) {
    return (
      <>
        <AppTopbar title={t("knowledgePage.knowledgeBase")} />
        <div className="p-8 text-base text-muted-foreground">
          {t("knowledgePage.createOrSelectAWorkspace")}
        </div>
      </>
    );
  }
  return (
    <>
      <AppTopbar
        title={t("knowledgePage.knowledgeBase")}
        subtitle={t("knowledgePage.articlesFaqsAndTrainingDocuments")}
      />
      <div className="h-full p-6 space-y-6 max-w-7xl w-full min-w-0 mx-auto">
        <KnowledgeBase workspaceId={ws.data.id} />
      </div>
    </>
  );
}
