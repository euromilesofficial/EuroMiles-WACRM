import { useMemo, useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Trans, useTranslation } from "react-i18next";
import {
  Plus,
  Play,
  Download,
  Trash2,
  FileBarChart,
  Star,
  Copy,
  Filter,
  ListOrdered,
  Layers,
  Calculator,
  LineChart as LineIcon,
  BarChart3,
  Table as TableIcon,
  PieChart as PieIcon,
  GripVertical,
  Save,
  Eye,
  X,
} from "lucide-react";
import {
  ResponsiveContainer,
  LineChart,
  Line,
  BarChart,
  Bar,
  AreaChart,
  Area,
  PieChart,
  Pie,
  Cell,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
} from "recharts";
import {
  listReports,
  upsertReport,
  deleteReport,
  runReport,
  exportReport,
  toggleReportFavorite,
  cloneReport,
} from "@/lib/bi/bi.functions";
import { AVAILABLE_METRICS_UI, type MetricCategory } from "./metrics-catalog";
import { ScrollArea } from "@/components/ui/scroll-area";
import { SelectMenu } from "@/components/ui/select-menu";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Button } from "@/components/ui/button";
import { FilterChip } from "@/components/ui/filter-chip";
import { SegmentedControl } from "@/shared/components/segmented-control";
import { SearchBox } from "@/shared/components/search-box";

interface Props {
  workspaceId: string;
}

type ChartType = "line" | "bar" | "area" | "table" | "number" | "pie" | "pivot";
type Op = "eq" | "neq" | "gt" | "gte" | "lt" | "lte" | "contains" | "starts_with";
type SortDir = "asc" | "desc";
type Visibility = "private" | "workspace" | "public";
type Preset = "last_7d" | "last_30d" | "last_90d" | "mtd" | "ytd";

interface FilterCond {
  id: string;
  field: string;
  op: Op;
  value: string;
}
interface SortCond {
  id: string;
  field: string;
  dir: SortDir;
}
interface CalcField {
  id: string;
  name: string;
  expr: string;
}

interface ReportConfig {
  metrics: string[];
  fields: string[];
  filters: FilterCond[];
  groupBy: string[];
  sort: SortCond[];
  calculatedFields: CalcField[];
  chartType: ChartType;
  pivot: { rows: string[]; cols: string[]; value: string };
  dateRange: { preset: Preset };
}

interface ReportRow {
  id: string;
  name: string;
  description: string | null;
  category: string;
  data_source: string;
  chart_type: string;
  filters: unknown;
  columns: unknown;
  group_by: unknown;
  metrics: unknown;
  sort: unknown;
  date_range: unknown;
  calculated_fields?: unknown;
  visibility?: Visibility;
  is_favorite: boolean;
  updated_at: string;
}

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

const FIELD_LIBRARY: ReadonlyArray<{
  key: string;
  labelKey:
    | "customReportBuilder.fields.date"
    | "customReportBuilder.fields.value"
    | "customReportBuilder.fields.channel"
    | "customReportBuilder.fields.owner"
    | "customReportBuilder.fields.stage"
    | "customReportBuilder.fields.source"
    | "customReportBuilder.fields.status";
  type: "date" | "number" | "text";
}> = [
  { key: "date", labelKey: "customReportBuilder.fields.date", type: "date" },
  { key: "value", labelKey: "customReportBuilder.fields.value", type: "number" },
  { key: "channel", labelKey: "customReportBuilder.fields.channel", type: "text" },
  { key: "owner", labelKey: "customReportBuilder.fields.owner", type: "text" },
  { key: "stage", labelKey: "customReportBuilder.fields.stage", type: "text" },
  { key: "source", labelKey: "customReportBuilder.fields.source", type: "text" },
  { key: "status", labelKey: "customReportBuilder.fields.status", type: "text" },
];

const FIELD_TYPE_KEYS = {
  date: "customReportBuilder.fieldTypes.date",
  number: "customReportBuilder.fieldTypes.number",
  text: "customReportBuilder.fieldTypes.text",
} as const;

const OPS: ReadonlyArray<{
  value: Op;
  labelKey?:
    | "customReportBuilder.operators.eq"
    | "customReportBuilder.operators.neq"
    | "customReportBuilder.operators.contains"
    | "customReportBuilder.operators.startsWith";
  label?: string;
}> = [
  { value: "eq", labelKey: "customReportBuilder.operators.eq" },
  { value: "neq", labelKey: "customReportBuilder.operators.neq" },
  { value: "gt", label: ">" },
  { value: "gte", label: "≥" },
  { value: "lt", label: "<" },
  { value: "lte", label: "≤" },
  { value: "contains", labelKey: "customReportBuilder.operators.contains" },
  { value: "starts_with", labelKey: "customReportBuilder.operators.startsWith" },
];

const CHART_OPTS: ReadonlyArray<{
  type: ChartType;
  labelKey:
    | "customReportBuilder.charts.line"
    | "customReportBuilder.charts.bar"
    | "customReportBuilder.charts.area"
    | "customReportBuilder.charts.pie"
    | "customReportBuilder.charts.table"
    | "customReportBuilder.charts.pivot"
    | "customReportBuilder.charts.number";
  Icon: typeof LineIcon;
}> = [
  { type: "line", labelKey: "customReportBuilder.charts.line", Icon: LineIcon },
  { type: "bar", labelKey: "customReportBuilder.charts.bar", Icon: BarChart3 },
  { type: "area", labelKey: "customReportBuilder.charts.area", Icon: LineIcon },
  { type: "pie", labelKey: "customReportBuilder.charts.pie", Icon: PieIcon },
  { type: "table", labelKey: "customReportBuilder.charts.table", Icon: TableIcon },
  { type: "pivot", labelKey: "customReportBuilder.charts.pivot", Icon: TableIcon },
  { type: "number", labelKey: "customReportBuilder.charts.number", Icon: BarChart3 },
];

const CHART_LABEL_MAP: Record<
  ChartType,
  | "customReportBuilder.charts.line"
  | "customReportBuilder.charts.bar"
  | "customReportBuilder.charts.area"
  | "customReportBuilder.charts.pie"
  | "customReportBuilder.charts.table"
  | "customReportBuilder.charts.pivot"
  | "customReportBuilder.charts.number"
> = {
  line: "customReportBuilder.charts.line",
  bar: "customReportBuilder.charts.bar",
  area: "customReportBuilder.charts.area",
  pie: "customReportBuilder.charts.pie",
  table: "customReportBuilder.charts.table",
  pivot: "customReportBuilder.charts.pivot",
  number: "customReportBuilder.charts.number",
};

const VISIBILITY_LABEL_MAP: Record<
  Visibility,
  | "customReportBuilder.visibility.private"
  | "customReportBuilder.visibility.workspace"
  | "customReportBuilder.visibility.public"
> = {
  private: "customReportBuilder.visibility.private",
  workspace: "customReportBuilder.visibility.workspace",
  public: "customReportBuilder.visibility.public",
};

const PIE_COLORS = [
  "hsl(var(--primary))",
  "hsl(var(--accent))",
  "#10b981",
  "#f59e0b",
  "#ef4444",
  "#6366f1",
  "#14b8a6",
];

const DEFAULT_CFG: ReportConfig = {
  metrics: [AVAILABLE_METRICS_UI[0].key],
  fields: ["date", "value"],
  filters: [],
  groupBy: [],
  sort: [],
  calculatedFields: [],
  chartType: "line",
  pivot: { rows: [], cols: [], value: "value" },
  dateRange: { preset: "last_30d" },
};

function rid() {
  return Math.random().toString(36).slice(2, 10);
}

function parseCfg(r: ReportRow): ReportConfig {
  const arr = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);
  return {
    metrics: (arr(r.metrics) as string[]).length ? (arr(r.metrics) as string[]) : [r.data_source],
    fields: arr(r.columns) as string[],
    filters: arr(r.filters) as FilterCond[],
    groupBy: arr(r.group_by) as string[],
    sort: arr(r.sort) as SortCond[],
    calculatedFields: arr(r.calculated_fields) as CalcField[],
    chartType: (r.chart_type as ChartType) || "line",
    pivot: { rows: [], cols: [], value: "value" },
    dateRange: (r.date_range as { preset: Preset }) ?? { preset: "last_30d" },
  };
}

export function CustomReportBuilder({ workspaceId }: Props) {
  const { t } = useTranslation(["dashboard", "common"]);
  const qc = useQueryClient();
  const list = useServerFn(listReports);
  const upsert = useServerFn(upsertReport);
  const del = useServerFn(deleteReport);
  const run = useServerFn(runReport);
  const exp = useServerFn(exportReport);
  const fav = useServerFn(toggleReportFavorite);
  const clone = useServerFn(cloneReport);

  const [search, setSearch] = useState("");
  const [tab, setTab] = useState<"all" | "favorites" | "shared">("all");
  const [editing, setEditing] = useState<ReportRow | null>(null);
  const [creating, setCreating] = useState(false);
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [visibility, setVisibility] = useState<Visibility>("private");
  const [cfg, setCfg] = useState<ReportConfig>(DEFAULT_CFG);
  const [preview, setPreview] = useState<Record<string, { t: string; y: number }[]> | null>(null);
  const [previewLoading, setPreviewLoading] = useState(false);

  const { data: reports } = useQuery({
    queryKey: ["bi.reports", workspaceId],
    queryFn: () => list({ data: { workspaceId } }) as Promise<ReportRow[]>,
  });

  const filtered = useMemo(() => {
    const all = reports ?? [];
    let out = all.filter((r) => r.name.toLowerCase().includes(search.toLowerCase()));
    if (tab === "favorites") out = out.filter((r) => r.is_favorite);
    if (tab === "shared")
      out = out.filter((r) => r.visibility === "workspace" || r.visibility === "public");
    return out;
  }, [reports, search, tab]);

  const saveMut = useMutation({
    mutationFn: () =>
      upsert({
        data: {
          id: editing?.id,
          workspaceId,
          name,
          description,
          dataSource: cfg.metrics[0] ?? AVAILABLE_METRICS_UI[0].key,
          chartType: (cfg.chartType === "pivot" ? "table" : cfg.chartType) as
            "line" | "bar" | "area" | "table" | "number" | "pie",
          metrics: cfg.metrics,
          columns: cfg.fields,
          filters: cfg.filters,
          groupBy: cfg.groupBy,
          sort: cfg.sort,
          calculatedFields: cfg.calculatedFields,
          dateRange: cfg.dateRange,
          visibility,
          category: "custom",
        },
      }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["bi.reports", workspaceId] });
      closeEditor();
    },
  });

  const runMut = useMutation({
    mutationFn: (id: string) => run({ data: { workspaceId, reportId: id } }),
  });
  const delMut = useMutation({
    mutationFn: (id: string) => del({ data: { id } }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["bi.reports", workspaceId] }),
  });
  const favMut = useMutation({
    mutationFn: (v: { id: string; on: boolean }) => fav({ data: { id: v.id, isFavorite: v.on } }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["bi.reports", workspaceId] }),
  });
  const cloneMut = useMutation({
    mutationFn: (id: string) => clone({ data: { id } }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["bi.reports", workspaceId] }),
  });

  function openNew() {
    setEditing(null);
    setCreating(true);
    setName("");
    setDescription("");
    setVisibility("private");
    setCfg(DEFAULT_CFG);
    setPreview(null);
  }

  function openEdit(r: ReportRow) {
    setEditing(r);
    setCreating(true);
    setName(r.name);
    setDescription(r.description ?? "");
    setVisibility(r.visibility ?? "private");
    setCfg(parseCfg(r));
    setPreview(null);
  }

  function closeEditor() {
    setCreating(false);
    setEditing(null);
    setPreview(null);
  }

  async function handlePreview() {
    setPreviewLoading(true);
    try {
      // Run each metric independently through the analytics engine
      const results: Record<string, { t: string; y: number }[]> = {};
      // Persist temporarily via a synthetic run using the metric endpoint would be ideal.
      // Simpler: create a scratch report? Instead call runReport if editing; else save-and-run.
      if (editing) {
        const res = (await run({ data: { workspaceId, reportId: editing.id } })) as {
          results: { metric: string; series: { t: string; y: number }[] }[];
        };
        for (const r of res.results) results[r.metric] = r.series;
      } else {
        // Save draft first, run, then keep saved (user can rename)
        const draft = (await upsert({
          data: {
            workspaceId,
            name: name || t("customReportBuilder.untitled"),
            description,
            dataSource: cfg.metrics[0],
            chartType: (cfg.chartType === "pivot" ? "table" : cfg.chartType) as
              "line" | "bar" | "area" | "table" | "number" | "pie",
            metrics: cfg.metrics,
            columns: cfg.fields,
            filters: cfg.filters,
            groupBy: cfg.groupBy,
            sort: cfg.sort,
            calculatedFields: cfg.calculatedFields,
            dateRange: cfg.dateRange,
            visibility,
            category: "custom",
          },
        })) as { id: string };
        setEditing({ ...(draft as unknown as ReportRow) });
        const res = (await run({ data: { workspaceId, reportId: draft.id } })) as {
          results: { metric: string; series: { t: string; y: number }[] }[];
        };
        for (const r of res.results) results[r.metric] = r.series;
        qc.invalidateQueries({ queryKey: ["bi.reports", workspaceId] });
      }
      setPreview(results);
    } finally {
      setPreviewLoading(false);
    }
  }

  async function handleExport(id: string, format: "csv" | "json") {
    const res = (await exp({ data: { workspaceId, reportId: id, format } })) as {
      content: string;
      mimeType: string;
      filename: string;
    };
    const blob = new Blob([res.content], { type: res.mimeType });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = res.filename;
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="grid gap-4 lg:grid-cols-[320px_1fr]">
      {/* Sidebar */}
      <aside className="layer-2 flex flex-col overflow-hidden">
        <div className="p-3 border-b border-border space-y-2">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <FileBarChart className="h-4 w-4 text-primary" />
              <h3 className="font-display font-semibold text-base">
                {t("customReportBuilder.title")}
              </h3>
            </div>
            <Button size="sm" className="rounded-full" onClick={openNew}>
              <Plus className="h-3.5 w-3.5" /> {t("customReportBuilder.newBtn")}
            </Button>
          </div>
          <SearchBox
            size="sm"
            value={search}
            onValueChange={setSearch}
            placeholder={t("customReportBuilder.searchPlaceholder")}
            className="w-full"
          />
          <SegmentedControl
            size="sm"
            fullWidth
            ariaLabel={t("customReportBuilder.filterAria")}
            value={tab}
            onChange={setTab}
            options={
              [
                { value: "all", label: t("customReportBuilder.tabs.all") },
                { value: "favorites", label: t("customReportBuilder.tabs.favorites") },
                { value: "shared", label: t("customReportBuilder.tabs.shared") },
              ] as const
            }
          />
        </div>
        <ul className="flex-1 overflow-y-auto divide-y divide-border">
          {filtered.map((r) => (
            <li
              key={r.id}
              className={`group px-3 py-2.5 hover:bg-surface-elevated cursor-pointer transition-colors ${
                editing?.id === r.id ? "bg-surface-elevated" : ""
              }`}
              onClick={() => openEdit(r)}
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5">
                    <p className="font-medium text-base truncate">{r.name}</p>
                    {r.is_favorite && (
                      <Star className="h-3 w-3 fill-amber-400 text-amber-400 shrink-0" />
                    )}
                  </div>
                  <p className="text-xs text-muted-foreground truncate">
                    {r.chart_type in CHART_LABEL_MAP
                      ? t(CHART_LABEL_MAP[r.chart_type as ChartType])
                      : r.chart_type}{" "}
                    · {t(VISIBILITY_LABEL_MAP[r.visibility ?? "private"])}
                  </p>
                </div>
                <div className="flex items-center gap-0.5 opacity-0 group-hover:opacity-100 transition-opacity">
                  <Button
                    variant="ghost"
                    size="iconXS"
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      favMut.mutate({ id: r.id, on: !r.is_favorite });
                    }}
                    title={t("customReportBuilder.actions.favorite")}
                    aria-label={t("customReportBuilder.actions.favorite")}
                  >
                    <Star
                      className={`h-3.5 w-3.5 ${r.is_favorite ? "fill-amber-400 text-amber-400" : ""}`}
                    />
                  </Button>
                  <Button
                    variant="ghost"
                    size="iconXS"
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      cloneMut.mutate(r.id);
                    }}
                    title={t("customReportBuilder.actions.clone")}
                    aria-label={t("customReportBuilder.actions.clone")}
                  >
                    <Copy className="h-3.5 w-3.5" />
                  </Button>
                  <Button
                    variant="ghost"
                    size="iconXS"
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      delMut.mutate(r.id);
                    }}
                    className="text-rose-500"
                    title={t("common:actions.delete")}
                    aria-label={t("common:actions.delete")}
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </Button>
                </div>
              </div>
            </li>
          ))}
          {filtered.length === 0 && (
            <li className="px-4 py-8 text-center text-xs text-muted-foreground">
              <Trans
                t={t}
                i18nKey="customReportBuilder.emptyList"
                components={{ span: <span className="font-medium" /> }}
              />
            </li>
          )}
        </ul>
      </aside>

      {/* Main canvas */}
      <section className="layer-2 min-h-[600px]">
        {!creating ? (
          <div className="p-8 text-center text-base text-muted-foreground flex flex-col items-center justify-center h-full gap-3">
            <FileBarChart className="h-12 w-12 opacity-20" />
            <p>{t("customReportBuilder.selectOrCreate")}</p>
            <Button size="sm" onClick={openNew} className="mt-2 rounded-full">
              <Plus className="h-4 w-4" /> {t("customReportBuilder.newReportBtn")}
            </Button>
          </div>
        ) : (
          <div className="flex flex-col">
            {/* Header */}
            <div className="p-4 border-b border-border flex items-center justify-between gap-3">
              <div className="flex-1 flex items-center gap-2 min-w-0">
                <Input
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder={t("customReportBuilder.namePlaceholder")}
                  className="flex-1 min-w-0 font-medium h-9 px-3"
                />
                <VisibilityBadge value={visibility} onChange={setVisibility} />
              </div>
              <div className="flex items-center gap-1.5">
                <Button
                  size="sm"
                  variant="outline"
                  className="h-9 rounded-full"
                  onClick={handlePreview}
                  disabled={previewLoading}
                >
                  <Eye className="h-4 w-4" />{" "}
                  {previewLoading
                    ? t("customReportBuilder.actions.running")
                    : t("customReportBuilder.actions.preview")}
                </Button>
                <Button
                  size="sm"
                  className="h-9 rounded-full"
                  onClick={() => saveMut.mutate()}
                  disabled={!name || saveMut.isPending}
                >
                  <Save className="h-4 w-4" /> {t("common:actions.save")}
                </Button>
                {editing && (
                  <>
                    <Button
                      variant="ghost"
                      size="iconSM"
                      className="h-9 w-9 rounded-full"
                      onClick={() => runMut.mutate(editing.id)}
                      title={t("customReportBuilder.actions.run")}
                      aria-label={t("customReportBuilder.actions.run")}
                    >
                      <Play className="h-4 w-4" />
                    </Button>
                    <Button
                      variant="ghost"
                      size="iconSM"
                      className="h-9 w-9 rounded-full"
                      onClick={() => handleExport(editing.id, "csv")}
                      title={t("customReportBuilder.actions.exportCsv")}
                      aria-label={t("customReportBuilder.actions.exportCsv")}
                    >
                      <Download className="h-4 w-4" />
                    </Button>
                  </>
                )}
                <Button
                  variant="ghost"
                  size="iconSM"
                  className="h-9 w-9 rounded-full"
                  onClick={closeEditor}
                  title={t("common:actions.close")}
                  aria-label={t("common:actions.close")}
                >
                  <X className="h-4 w-4" />
                </Button>
              </div>
            </div>

            <Textarea
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder={t("customReportBuilder.descriptionPlaceholder")}
              className="mx-4 mt-3 resize-none"
              rows={2}
            />

            {/* Builder body */}
            <div className="grid lg:grid-cols-[280px_1fr] gap-4 p-4">
              <BuilderPalette cfg={cfg} setCfg={setCfg} />
              <div className="space-y-4">
                <ChartTypePicker
                  value={cfg.chartType}
                  onChange={(v) => setCfg({ ...cfg, chartType: v })}
                />
                <DropZones cfg={cfg} setCfg={setCfg} />
                <FiltersSection cfg={cfg} setCfg={setCfg} />
                <SortSection cfg={cfg} setCfg={setCfg} />
                <CalculatedSection cfg={cfg} setCfg={setCfg} />
                {cfg.chartType === "pivot" && <PivotSection cfg={cfg} setCfg={setCfg} />}
                <DateRangeSection cfg={cfg} setCfg={setCfg} />
                {preview && <PreviewPanel cfg={cfg} data={preview} />}
              </div>
            </div>
          </div>
        )}
      </section>
    </div>
  );
}

// ---------- Sub-components ----------

function VisibilityBadge({
  value,
  onChange,
}: {
  value: Visibility;
  onChange: (v: Visibility) => void;
}) {
  const { t } = useTranslation("dashboard");
  return (
    <div className="relative">
      <SelectMenu
        value={value}
        onChange={(e) => onChange(e.target.value as Visibility)}
        className="text-xs"
      >
        <option value="private">{t("customReportBuilder.visibility.private")}</option>
        <option value="workspace">{t("customReportBuilder.visibility.workspace")}</option>
        <option value="public">{t("customReportBuilder.visibility.public")}</option>
      </SelectMenu>
    </div>
  );
}

function BuilderPalette({ cfg, setCfg }: { cfg: ReportConfig; setCfg: (c: ReportConfig) => void }) {
  const { t } = useTranslation("dashboard");
  function onDragStart(e: React.DragEvent, payload: { kind: "metric" | "field"; key: string }) {
    e.dataTransfer.setData("application/json", JSON.stringify(payload));
    e.dataTransfer.effectAllowed = "copy";
  }
  const grouped = useMemo(() => {
    const g: Record<string, typeof AVAILABLE_METRICS_UI> = {};
    for (const m of AVAILABLE_METRICS_UI) (g[m.category] ??= []).push(m);
    return g;
  }, []);

  return (
    <aside className=" layer-2 space-y-4 h-fit sticky top-4">
      <div>
        <p className="text-xs  text-muted-foreground mb-2 flex items-center gap-1">
          <Layers className="h-3 w-3" /> {t("customReportBuilder.palette.dataSources")}
        </p>
        <ScrollArea type="hover" viewportClassName="max-h-64 [&>div]:!block">
          <div className="space-y-2 pr-1">
            {Object.entries(grouped).map(([cat, items]) => (
              <div key={cat}>
                <p className="uppercase text-[11px] text-muted-foreground px-1">
                  {t(CATEGORY_LABEL_KEYS[cat as MetricCategory])}
                </p>
                {items.map((m) => {
                  const selected = cfg.metrics.includes(m.key);
                  return (
                    <button
                      key={m.key}
                      draggable
                      onDragStart={(e) => onDragStart(e, { kind: "metric", key: m.key })}
                      onClick={() =>
                        setCfg({
                          ...cfg,
                          metrics: selected
                            ? cfg.metrics.filter((k) => k !== m.key)
                            : [...cfg.metrics, m.key],
                        })
                      }
                      className={`w-full text-left flex items-center gap-1.5 px-2 py-1 rounded text-xs transition-colors ${
                        selected ? "bg-primary/10 text-primary" : "hover:bg-surface"
                      }`}
                    >
                      <GripVertical className="h-3 w-3 opacity-40" />
                      <span className="truncate">{t(m.labelKey)}</span>
                    </button>
                  );
                })}
              </div>
            ))}
          </div>
        </ScrollArea>
      </div>

      <div>
        <p className="text-xs  text-muted-foreground mb-2">
          {t("customReportBuilder.palette.fields")}
        </p>
        <div className="space-y-1">
          {FIELD_LIBRARY.map((f) => (
            <button
              key={f.key}
              draggable
              onDragStart={(e) => onDragStart(e, { kind: "field", key: f.key })}
              className="w-full text-left flex items-center gap-1.5 px-2 py-1 rounded text-xs hover:bg-surface"
            >
              <GripVertical className="h-3 w-3 opacity-40" />
              <span className="flex-1">{t(f.labelKey)}</span>
              <span className="text-xs text-muted-foreground">
                {t(FIELD_TYPE_KEYS[f.type])}
              </span>
            </button>
          ))}
        </div>
      </div>
    </aside>
  );
}

function DropZones({ cfg, setCfg }: { cfg: ReportConfig; setCfg: (c: ReportConfig) => void }) {
  const { t } = useTranslation("dashboard");
  function makeDrop(target: "metrics" | "fields" | "groupBy") {
    return (e: React.DragEvent) => {
      e.preventDefault();
      const raw = e.dataTransfer.getData("application/json");
      if (!raw) return;
      const p = JSON.parse(raw) as { kind: string; key: string };
      if (target === "metrics" && p.kind === "metric" && !cfg.metrics.includes(p.key)) {
        setCfg({ ...cfg, metrics: [...cfg.metrics, p.key] });
      }
      if (target === "fields" && p.kind === "field" && !cfg.fields.includes(p.key)) {
        setCfg({ ...cfg, fields: [...cfg.fields, p.key] });
      }
      if (target === "groupBy" && p.kind === "field" && !cfg.groupBy.includes(p.key)) {
        setCfg({ ...cfg, groupBy: [...cfg.groupBy, p.key] });
      }
    };
  }
  const allow = (e: React.DragEvent) => {
    e.preventDefault();
    e.dataTransfer.dropEffect = "copy";
  };

  return (
    <div className="grid md:grid-cols-3 gap-3">
      <Zone
        label={t("customReportBuilder.zones.metrics")}
        icon={<BarChart3 className="h-3 w-3" />}
        onDrop={makeDrop("metrics")}
        onDragOver={allow}
      >
        {cfg.metrics.map((k) => {
          const m = AVAILABLE_METRICS_UI.find((item) => item.key === k);
          return (
            <Chip
              key={k}
              label={m ? t(m.labelKey) : k}
              onRemove={() => setCfg({ ...cfg, metrics: cfg.metrics.filter((x) => x !== k) })}
            />
          );
        })}
        {cfg.metrics.length === 0 && <Empty>{t("customReportBuilder.zones.dropMetrics")}</Empty>}
      </Zone>
      <Zone
        label={t("customReportBuilder.zones.selectedFields")}
        icon={<Layers className="h-3 w-3" />}
        onDrop={makeDrop("fields")}
        onDragOver={allow}
      >
        {cfg.fields.map((k) => {
          const f = FIELD_LIBRARY.find((item) => item.key === k);
          return (
            <Chip
              key={k}
              label={f ? t(f.labelKey) : k}
              onRemove={() => setCfg({ ...cfg, fields: cfg.fields.filter((x) => x !== k) })}
            />
          );
        })}
        {cfg.fields.length === 0 && <Empty>{t("customReportBuilder.zones.dropFields")}</Empty>}
      </Zone>
      <Zone
        label={t("customReportBuilder.zones.groupBy")}
        icon={<Layers className="h-3 w-3" />}
        onDrop={makeDrop("groupBy")}
        onDragOver={allow}
      >
        {cfg.groupBy.map((k) => {
          const f = FIELD_LIBRARY.find((item) => item.key === k);
          return (
            <Chip
              key={k}
              label={f ? t(f.labelKey) : k}
              onRemove={() => setCfg({ ...cfg, groupBy: cfg.groupBy.filter((x) => x !== k) })}
            />
          );
        })}
        {cfg.groupBy.length === 0 && <Empty>{t("customReportBuilder.zones.dropDimensions")}</Empty>}
      </Zone>
    </div>
  );
}

function Zone({
  label,
  icon,
  children,
  onDrop,
  onDragOver,
}: {
  label: string;
  icon: React.ReactNode;
  children: React.ReactNode;
  onDrop: (e: React.DragEvent) => void;
  onDragOver: (e: React.DragEvent) => void;
}) {
  return (
    <div
      onDrop={onDrop}
      onDragOver={onDragOver}
      className="rounded-control border-2 border-dashed border-border bg-surface-elevated p-3 min-h-[80px] transition-colors hover:border-primary/40"
    >
      <div className="flex items-center gap-1 text-xs  text-muted-foreground mb-2">
        {icon} {label}
      </div>
      <div className="flex flex-wrap gap-1.5">{children}</div>
    </div>
  );
}

function Chip({ label, onRemove }: { label: string; onRemove?: () => void }) {
  const { t } = useTranslation("common");
  return (
    <span className="inline-flex h-[26px] items-center gap-1 rounded-full bg-[var(--brand-soft)] text-brand text-xs px-2.5">
      {label}
      {onRemove && (
        <button
          onClick={onRemove}
          aria-label={t("actions.remove")}
          className="hover:bg-primary/20 rounded-(--radius-control)"
        >
          <X className="h-3 w-3" />
        </button>
      )}
    </span>
  );
}

function Empty({ children }: { children: React.ReactNode }) {
  return <span className="text-xs text-muted-foreground italic">{children}</span>;
}

function ChartTypePicker({
  value,
  onChange,
}: {
  value: ChartType;
  onChange: (v: ChartType) => void;
}) {
  const { t } = useTranslation("dashboard");
  return (
    <div className="rounded-control border border-border p-3">
      <p className="text-xs  text-muted-foreground mb-2">
        {t("customReportBuilder.visualization")}
      </p>
      <div className="flex flex-wrap gap-1.5">
        {CHART_OPTS.map(({ type, labelKey, Icon }) => (
          <FilterChip
            key={type}
            active={value === type}
            onClick={() => onChange(type)}
            className="gap-1.5"
          >
            <Icon className="h-3.5 w-3.5" /> {t(labelKey)}
          </FilterChip>
        ))}
      </div>
    </div>
  );
}

function FiltersSection({ cfg, setCfg }: { cfg: ReportConfig; setCfg: (c: ReportConfig) => void }) {
  const { t } = useTranslation(["dashboard", "common"]);
  return (
    <Section
      title={t("customReportBuilder.sections.filters")}
      icon={<Filter className="h-3.5 w-3.5" />}
      onAdd={() =>
        setCfg({
          ...cfg,
          filters: [...cfg.filters, { id: rid(), field: "value", op: "gt", value: "0" }],
        })
      }
    >
      {cfg.filters.length === 0 && <Empty>{t("customReportBuilder.sections.noFilters")}</Empty>}
      {cfg.filters.map((f) => (
        <div key={f.id} className="grid grid-cols-[1fr_1fr_1fr_auto] gap-2 items-center">
          <SelectMenu
            value={f.field}
            onChange={(e) => update(f.id, { field: e.target.value })}
            className="text-xs"
          >
            {FIELD_LIBRARY.map((x) => (
              <option key={x.key} value={x.key}>
                {t(x.labelKey)}
              </option>
            ))}
          </SelectMenu>
          <SelectMenu
            value={f.op}
            onChange={(e) => update(f.id, { op: e.target.value as Op })}
            className="text-xs"
          >
            {OPS.map((o) => (
              <option key={o.value} value={o.value}>
                {o.labelKey ? t(o.labelKey) : o.label}
              </option>
            ))}
          </SelectMenu>
          <Input
            value={f.value}
            onChange={(e) => update(f.id, { value: e.target.value })}
            className="text-xs h-9 px-3"
          />
          <Button
            variant="ghost"
            size="iconSM"
            aria-label={t("common:actions.delete")}
            title={t("common:actions.delete")}
            onClick={() => setCfg({ ...cfg, filters: cfg.filters.filter((x) => x.id !== f.id) })}
            className="text-rose-500"
          >
            <Trash2 className="h-3.5 w-3.5" />
          </Button>
        </div>
      ))}
    </Section>
  );

  function update(id: string, patch: Partial<FilterCond>) {
    setCfg({ ...cfg, filters: cfg.filters.map((x) => (x.id === id ? { ...x, ...patch } : x)) });
  }
}

function SortSection({ cfg, setCfg }: { cfg: ReportConfig; setCfg: (c: ReportConfig) => void }) {
  const { t } = useTranslation(["dashboard", "common"]);
  return (
    <Section
      title={t("customReportBuilder.sections.sort")}
      icon={<ListOrdered className="h-3.5 w-3.5" />}
      onAdd={() =>
        setCfg({ ...cfg, sort: [...cfg.sort, { id: rid(), field: "value", dir: "desc" }] })
      }
    >
      {cfg.sort.length === 0 && <Empty>{t("customReportBuilder.sections.unsorted")}</Empty>}
      {cfg.sort.map((s) => (
        <div key={s.id} className="grid grid-cols-[1fr_1fr_auto] gap-2 items-center">
          <SelectMenu
            value={s.field}
            onChange={(e) =>
              setCfg({
                ...cfg,
                sort: cfg.sort.map((x) => (x.id === s.id ? { ...x, field: e.target.value } : x)),
              })
            }
            className="text-xs"
          >
            {FIELD_LIBRARY.map((x) => (
              <option key={x.key} value={x.key}>
                {t(x.labelKey)}
              </option>
            ))}
          </SelectMenu>
          <SelectMenu
            value={s.dir}
            onChange={(e) =>
              setCfg({
                ...cfg,
                sort: cfg.sort.map((x) =>
                  x.id === s.id ? { ...x, dir: e.target.value as SortDir } : x,
                ),
              })
            }
            className="text-xs"
          >
            <option value="asc">{t("customReportBuilder.sortDirections.asc")}</option>
            <option value="desc">{t("customReportBuilder.sortDirections.desc")}</option>
          </SelectMenu>
          <Button
            variant="ghost"
            size="iconSM"
            aria-label={t("common:actions.delete")}
            title={t("common:actions.delete")}
            onClick={() => setCfg({ ...cfg, sort: cfg.sort.filter((x) => x.id !== s.id) })}
            className="text-rose-500"
          >
            <Trash2 className="h-3.5 w-3.5" />
          </Button>
        </div>
      ))}
    </Section>
  );
}

function CalculatedSection({
  cfg,
  setCfg,
}: {
  cfg: ReportConfig;
  setCfg: (c: ReportConfig) => void;
}) {
  const { t } = useTranslation(["dashboard", "common"]);
  return (
    <Section
      title={t("customReportBuilder.sections.calculatedFields")}
      icon={<Calculator className="h-3.5 w-3.5" />}
      onAdd={() =>
        setCfg({
          ...cfg,
          calculatedFields: [
            ...cfg.calculatedFields,
            { id: rid(), name: "growth", expr: "value * 1.1" },
          ],
        })
      }
    >
      {cfg.calculatedFields.length === 0 && (
        <Empty>
          <Trans
            t={t}
            i18nKey="customReportBuilder.sections.calculatedHint"
            components={{ code: <code /> }}
          />
        </Empty>
      )}
      {cfg.calculatedFields.map((c) => (
        <div key={c.id} className="grid grid-cols-[1fr_2fr_auto] gap-2 items-center">
          <Input
            value={c.name}
            onChange={(e) => update(c.id, { name: e.target.value })}
            placeholder={t("customReportBuilder.sections.fieldNamePlaceholder")}
            className="text-xs h-9 px-3"
          />
          <Input
            value={c.expr}
            onChange={(e) => update(c.id, { expr: e.target.value })}
            placeholder={t("customReportBuilder.sections.expressionPlaceholder")}
            className="text-xs font-mono h-9 px-3"
          />
          <Button
            variant="ghost"
            size="iconSM"
            aria-label={t("common:actions.delete")}
            title={t("common:actions.delete")}
            onClick={() =>
              setCfg({
                ...cfg,
                calculatedFields: cfg.calculatedFields.filter((x) => x.id !== c.id),
              })
            }
            className="text-rose-500"
          >
            <Trash2 className="h-3.5 w-3.5" />
          </Button>
        </div>
      ))}
    </Section>
  );

  function update(id: string, patch: Partial<CalcField>) {
    setCfg({
      ...cfg,
      calculatedFields: cfg.calculatedFields.map((x) => (x.id === id ? { ...x, ...patch } : x)),
    });
  }
}

function PivotSection({ cfg, setCfg }: { cfg: ReportConfig; setCfg: (c: ReportConfig) => void }) {
  const { t } = useTranslation("dashboard");
  return (
    <div className="rounded-control border border-border p-3">
      <p className="text-xs  text-muted-foreground mb-2 flex items-center gap-1">
        <TableIcon className="h-3.5 w-3.5" /> {t("customReportBuilder.pivot.title")}
      </p>
      <div className="grid grid-cols-3 gap-2 text-xs">
        <SelectMenu
          multiple
          size={3}
          value={cfg.pivot.rows}
          onChange={(e) =>
            setCfg({
              ...cfg,
              pivot: {
                ...cfg.pivot,
                rows: Array.from(e.target.selectedOptions).map((o) => o.value),
              },
            })
          }
        >
          {FIELD_LIBRARY.map((f) => (
            <option key={f.key} value={f.key}>
              {t("customReportBuilder.pivot.rowsOption", { label: t(f.labelKey) })}
            </option>
          ))}
        </SelectMenu>
        <SelectMenu
          multiple
          size={3}
          value={cfg.pivot.cols}
          onChange={(e) =>
            setCfg({
              ...cfg,
              pivot: {
                ...cfg.pivot,
                cols: Array.from(e.target.selectedOptions).map((o) => o.value),
              },
            })
          }
        >
          {FIELD_LIBRARY.map((f) => (
            <option key={f.key} value={f.key}>
              {t("customReportBuilder.pivot.colsOption", { label: t(f.labelKey) })}
            </option>
          ))}
        </SelectMenu>
        <SelectMenu
          value={cfg.pivot.value}
          onChange={(e) => setCfg({ ...cfg, pivot: { ...cfg.pivot, value: e.target.value } })}
        >
          {FIELD_LIBRARY.filter((f) => f.type === "number").map((f) => (
            <option key={f.key} value={f.key}>
              {t("customReportBuilder.pivot.valuesOption", { label: t(f.labelKey) })}
            </option>
          ))}
        </SelectMenu>
      </div>
    </div>
  );
}

function DateRangeSection({
  cfg,
  setCfg,
}: {
  cfg: ReportConfig;
  setCfg: (c: ReportConfig) => void;
}) {
  const { t } = useTranslation("dashboard");
  const presets: { value: Preset; label: string }[] = [
    { value: "last_7d", label: t("ranges.last7d") },
    { value: "last_30d", label: t("ranges.last30d") },
    { value: "last_90d", label: t("ranges.last90d") },
    { value: "last_90d", label: t("customReportBuilder.datePresets.last90dAlt") },
    { value: "mtd", label: t("customReportBuilder.datePresets.mtd") },
    { value: "ytd", label: t("customReportBuilder.datePresets.ytd") },
  ];
  return (
    <div className="rounded-control border border-border p-3 flex items-center gap-3">
      <p className="text-xs  text-muted-foreground">
        {t("customReportBuilder.sections.dateRange")}
      </p>
      <SelectMenu
        value={cfg.dateRange.preset}
        onChange={(e) => setCfg({ ...cfg, dateRange: { preset: e.target.value as Preset } })}
        className="text-xs"
      >
        {presets.map((p, idx) => (
          <option key={`${p.value}-${idx}`} value={p.value}>
            {p.label}
          </option>
        ))}
      </SelectMenu>
    </div>
  );
}

function Section({
  title,
  icon,
  children,
  onAdd,
}: {
  title: string;
  icon: React.ReactNode;
  children: React.ReactNode;
  onAdd?: () => void;
}) {
  const { t } = useTranslation("common");
  return (
    <div className="rounded-control border border-border p-3 space-y-2">
      <div className="flex items-center justify-between">
        <p className="text-xs  text-muted-foreground flex items-center gap-1">
          {icon} {title}
        </p>
        {onAdd && (
          <Button variant="outline" size="xs" onClick={onAdd}>
            <Plus className="h-3 w-3" /> {t("actions.add")}
          </Button>
        )}
      </div>
      <div className="space-y-1.5">{children}</div>
    </div>
  );
}

function PreviewPanel({
  cfg,
  data,
}: {
  cfg: ReportConfig;
  data: Record<string, { t: string; y: number }[]>;
}) {
  const { t, i18n } = useTranslation("dashboard");
  const locale = i18n.language || "en";
  const fmtNum = (n: number) => new Intl.NumberFormat(locale).format(n);
  const merged = useMemo(() => mergeSeries(data), [data]);
  const withCalc = useMemo(
    () => applyCalculated(merged, cfg.calculatedFields),
    [merged, cfg.calculatedFields],
  );
  const sorted = useMemo(() => applySort(withCalc, cfg.sort), [withCalc, cfg.sort]);
  const filtered = useMemo(() => applyFilters(sorted, cfg.filters), [sorted, cfg.filters]);
  const metricLabels = cfg.metrics.map((k) => {
    const m = AVAILABLE_METRICS_UI.find((item) => item.key === k);
    return {
      key: k,
      label: m ? t(m.labelKey) : k,
    };
  });

  return (
    <div className="rounded-control border border-border p-3">
      <p className="text-xs  text-muted-foreground mb-3">
        {t("customReportBuilder.preview.title")}
      </p>
      {filtered.length === 0 ? (
        <p className="text-xs text-muted-foreground py-8 text-center">
          {t("customReportBuilder.preview.empty")}
        </p>
      ) : cfg.chartType === "number" ? (
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
          {metricLabels.map((m) => {
            const total = (data[m.key] ?? []).reduce((s, p) => s + p.y, 0);
            return (
              <div key={m.key} className="rounded-control border border-border p-3">
                <p className="text-xs text-muted-foreground truncate">{m.label}</p>
                <p className="text-2xl font-display font-semibold">{fmtNum(total)}</p>
              </div>
            );
          })}
        </div>
      ) : cfg.chartType === "table" || cfg.chartType === "pivot" ? (
        <div className="overflow-x-auto max-h-72">
          <table className="w-full text-xs">
            <thead className="border-b border-border sticky top-0 bg-surface">
              <tr>
                <th className="text-left py-1.5 px-2">{t("customReportBuilder.fields.date")}</th>
                {metricLabels.map((m) => (
                  <th key={m.key} className="text-right py-1.5 px-2">
                    {m.label}
                  </th>
                ))}
                {cfg.calculatedFields.map((c) => (
                  <th key={c.id} className="text-right py-1.5 px-2 text-primary">
                    {c.name}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {filtered.slice(0, 100).map((row, i) => (
                <tr key={i} className="border-b border-border/50">
                  <td className="py-1 px-2">{row.t}</td>
                  {metricLabels.map((m) => (
                    <td key={m.key} className="py-1 px-2 text-right ">
                      {typeof row[m.key] === "number" ? fmtNum(row[m.key] as number) : "—"}
                    </td>
                  ))}
                  {cfg.calculatedFields.map((c) => (
                    <td key={c.id} className="py-1 px-2 text-right  text-primary">
                      {typeof row[c.name] === "number" ? fmtNum(row[c.name] as number) : "—"}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : cfg.chartType === "pie" ? (
        <ResponsiveContainer width="100%" height={280}>
          <PieChart>
            <Pie
              data={metricLabels.map((m, i) => ({
                name: m.label,
                value: (data[m.key] ?? []).reduce((s, p) => s + p.y, 0),
                fill: PIE_COLORS[i % PIE_COLORS.length],
              }))}
              dataKey="value"
              nameKey="name"
              outerRadius={90}
              label
            >
              {metricLabels.map((_, i) => (
                <Cell key={i} fill={PIE_COLORS[i % PIE_COLORS.length]} />
              ))}
            </Pie>
            <Tooltip />
            <Legend />
          </PieChart>
        </ResponsiveContainer>
      ) : (
        <ResponsiveContainer width="100%" height={280}>
          {cfg.chartType === "bar" ? (
            <BarChart data={filtered}>
              <CartesianGrid strokeDasharray="3 3" opacity={0.2} />
              <XAxis dataKey="t" fontSize={11} />
              <YAxis fontSize={11} />
              <Tooltip />
              <Legend />
              {metricLabels.map((m, i) => (
                <Bar
                  key={m.key}
                  dataKey={m.key}
                  name={m.label}
                  fill={PIE_COLORS[i % PIE_COLORS.length]}
                />
              ))}
            </BarChart>
          ) : cfg.chartType === "area" ? (
            <AreaChart data={filtered}>
              <CartesianGrid strokeDasharray="3 3" opacity={0.2} />
              <XAxis dataKey="t" fontSize={11} />
              <YAxis fontSize={11} />
              <Tooltip />
              <Legend />
              {metricLabels.map((m, i) => (
                <Area
                  key={m.key}
                  type="monotone"
                  dataKey={m.key}
                  name={m.label}
                  stroke={PIE_COLORS[i % PIE_COLORS.length]}
                  fill={PIE_COLORS[i % PIE_COLORS.length]}
                  fillOpacity={0.2}
                />
              ))}
            </AreaChart>
          ) : (
            <LineChart data={filtered}>
              <CartesianGrid strokeDasharray="3 3" opacity={0.2} />
              <XAxis dataKey="t" fontSize={11} />
              <YAxis fontSize={11} />
              <Tooltip />
              <Legend />
              {metricLabels.map((m, i) => (
                <Line
                  key={m.key}
                  type="monotone"
                  dataKey={m.key}
                  name={m.label}
                  stroke={PIE_COLORS[i % PIE_COLORS.length]}
                  strokeWidth={2}
                  dot={false}
                />
              ))}
            </LineChart>
          )}
        </ResponsiveContainer>
      )}
    </div>
  );
}

// ---------- Data helpers ----------

interface Row {
  t: string;
  [key: string]: string | number;
}

function mergeSeries(data: Record<string, { t: string; y: number }[]>): Row[] {
  const byT = new Map<string, Row>();
  for (const [metric, points] of Object.entries(data)) {
    for (const p of points) {
      const row: Row = byT.get(p.t) ?? { t: p.t };
      row[metric] = p.y;
      byT.set(p.t, row);
    }
  }
  return Array.from(byT.values()).sort((a, b) => (a.t < b.t ? -1 : 1));
}

function applyCalculated(rows: Row[], calcs: CalcField[]): Row[] {
  if (!calcs.length) return rows;
  return rows.map((r) => {
    const out: Row = { ...r };
    for (const c of calcs) {
      try {
        const fn = new Function(...Object.keys(r), `return (${c.expr});`);
        const res = fn(...Object.values(r).map((v) => (typeof v === "number" ? v : 0)));
        if (typeof res === "number" && Number.isFinite(res)) out[c.name] = res;
      } catch {
        /* skip invalid expressions */
      }
    }
    return out;
  });
}

function applyFilters(rows: Row[], filters: FilterCond[]): Row[] {
  if (!filters.length) return rows;
  return rows.filter((r) =>
    filters.every((f) => {
      const cell = r[f.field];
      const num = Number(f.value);
      switch (f.op) {
        case "eq":
          return String(cell) === f.value;
        case "neq":
          return String(cell) !== f.value;
        case "gt":
          return typeof cell === "number" && cell > num;
        case "gte":
          return typeof cell === "number" && cell >= num;
        case "lt":
          return typeof cell === "number" && cell < num;
        case "lte":
          return typeof cell === "number" && cell <= num;
        case "contains":
          return String(cell).toLowerCase().includes(f.value.toLowerCase());
        case "starts_with":
          return String(cell).toLowerCase().startsWith(f.value.toLowerCase());
      }
    }),
  );
}

function applySort(rows: Row[], sort: SortCond[]): Row[] {
  if (!sort.length) return rows;
  const s = [...rows];
  s.sort((a, b) => {
    for (const cond of sort) {
      const av = a[cond.field];
      const bv = b[cond.field];
      if (av === bv) continue;
      const cmp =
        typeof av === "number" && typeof bv === "number"
          ? av - bv
          : String(av ?? "").localeCompare(String(bv ?? ""));
      return cond.dir === "asc" ? cmp : -cmp;
    }
    return 0;
  });
  return s;
}
