import { useTranslation } from "react-i18next";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { ACTION_TOOL_CATALOG } from "@/lib/ai/conversation/action-tools.catalog";
import { Badge } from "@/components/ui/badge";
import { ScrollArea } from "@/components/ui/scroll-area";
import { CheckCircle2, XCircle, Wrench } from "lucide-react";
import { useCurrentWorkspace } from "@/hooks/use-workspace";

function formatRelativeTime(iso: string, language: string, justNowLabel: string) {
  const diffSec = Math.round((new Date(iso).getTime() - Date.now()) / 1000);
  if (Math.abs(diffSec) < 30) return justNowLabel;
  const rtf = new Intl.RelativeTimeFormat(language || "en", { numeric: "auto" });
  const absMin = Math.round(Math.abs(diffSec) / 60);
  if (absMin < 60) return rtf.format(Math.round(diffSec / 60), "minute");
  const absHr = Math.round(absMin / 60);
  if (absHr < 24) return rtf.format(Math.round(diffSec / 3600), "hour");
  return rtf.format(Math.round(diffSec / 86400), "day");
}

type Row = {
  id: string;
  tool_name: string;
  success: boolean;
  error: string | null;
  duration_ms: number | null;
  created_at: string;
  input: unknown;
  output: unknown;
};

export function AIToolsPanel({ conversationId }: { conversationId?: string }) {
  const { t, i18n } = useTranslation(["settings", "common"]);
  const { active } = useCurrentWorkspace();
  const workspaceId = active?.id;

  const executions = useQuery({
    queryKey: ["ai_tool_executions", workspaceId, conversationId],
    enabled: !!workspaceId,
    queryFn: async (): Promise<Row[]> => {
      let q = supabase
        .from("ai_tool_executions" as never)
        .select("id,tool_name,success,error,duration_ms,created_at,input,output")
        .eq("workspace_id", workspaceId!)
        .order("created_at", { ascending: false })
        .limit(50);
      if (conversationId) q = q.eq("conversation_id", conversationId);
      const { data } = await q;
      return (data ?? []) as unknown as Row[];
    },
  });

  const grouped = ACTION_TOOL_CATALOG.reduce<
    Record<string, (typeof ACTION_TOOL_CATALOG)[number][]>
  >((acc, item) => {
    (acc[item.group] ??= []).push(item);
    return acc;
  }, {});

  return (
    <div className="flex h-full flex-col">
      <header className="px-4 py-3 border-b border-border flex items-center gap-2">
        <div className="h-8 w-8 rounded-control bg-primary/10 grid place-items-center">
          <Wrench className="h-4 w-4 text-primary" />
        </div>
        <div>
          <div className="text-base font-semibold leading-tight">
            {t("settings:ai.tools.title")}
          </div>
          <div className="text-xs text-muted-foreground">
            {t("settings:ai.tools.countAvailable", { count: ACTION_TOOL_CATALOG.length })}
          </div>
        </div>
      </header>

      <ScrollArea className="flex-1">
        <div className="p-3 space-y-4">
          <section className="space-y-2">
            <div className="font-medium text-muted-foreground uppercase text-[11px]">
              {t("settings:ai.tools.availableTools")}
            </div>
            <div className="space-y-3">
              {Object.entries(grouped).map(([group, tools]) => (
                <div key={group}>
                  <div className="text-xs font-semibold text-muted-foreground mb-1.5">{group}</div>
                  <div className="flex flex-wrap gap-1.5">
                    {tools.map((tool) => (
                      <Badge
                        key={tool.name}
                        variant="secondary"
                        className="text-xs font-normal"
                        title={tool.description}
                      >
                        {tool.label}
                      </Badge>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </section>

          <section className="space-y-2">
            <div className="font-medium text-muted-foreground uppercase text-[11px]">
              {t("settings:ai.tools.recentExecutions")}
            </div>
            {executions.isLoading ? (
              <div className="text-xs text-muted-foreground">{t("common:actions.loading")}</div>
            ) : (executions.data ?? []).length === 0 ? (
              <div className="text-xs text-muted-foreground">{t("settings:ai.tools.empty")}</div>
            ) : (
              <div className="space-y-1.5">
                {executions.data!.map((r) => (
                  <div
                    key={r.id}
                    className="border border-border rounded-control px-2.5 py-2 text-xs"
                  >
                    <div className="flex items-center gap-2">
                      {r.success ? (
                        <CheckCircle2 className="h-3.5 w-3.5 text-primary" />
                      ) : (
                        <XCircle className="h-3.5 w-3.5 text-destructive" />
                      )}
                      <span className="font-medium">{r.tool_name}</span>
                      <span className="ml-auto text-xs text-muted-foreground">
                        {formatRelativeTime(
                          r.created_at,
                          i18n.language,
                          t("settings:ai.tools.justNow"),
                        )}
                        {r.duration_ms != null ? ` · ${r.duration_ms}ms` : null}
                      </span>
                    </div>
                    {r.error ? (
                      <div className="mt-1 text-destructive text-xs">{r.error}</div>
                    ) : null}
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      </ScrollArea>
    </div>
  );
}
