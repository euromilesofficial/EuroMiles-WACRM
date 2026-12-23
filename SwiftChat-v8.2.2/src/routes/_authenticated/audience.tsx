import { confirmDialog } from "@/components/ui/confirm-dialog-host";
import { useBrandName } from "@/hooks/use-brand-name";
import { useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { Trans, useTranslation } from "react-i18next";
import { toast } from "sonner";
import {
  UsersRound,
  ListChecks,
  Star,
  Save,
  Download,
  Trash2,
  Play,
  Sparkles,
  Upload,
} from "lucide-react";
import { AppTopbar } from "@/components/app/app-topbar";
import { useNavLabel } from "@/lib/i18n/nav-label";
import { KpiTile } from "@/components/ui/pro-patterns";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { ScrollArea } from "@/components/ui/scroll-area";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { AudienceFilterBuilder } from "@/components/app/audience/audience-filter-builder";
import { AudienceResultsTable } from "@/components/app/audience/audience-results-table";
import { AudienceBulkBar } from "@/components/app/audience/audience-bulk-bar";
import { AudienceImportDialog } from "@/components/app/audience/audience-import-dialog";
import {
  EMPTY_FILTER,
  useAudienceContacts,
  useAudienceRealtime,
  useSavedAudiences,
  useUpsertSavedAudience,
  useDeleteSavedAudience,
  toCSV,
  downloadCSV,
  type AudienceFilter,
  type SavedAudienceRow,
} from "@/hooks/use-audience";
import { useSegments } from "@/hooks/use-marketing";
import { useContactLists } from "@/hooks/use-marketing-extras";

export const Route = createFileRoute("/_authenticated/audience")({
  component: AudiencePage,
});

function AudiencePage() {
  useAudienceRealtime();
  const { t, i18n } = useTranslation("crm");
  const navLabel = useNavLabel();
  const locale = i18n.language || "en";
  const [filter, setFilter] = useState<AudienceFilter>(EMPTY_FILTER);
  const [selected, setSelected] = useState<Set<string>>(new Set());

  const { data: results, isLoading } = useAudienceContacts(filter);
  const { data: saved } = useSavedAudiences();
  const { data: segments } = useSegments();
  const { data: lists } = useContactLists();

  const rows = results?.rows ?? [];
  const total = results?.total ?? 0;

  const brandName = useBrandName();

  const loadSaved = (a: SavedAudienceRow) => {
    setFilter(a.filter_definition ?? EMPTY_FILTER);
    setSelected(new Set());
  };

  return (
    <>
      <AppTopbar
        title={navLabel("Audience")}
        subtitle={t("audiencePage.subtitle", { brand: brandName })}
      />
      <main className="p-6 space-y-6 max-w-7xl w-full mx-auto pb-24">
        {/* KPI row */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <Kpi
            label={navLabel("Segments")}
            value={segments?.length ?? 0}
            icon={<Sparkles className="h-4 w-4" />}
            to="/segments"
          />
          <Kpi
            label={t("audiencePage.kpis.contactLists")}
            value={lists?.length ?? 0}
            icon={<ListChecks className="h-4 w-4" />}
            to="/contact-lists"
          />
          <Kpi
            label={t("audiencePage.kpis.savedAudiences")}
            value={saved?.length ?? 0}
            icon={<Save className="h-4 w-4" />}
          />
          <Kpi
            label={t("audiencePage.kpis.matches")}
            value={total}
            icon={<UsersRound className="h-4 w-4" />}
          />
        </div>

        <div className="grid grid-cols-1 xl:grid-cols-[280px_1fr] gap-6">
          {/* Sidebar: saved audiences */}
          <div className="rounded-control border border-[var(--control-border)] bg-card p-3 h-fit">
            <div className="flex items-center justify-between mb-2">
              <h2 className="text-md font-semibold">{t("audiencePage.saved.title")}</h2>
              <Badge variant="secondary" className="rounded-full text-xs tabular-nums">
                {new Intl.NumberFormat(locale).format(saved?.length ?? 0)}
              </Badge>
            </div>
            <ScrollArea className="h-[420px]">
              {(saved ?? []).length === 0 && (
                <p className="text-xs text-muted-foreground p-2">{t("audiencePage.saved.empty")}</p>
              )}
              <ul className="space-y-1">
                {(saved ?? []).map((a) => (
                  <SavedAudienceRow key={a.id} audience={a} onLoad={() => loadSaved(a)} />
                ))}
              </ul>
            </ScrollArea>
            <div className="mt-2 pt-2.5 border-t border-[var(--hairline)] space-y-2">
              <div className="grid grid-cols-2 gap-2">
                <Link to="/segments" className="block">
                  <Button variant="outline" size="sm" className="w-full h-8 rounded-full text-xs">
                    {navLabel("Segments")}
                  </Button>
                </Link>
                <Link to="/contact-lists" className="block">
                  <Button variant="outline" size="sm" className="w-full h-8 rounded-full text-xs">
                    {t("audiencePage.saved.lists")}
                  </Button>
                </Link>
              </div>
              <AudienceImportDialog
                trigger={
                  <Button
                    variant="light"
                    size="sm"
                    className="w-full h-8 rounded-full gap-1.5 text-xs"
                  >
                    <Upload className="h-3.5 w-3.5" /> {t("audienceImport.trigger")}
                  </Button>
                }
              />
            </div>
          </div>

          {/* Main */}
          <div className="space-y-4 min-w-0">
            <div className="rounded-control border border-[var(--control-border)] bg-card p-4">
              <AudienceFilterBuilder value={filter} onChange={setFilter} />
              <div className="flex items-center justify-between pt-3 mt-3 border-t border-[var(--hairline)] flex-wrap gap-2">
                <div className="text-base text-muted-foreground">
                  {isLoading ? (
                    t("audiencePage.results.searching")
                  ) : (
                    <Trans
                      t={t}
                      i18nKey="audiencePage.results.matching"
                      count={total}
                      values={{ formattedCount: new Intl.NumberFormat(locale).format(total) }}
                      components={{ b: <strong /> }}
                    />
                  )}
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <Button
                    variant="ghost"
                    size="sm"
                    className="h-8 rounded-full px-3 text-xs"
                    onClick={() => setFilter(EMPTY_FILTER)}
                  >
                    {t("audiencePage.actions.clear")}
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    className="h-8 rounded-full px-3 gap-1.5 text-xs"
                    onClick={() => {
                      downloadCSV(`audience-all-${Date.now()}.csv`, toCSV(rows));
                      toast.success(t("audiencePage.toasts.exported", { count: rows.length }));
                    }}
                  >
                    <Download className="h-3.5 w-3.5" /> {t("audiencePage.actions.exportAll")}
                  </Button>
                  <SaveAudienceDialog filter={filter} />
                  <Link to="/campaigns" search={{ audience: JSON.stringify(filter) } as never}>
                    <Button size="sm" className="h-8 rounded-full px-3.5 gap-1.5 text-xs">
                      <Play className="h-3.5 w-3.5" /> {t("audiencePage.actions.useInCampaign")}
                    </Button>
                  </Link>
                </div>
              </div>
            </div>

            <AudienceResultsTable
              rows={rows}
              total={total}
              loading={isLoading}
              selected={selected}
              onSelectedChange={setSelected}
            />
          </div>
        </div>

        <AudienceBulkBar rows={rows} selected={selected} onClear={() => setSelected(new Set())} />
      </main>
    </>
  );
}

function Kpi({
  label,
  value,
  icon,
  to,
}: {
  label: string;
  value: number;
  icon?: React.ReactNode;
  to?: string;
}) {
  const { i18n } = useTranslation("crm");
  const locale = i18n.language || "en";
  const body = (
    <KpiTile
      label={label}
      value={new Intl.NumberFormat(locale).format(Number(value))}
      icon={icon}
      className={to ? "transition-colors hover:bg-[var(--bg-row-hover)]" : undefined}
    />
  );
  if (to) return <Link to={to}>{body}</Link>;
  return body;
}

function SavedAudienceRow({
  audience,
  onLoad,
}: {
  audience: SavedAudienceRow;
  onLoad: () => void;
}) {
  const { t, i18n } = useTranslation(["crm", "common"]);
  const locale = i18n.language || "en";
  const upsert = useUpsertSavedAudience();
  const del = useDeleteSavedAudience();
  return (
    <li className="group flex items-center gap-1 rounded-control hover:bg-muted/50 px-1">
      <button className="flex-1 text-left px-2 py-1.5" onClick={onLoad}>
        <div className="flex items-center gap-1.5">
          {audience.is_favorite && <Star className="h-3 w-3 text-yellow-500 fill-yellow-500" />}
          <span className="text-base font-medium truncate">{audience.name}</span>
        </div>
        <div className="text-xs text-muted-foreground">
          {t("audiencePage.saved.conditionsCount", {
            count: audience.filter_definition?.conditions?.length ?? 0,
          })}
          {audience.member_count > 0 &&
            ` · ${new Intl.NumberFormat(locale).format(audience.member_count)}`}
        </div>
      </button>
      <Button
        variant="ghost"
        size="iconSM"
        className="opacity-0 group-hover:opacity-100 rounded-full"
        aria-label={
          audience.is_favorite
            ? t("audiencePage.saved.unfavoriteAria")
            : t("audiencePage.saved.favoriteAria")
        }
        onClick={() => upsert.mutate({ id: audience.id, is_favorite: !audience.is_favorite })}
      >
        <Star
          className={`h-3 w-3 ${audience.is_favorite ? "text-yellow-500 fill-yellow-500" : ""}`}
        />
      </Button>
      <Button
        variant="ghost"
        size="iconSM"
        className="opacity-0 group-hover:opacity-100 rounded-full text-muted-foreground hover:text-destructive"
        aria-label={t("common:actions.delete")}
        title={t("common:actions.delete")}
        onClick={async () => {
          if (await confirmDialog(t("audiencePage.saved.confirmDelete", { name: audience.name })))
            del.mutate(audience.id);
        }}
      >
        <Trash2 className="h-3 w-3" />
      </Button>
    </li>
  );
}

function SaveAudienceDialog({ filter }: { filter: AudienceFilter }) {
  const { t } = useTranslation(["crm", "common"]);
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const upsert = useUpsertSavedAudience();
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button
          variant="outline"
          size="sm"
          className="h-8 rounded-full px-3 gap-1.5 text-xs"
          disabled={filter.conditions.length === 0}
        >
          <Save className="h-3.5 w-3.5" /> {t("common:actions.save")}
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t("audiencePage.saveDialog.title")}</DialogTitle>
        </DialogHeader>
        <div className="space-y-3">
          <Input
            placeholder={t("audiencePage.saveDialog.namePlaceholder")}
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
          <Input
            placeholder={t("audiencePage.saveDialog.descriptionPlaceholder")}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
          />
          <div className="text-xs text-muted-foreground">
            <Trans
              t={t}
              i18nKey="audiencePage.saveDialog.summary"
              count={filter.conditions.length}
              values={{
                count: filter.conditions.length,
                logic:
                  filter.logic === "OR"
                    ? t("audiencePage.saveDialog.logicOr")
                    : t("audiencePage.saveDialog.logicAnd"),
              }}
              components={{ b: <strong /> }}
            />
          </div>
        </div>
        <DialogFooter>
          <Button variant="ghost" className="rounded-full" onClick={() => setOpen(false)}>
            {t("common:actions.cancel")}
          </Button>
          <Button
            className="rounded-full"
            disabled={!name.trim() || upsert.isPending}
            onClick={() =>
              upsert.mutate(
                {
                  name: name.trim(),
                  description: description.trim() || null,
                  filter_definition: filter,
                },
                {
                  onSuccess: () => {
                    toast.success(t("audiencePage.toasts.saved"));
                    setOpen(false);
                    setName("");
                    setDescription("");
                  },
                  onError: (e) =>
                    toast.error((e as Error).message || t("common:status.somethingWrong")),
                },
              )
            }
          >
            {t("audiencePage.saveDialog.submit")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
