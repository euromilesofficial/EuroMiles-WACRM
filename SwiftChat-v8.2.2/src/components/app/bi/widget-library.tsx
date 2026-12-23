import { useState } from "react";
import { useTranslation } from "react-i18next";
import { X, Search, Plus } from "lucide-react";
import {
  AVAILABLE_METRICS_UI,
  type MetricCatalogItem,
  type MetricCategory,
} from "./metrics-catalog";
import type { WidgetType } from "@/lib/bi/types";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { FilterChip } from "@/components/ui/filter-chip";
import { Sheet, SheetContent, SheetTitle } from "@/components/ui/sheet";

interface Props {
  open: boolean;
  onClose: () => void;
  onAdd: (widget: { title: string; type: WidgetType; dataSource: string; unit: string }) => void;
}

const CHART_TYPES: Array<{
  id: WidgetType;
  labelKey:
    | "widgetLibrary.chartTypes.kpi"
    | "widgetLibrary.chartTypes.line"
    | "widgetLibrary.chartTypes.area"
    | "widgetLibrary.chartTypes.bar";
}> = [
  { id: "kpi", labelKey: "widgetLibrary.chartTypes.kpi" },
  { id: "line", labelKey: "widgetLibrary.chartTypes.line" },
  { id: "area", labelKey: "widgetLibrary.chartTypes.area" },
  { id: "bar", labelKey: "widgetLibrary.chartTypes.bar" },
];

const CATEGORY_LABEL_KEYS: Record<
  MetricCategory,
  | "metricsCatalog.categories.conversations"
  | "metricsCatalog.categories.sales"
  | "metricsCatalog.categories.marketing"
  | "metricsCatalog.categories.ai"
  | "metricsCatalog.categories.workflow"
  | "metricsCatalog.categories.crm"
> = {
  conversations: "metricsCatalog.categories.conversations",
  sales: "metricsCatalog.categories.sales",
  marketing: "metricsCatalog.categories.marketing",
  ai: "metricsCatalog.categories.ai",
  workflow: "metricsCatalog.categories.workflow",
  crm: "metricsCatalog.categories.crm",
};

export function WidgetLibrary({ open, onClose, onAdd }: Props) {
  const { t } = useTranslation(["dashboard", "common"]);
  const [q, setQ] = useState("");
  const [chart, setChart] = useState<WidgetType>("kpi");

  const filtered = AVAILABLE_METRICS_UI.filter(
    (m) =>
      !q ||
      t(m.labelKey).toLowerCase().includes(q.toLowerCase()) ||
      m.key.toLowerCase().includes(q.toLowerCase()),
  );
  const grouped = filtered.reduce<Record<string, MetricCatalogItem[]>>((acc, m) => {
    (acc[m.category] ??= []).push(m);
    return acc;
  }, {});

  return (
    <Sheet
      open={open}
      onOpenChange={(o) => {
        if (!o) onClose();
      }}
    >
      <SheetContent side="right" className="sm:max-w-md p-0 flex flex-col">
        <header className="p-4 border-b border-border flex items-center justify-between">
          <div>
            <SheetTitle>{t("widgetLibrary.title")}</SheetTitle>
            <p className="text-xs text-muted-foreground">{t("widgetLibrary.subtitle")}</p>
          </div>
          <Button
            variant="close"
            size="iconXS"
            onClick={onClose}
            aria-label={t("common:actions.close")}
          >
            <X className="h-4 w-4" />
          </Button>
        </header>
        <div className="p-4 space-y-3 border-b border-border">
          <div className="relative">
            <Search className="h-4 w-4 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder={t("widgetLibrary.searchPlaceholder")}
              className="w-full pl-9 pr-3"
            />
          </div>
          <div className="flex gap-1 flex-wrap">
            {CHART_TYPES.map((c) => (
              <FilterChip
                key={c.id}
                active={chart === c.id}
                variant="solid"
                onClick={() => setChart(c.id)}
              >
                {t(c.labelKey)}
              </FilterChip>
            ))}
          </div>
        </div>
        <div className="flex-1 overflow-auto p-4 space-y-4">
          {Object.entries(grouped).map(([cat, items]) => (
            <section key={cat}>
              <p className="font-medium uppercase text-[11px] text-muted-foreground mb-2">
                {t(CATEGORY_LABEL_KEYS[cat as MetricCategory])}
              </p>
              <ul className="space-y-1">
                {items.map((m) => {
                  const label = t(m.labelKey);
                  return (
                    <li key={m.key}>
                      <button
                        onClick={() =>
                          onAdd({ title: label, type: chart, dataSource: m.key, unit: m.unit })
                        }
                        className="w-full flex items-center justify-between rounded-[12px] bg-[var(--bg-layer-2)] px-3 py-2 text-left text-base hover:bg-[var(--bg-row-hover)] transition-colors group"
                      >
                        <div className="min-w-0">
                          <p className="font-medium truncate">{label}</p>
                          <p className="text-xs text-muted-foreground">
                            {t("widgetLibrary.itemMeta", {
                              key: m.key,
                              unit: t(`units.${m.unit}`),
                            })}
                          </p>
                        </div>
                        <Plus className="h-4 w-4 text-muted-foreground group-hover:text-primary" />
                      </button>
                    </li>
                  );
                })}
              </ul>
            </section>
          ))}
          {filtered.length === 0 && (
            <p className="text-center text-base text-muted-foreground py-8">
              {t("widgetLibrary.emptyMatch", { query: q })}
            </p>
          )}
        </div>
      </SheetContent>
    </Sheet>
  );
}
