import { createFileRoute } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { listTemplates, useTemplate } from "@/lib/satisfaction/satisfaction.functions";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { toast } from "sonner";
import { useNavigate } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";

export const Route = createFileRoute("/_authenticated/satisfaction/templates")({
  component: TemplatesPage,
});

type Tpl = {
  id: string;
  name: string;
  description: string | null;
  survey_type: string;
  category: string | null;
  icon: string | null;
  is_system: boolean;
  usage_count: number;
};

function TemplatesPage() {
  const { t: tx } = useTranslation("helpdesk");
  const listFn = useServerFn(listTemplates);
  const useFn = useServerFn(useTemplate);
  const navigate = useNavigate();
  const qc = useQueryClient();
  const { data = [] } = useQuery({ queryKey: ["satisfaction-templates"], queryFn: () => listFn() });
  const use = useMutation({
    mutationFn: (id: string) => useFn({ data: { template_id: id } }),
    onSuccess: () => {
      toast.success(tx("templatesPage.toastSurveyCreatedFromTemplate"));
      qc.invalidateQueries({ queryKey: ["satisfaction-surveys"] });
      navigate({ to: "/satisfaction" });
    },
    onError: (e: Error) => toast.error(e.message),
  });
  const list = data as unknown as Tpl[];

  return (
    <div className="space-y-4">
      <div>
        <h2 className="text-lg font-semibold">{tx("templatesPage.surveyTemplates")}</h2>
        <p className="text-base text-muted-foreground">
          {tx("templatesPage.startFromABattleTested")}
        </p>
      </div>
      <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-3">
        {list.map((t) => (
          <Card key={t.id}>
            <CardHeader className="pb-2">
              <CardTitle className="text-base flex items-center gap-2">
                {t.name}
                <Badge variant="outline" className="uppercase text-[11px]">
                  {t.survey_type}
                </Badge>
                {t.is_system && (
                  <Badge variant="secondary" className="text-xs">
                    {tx("templatesPage.system")}
                  </Badge>
                )}
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              <p className="text-base text-muted-foreground">{t.description}</p>
              <div className="flex items-center justify-between">
                {t.category && (
                  <Badge variant="outline" className="text-xs">
                    {t.category}
                  </Badge>
                )}
                <span className="text-xs text-muted-foreground">
                  {tx("templatesPage.used", { usage_count: t.usage_count })}
                </span>
              </div>
              <Button size="sm" className="w-full" onClick={() => use.mutate(t.id)}>
                {tx("templatesPage.useTemplate")}
              </Button>
            </CardContent>
          </Card>
        ))}
      </div>
    </div>
  );
}
