import * as React from "react";
import * as Icons from "lucide-react";
import { WORKFLOW_TEMPLATES, type WorkflowTemplate } from "@/lib/workflows/templates";
import { ScrollArea } from "@/components/ui/scroll-area";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { FilterChip } from "@/components/ui/filter-chip";
import { SearchBox } from "@/shared/components/search-box";
import { useTranslation } from "react-i18next";

export function TemplateGallery({
  open,
  onClose,
  onApply,
}: {
  open: boolean;
  onClose: () => void;
  onApply: (tpl: WorkflowTemplate) => void;
}) {
  const { t } = useTranslation("automations");
  const tx = React.useCallback(
    (key: string, opts?: Record<string, unknown>) =>
      (t as unknown as (k: string, o?: Record<string, unknown>) => string)(key, opts),
    [t],
  );
  const [q, setQ] = React.useState("");
  const [category, setCategory] = React.useState<string>("all");

  React.useEffect(() => {
    if (!open) {
      setQ("");
      setCategory("all");
    }
  }, [open]);

  const categories = React.useMemo(
    () => Array.from(new Set(WORKFLOW_TEMPLATES.map((tpl) => tpl.category))),
    [],
  );

  const filtered = React.useMemo(() => {
    const needle = q.trim().toLowerCase();
    return WORKFLOW_TEMPLATES.filter((tpl) => {
      if (category !== "all" && tpl.category !== category) return false;
      if (!needle) return true;
      return (
        tpl.name.toLowerCase().includes(needle) ||
        tpl.description.toLowerCase().includes(needle) ||
        tpl.category.toLowerCase().includes(needle)
      );
    });
  }, [q, category]);

  return (
    <Dialog
      open={open}
      onOpenChange={(o) => {
        if (!o) onClose();
      }}
    >
      <DialogContent className="max-w-3xl">
        <DialogHeader>
          <DialogTitle>{t("templateGallery.workflowTemplates")}</DialogTitle>
          <DialogDescription>{t("templateGallery.startFromAProvenPattern")}</DialogDescription>
        </DialogHeader>

        <div className="space-y-3 pb-3 border-b border-[var(--hairline)]">
          <SearchBox
            size="sm"
            value={q}
            onValueChange={setQ}
            placeholder={tx("newFlowDialog.searchTemplates")}
            className="w-full"
          />
          <div className="flex flex-wrap items-center gap-1.5">
            <FilterChip
              active={category === "all"}
              onClick={() => setCategory("all")}
              className="h-7 px-2.5 text-[11.5px]"
            >
              {t("nodePalette.kindAll")}
            </FilterChip>
            {categories.map((cat) => (
              <FilterChip
                key={cat}
                active={category === cat}
                onClick={() => setCategory(cat)}
                className="h-7 px-2.5 text-[11.5px]"
              >
                {cat}
              </FilterChip>
            ))}
          </div>
        </div>

        <ScrollArea
          type="hover"
          className="-mx-1"
          viewportClassName="max-h-[min(480px,54dvh)] [&>div]:!block"
        >
          <div className="p-1 grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {filtered.map((tpl) => {
              const Icon =
                (Icons as unknown as Record<string, React.ComponentType<{ className?: string }>>)[
                  tpl.icon
                ] || Icons.Workflow;
              return (
                <button
                  key={tpl.id}
                  type="button"
                  onClick={() => onApply(tpl)}
                  className="layer-2 text-left group p-3.5 transition-colors hover:bg-[var(--bg-row-hover)] flex flex-col justify-between cursor-pointer"
                >
                  <div className="flex items-start gap-3 min-w-0">
                    <div className="w-10 h-10 rounded-[12px] bg-[var(--brand-soft)] text-brand grid place-items-center shrink-0">
                      <Icon className="w-4 h-4" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="text-[11.5px] font-medium text-muted-foreground">
                        {tpl.category}
                      </div>
                      <div className="text-[13.5px] font-semibold text-foreground truncate">
                        {tpl.name}
                      </div>
                      <div className="text-xs leading-snug text-muted-foreground mt-1 line-clamp-2">
                        {tpl.description}
                      </div>
                    </div>
                  </div>
                  <div className="mt-2.5 pl-[52px] text-[11.5px] font-medium text-muted-foreground tabular-nums">
                    {t("templateGallery.nodes", { length: tpl.graph.nodes.length })}
                  </div>
                </button>
              );
            })}

            {filtered.length === 0 && (
              <div className="col-span-full py-10 text-center text-xs text-muted-foreground rounded-[12px] border border-dashed border-[var(--hairline)]">
                {tx("newFlowDialog.noTemplatesMatch", { templateQuery: q })}
              </div>
            )}
          </div>
        </ScrollArea>
      </DialogContent>
    </Dialog>
  );
}
