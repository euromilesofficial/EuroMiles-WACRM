import { NODE_DEF_BY_TYPE, TEMPLATES, type ChatbotFlowTemplate } from "@/lib/chatbots/flow-types";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { ArrowRight, Sparkles } from "lucide-react";
import { cn } from "@/lib/utils";
import { useTranslation } from "react-i18next";

export function ChatbotTemplatesDialog({
  open,
  onOpenChange,
  onPick,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  onPick: (t: ChatbotFlowTemplate) => void;
}) {
  const { t: tx } = useTranslation("chatbots");
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-3xl">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <span className="h-7 w-7 rounded-[9px] bg-[var(--brand-soft)] text-brand grid place-items-center shrink-0">
              <Sparkles className="w-4 h-4" />
            </span>
            {tx("chatbotTemplatesDialog.templates")}
          </DialogTitle>
          <DialogDescription>{tx("chatbotTemplatesDialog.startFromAPreBuilt")}</DialogDescription>
        </DialogHeader>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 pt-1">
          {TEMPLATES.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => onPick(t)}
              className={cn(
                "text-left rounded-[14px] border border-[var(--hairline)] bg-[var(--bg-layer-1)]/60 p-4",
                "hover:bg-background hover:border-[var(--brand-primary)]/55 hover:shadow-md transition-all group flex flex-col",
              )}
            >
              <div className="font-semibold text-base text-foreground group-hover:text-brand transition-colors">
                {t.name}
              </div>
              <div className="text-xs text-muted-foreground mt-1 line-clamp-2 flex-1">
                {t.description}
              </div>
              <div className="mt-3 flex flex-wrap items-center gap-1">
                {t.flow.nodes.slice(0, 4).map((node, i) => {
                  const def = NODE_DEF_BY_TYPE[node.type];
                  return (
                    <span
                      key={node.id}
                      className="inline-flex items-center gap-1 text-[10.5px] font-medium text-muted-foreground"
                    >
                      {i > 0 && <ArrowRight className="w-2.5 h-2.5 opacity-50" />}
                      <span className="rounded-md bg-[var(--bg-layer-2)] px-1.5 py-0.5">
                        {def?.label ?? node.type}
                      </span>
                    </span>
                  );
                })}
                {t.flow.nodes.length > 4 && (
                  <span className="text-[10.5px] text-muted-foreground">
                    +{t.flow.nodes.length - 4}
                  </span>
                )}
              </div>
              <div className="mt-3 pt-2 border-t border-[var(--hairline)] text-[11px] uppercase text-muted-foreground">
                {tx("chatbotTemplatesDialog.nodesConnections", {
                  length: t.flow.nodes.length,
                  length2: t.flow.edges.length,
                })}
              </div>
            </button>
          ))}
        </div>
      </DialogContent>
    </Dialog>
  );
}
