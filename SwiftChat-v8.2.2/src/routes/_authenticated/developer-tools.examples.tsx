import { BRAND_NAME } from "@/lib/branding/brand";
import { createFileRoute } from "@tanstack/react-router";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Copy, Code2 } from "lucide-react";
import { toast } from "sonner";
import { CODE_EXAMPLES } from "@/lib/dev-tools/templates";
import { useTranslation } from "react-i18next";

export const Route = createFileRoute("/_authenticated/developer-tools/examples")({
  staticData: { breadcrumb: "Code Examples" },
  head: () => ({ meta: [{ title: `Code Examples — ${BRAND_NAME} Developer Tools` }] }),
  component: ExamplesPage,
});

function ExamplesPage() {
  const { t } = useTranslation("developer");
  return (
    <div className="space-y-4">
      <header>
        <div className="flex items-center gap-2">
          <div className="w-9 h-9 bg-(--brand-soft) text-accent grid place-items-center">
            <Code2 className="w-4 h-4" aria-hidden />
          </div>
          <h2 className="font-display text-xl font-semibold">{t("examplesPage.codeExamples")}</h2>
        </div>
        <p className="text-base text-muted-foreground mt-1">
          {t("examplesPage.copyPasteSnippetsForEvery")}
        </p>
      </header>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        {CODE_EXAMPLES.map((ex) => (
          <Card key={ex.title}>
            <CardHeader className="flex flex-row items-start justify-between space-y-0 gap-2">
              <div className="min-w-0">
                <CardTitle className="text-base">{ex.title}</CardTitle>
                <p className="text-xs text-muted-foreground mt-0.5">{ex.description}</p>
              </div>
              <Button
                size="sm"
                variant="ghost"
                onClick={() => {
                  navigator.clipboard.writeText(ex.code);
                  toast.success(t("examplesPage.toastCopied"));
                }}
              >
                <Copy className="w-3.5 h-3.5" />
              </Button>
            </CardHeader>
            <CardContent>
              <pre className=" layer-2 font-mono text-xs leading-relaxed overflow-x-auto">
                {ex.code}
              </pre>
            </CardContent>
          </Card>
        ))}
      </div>
    </div>
  );
}
