import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useTranslation } from "react-i18next";
import { Plus, Play, Download, Trash2, FileBarChart } from "lucide-react";
import {
  listReports,
  upsertReport,
  deleteReport,
  runReport,
  exportReport,
} from "@/lib/bi/bi.functions";
import { AVAILABLE_METRICS_UI } from "./metrics-catalog";
import { SelectMenu } from "@/components/ui/select-menu";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";

interface Props {
  workspaceId: string;
}

export function BiReportBuilder({ workspaceId }: Props) {
  const { t } = useTranslation(["dashboard", "common"]);
  const qc = useQueryClient();
  const list = useServerFn(listReports);
  const upsert = useServerFn(upsertReport);
  const del = useServerFn(deleteReport);
  const run = useServerFn(runReport);
  const exp = useServerFn(exportReport);

  const [creating, setCreating] = useState(false);
  const [name, setName] = useState("");
  const [dataSource, setDataSource] = useState<string>(AVAILABLE_METRICS_UI[0].key);
  const [chartType, setChartType] = useState<"line" | "bar" | "area" | "table" | "number">("line");

  const { data: reports } = useQuery({
    queryKey: ["bi.reports", workspaceId],
    queryFn: () => list({ data: { workspaceId } }),
  });

  const createMut = useMutation({
    mutationFn: () =>
      upsert({ data: { workspaceId, name, dataSource, chartType, category: "general" } }),
    onSuccess: () => {
      setCreating(false);
      setName("");
      qc.invalidateQueries({ queryKey: ["bi.reports", workspaceId] });
    },
  });

  const runMut = useMutation({
    mutationFn: (id: string) => run({ data: { workspaceId, reportId: id } }),
  });

  const deleteMut = useMutation({
    mutationFn: (id: string) => del({ data: { id } }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["bi.reports", workspaceId] }),
  });

  async function handleExport(reportId: string, format: "csv" | "json") {
    const res = (await exp({ data: { workspaceId, reportId, format } })) as {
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
    <div className="layer-2">
      <div className="flex items-center justify-between p-4 border-b border-border">
        <div className="flex items-center gap-2">
          <FileBarChart className="h-4 w-4 text-primary" />
          <h3 className="font-display font-semibold">{t("reportBuilder.title")}</h3>
        </div>
        <Button size="sm" className="rounded-full" onClick={() => setCreating((s) => !s)}>
          <Plus className="h-4 w-4" /> {t("reportBuilder.newReport")}
        </Button>
      </div>

      {creating && (
        <div className="p-4 border-b border-border grid gap-3 md:grid-cols-4">
          <Input
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder={t("reportBuilder.namePlaceholder")}
            className="md:col-span-2"
          />
          <SelectMenu
            value={dataSource}
            onChange={(e) => setDataSource(e.target.value)}
            className="text-base"
          >
            {AVAILABLE_METRICS_UI.map((m) => (
              <option key={m.key} value={m.key}>
                {t(m.labelKey)}
              </option>
            ))}
          </SelectMenu>
          <div className="flex gap-2">
            <SelectMenu
              value={chartType}
              onChange={(e) => setChartType(e.target.value as typeof chartType)}
              className="flex-1 text-base"
            >
              <option value="line">{t("reportBuilder.chartTypes.line")}</option>
              <option value="bar">{t("reportBuilder.chartTypes.bar")}</option>
              <option value="area">{t("reportBuilder.chartTypes.area")}</option>
              <option value="number">{t("reportBuilder.chartTypes.number")}</option>
              <option value="table">{t("reportBuilder.chartTypes.table")}</option>
            </SelectMenu>
            <Button
              size="sm"
              className="h-10 rounded-full"
              disabled={!name || createMut.isPending}
              onClick={() => createMut.mutate()}
            >
              {t("common:actions.save")}
            </Button>
          </div>
        </div>
      )}

      <ul className="divide-y divide-border">
        {(reports ?? []).map((r) => (
          <li
            key={r.id}
            className="flex items-center justify-between px-4 py-3 hover:bg-surface-elevated transition-colors"
          >
            <div className="min-w-0">
              <p className="font-medium text-base truncate">{r.name}</p>
              <p className="text-xs text-muted-foreground">
                {r.category} · {r.data_source} · {r.chart_type}
              </p>
            </div>
            <div className="flex items-center gap-1">
              <Button
                size="iconSM"
                variant="ghost"
                className="rounded-full"
                title={t("reportBuilder.run")}
                aria-label={t("reportBuilder.run")}
                onClick={() => runMut.mutate(r.id)}
              >
                <Play className="h-4 w-4" />
              </Button>
              <Button
                size="iconSM"
                variant="ghost"
                className="rounded-full"
                title={t("reportBuilder.exportCsv")}
                aria-label={t("reportBuilder.exportCsv")}
                onClick={() => handleExport(r.id, "csv")}
              >
                <Download className="h-4 w-4" />
              </Button>
              <Button
                size="iconSM"
                variant="ghost"
                className="rounded-full text-rose-500"
                title={t("common:actions.delete")}
                aria-label={t("common:actions.delete")}
                onClick={() => deleteMut.mutate(r.id)}
              >
                <Trash2 className="h-4 w-4" />
              </Button>
            </div>
          </li>
        ))}
        {reports && reports.length === 0 && (
          <li className="px-4 py-8 text-center text-base text-muted-foreground">
            {t("reportBuilder.empty")}
          </li>
        )}
      </ul>
    </div>
  );
}
