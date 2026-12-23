import { confirmDialog } from "@/components/ui/confirm-dialog-host";
import { useEffect, useMemo, useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useTranslation } from "react-i18next";
import { motion, AnimatePresence } from "framer-motion";
import {
  LayoutDashboard,
  Plus,
  Trash2,
  Save,
  RotateCcw,
  Copy,
  Settings2,
  GripVertical,
  Maximize2,
  Users,
  Lock,
  Globe,
  Star,
  Pencil,
  Check,
  X,
  Layers,
} from "lucide-react";
import { BiMetricWidget } from "./bi-metric-widget";
import { WidgetLibrary } from "./widget-library";
import { useWorkspaceRole } from "@/hooks/use-workspace-role";
import {
  listDashboards,
  createDashboard,
  updateDashboard,
  deleteDashboard,
  cloneDashboard,
  listWidgets,
  upsertWidget,
  deleteWidget,
  saveDashboardLayout,
  resetDashboardLayout,
} from "@/lib/bi/bi.functions";
import type { WidgetType, MetricKey } from "@/lib/bi/types";
import { SelectMenu } from "@/components/ui/select-menu";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { FilterChip } from "@/components/ui/filter-chip";

interface Props {
  workspaceId: string;
}

type Widget = {
  id: string;
  title: string;
  type: string;
  data_source: string;
  config: { unit?: string } | null;
  position: { x: number; y: number } | null;
  size: { w: number; h: number } | null;
  sort_order: number;
};

const SIZE_PRESETS: Array<{
  id: string;
  labelKey:
    | "dashboardManager.sizes.sm"
    | "dashboardManager.sizes.md"
    | "dashboardManager.sizes.lg"
    | "dashboardManager.sizes.xl";
  w: number;
  h: number;
}> = [
  { id: "sm", labelKey: "dashboardManager.sizes.sm", w: 3, h: 2 },
  { id: "md", labelKey: "dashboardManager.sizes.md", w: 4, h: 3 },
  { id: "lg", labelKey: "dashboardManager.sizes.lg", w: 6, h: 3 },
  { id: "xl", labelKey: "dashboardManager.sizes.xl", w: 12, h: 4 },
];

const VIS_ICON = { private: Lock, workspace: Users, public: Globe } as const;

export function DashboardManager({ workspaceId }: Props) {
  const { t } = useTranslation(["dashboard", "common"]);
  const qc = useQueryClient();
  const { isAdmin, canPublishDashboards } = useWorkspaceRole(workspaceId);

  const listD = useServerFn(listDashboards);
  const createD = useServerFn(createDashboard);
  const updateD = useServerFn(updateDashboard);
  const deleteD = useServerFn(deleteDashboard);
  const cloneD = useServerFn(cloneDashboard);
  const listW = useServerFn(listWidgets);
  const upsertW = useServerFn(upsertWidget);
  const deleteW = useServerFn(deleteWidget);
  const saveL = useServerFn(saveDashboardLayout);
  const resetL = useServerFn(resetDashboardLayout);

  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [editMode, setEditMode] = useState(false);
  const [libraryOpen, setLibraryOpen] = useState(false);
  const [showNewDashboard, setShowNewDashboard] = useState(false);
  const [newName, setNewName] = useState("");
  const [newVisibility, setNewVisibility] = useState<"private" | "workspace">("private");
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renameValue, setRenameValue] = useState("");

  const { data: dashboards } = useQuery({
    queryKey: ["bi.dashboards", workspaceId],
    enabled: !!workspaceId,
    queryFn: () => listD({ data: { workspaceId } }),
  });

  useEffect(() => {
    if (!selectedId && dashboards && dashboards.length > 0) setSelectedId(dashboards[0].id);
  }, [dashboards, selectedId]);

  const selected = useMemo(
    () => (dashboards ?? []).find((d) => d.id === selectedId),
    [dashboards, selectedId],
  );

  const { data: widgets } = useQuery({
    queryKey: ["bi.widgets", selectedId],
    enabled: !!selectedId,
    queryFn: () => listW({ data: { dashboardId: selectedId! } }),
  });

  const [localWidgets, setLocalWidgets] = useState<Widget[]>([]);
  const [dirty, setDirty] = useState(false);
  useEffect(() => {
    setLocalWidgets(
      ((widgets ?? []) as Widget[])
        .slice()
        .sort((a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0)),
    );
    setDirty(false);
  }, [widgets]);

  const invalidateDashboards = () =>
    qc.invalidateQueries({ queryKey: ["bi.dashboards", workspaceId] });
  const invalidateWidgets = () => qc.invalidateQueries({ queryKey: ["bi.widgets", selectedId] });

  const createMut = useMutation({
    mutationFn: (input: { name: string; visibility: "private" | "workspace" | "public" }) =>
      createD({ data: { workspaceId, name: input.name, visibility: input.visibility } }),
    onSuccess: (row) => {
      setShowNewDashboard(false);
      setNewName("");
      setNewVisibility("private");
      invalidateDashboards();
      setSelectedId(row.id);
    },
  });
  const renameMut = useMutation({
    mutationFn: (input: { id: string; name: string }) =>
      updateD({ data: { id: input.id, name: input.name } }),
    onSuccess: () => {
      setRenamingId(null);
      invalidateDashboards();
    },
  });
  const setDefaultMut = useMutation({
    mutationFn: (id: string) => updateD({ data: { id, isDefault: true } }),
    onSuccess: invalidateDashboards,
  });
  const setVisibilityMut = useMutation({
    mutationFn: (input: { id: string; visibility: "private" | "workspace" | "public" }) =>
      updateD({ data: { id: input.id, visibility: input.visibility } }),
    onSuccess: invalidateDashboards,
  });
  const deleteDashboardMut = useMutation({
    mutationFn: (id: string) => deleteD({ data: { id } }),
    onSuccess: () => {
      setSelectedId(null);
      invalidateDashboards();
    },
  });
  const cloneDashboardMut = useMutation({
    mutationFn: (id: string) => cloneD({ data: { id } }),
    onSuccess: (row) => {
      setSelectedId(row.id);
      invalidateDashboards();
    },
  });

  const addWidgetMut = useMutation({
    mutationFn: (w: { title: string; type: WidgetType; dataSource: string; unit: string }) => {
      const y = Math.max(0, ...localWidgets.map((lw) => (lw.position?.y ?? 0) + (lw.size?.h ?? 3)));
      return upsertW({
        data: {
          workspaceId,
          dashboardId: selectedId!,
          type: w.type,
          title: w.title,
          dataSource: w.dataSource as MetricKey,
          config: { unit: w.unit },
          position: { x: 0, y },
          size: { w: 4, h: 3 },
        },
      });
    },
    onSuccess: () => {
      setLibraryOpen(false);
      invalidateWidgets();
    },
  });

  const deleteWidgetMut = useMutation({
    mutationFn: (id: string) => deleteW({ data: { id } }),
    onSuccess: invalidateWidgets,
  });

  const saveLayoutMut = useMutation({
    mutationFn: () =>
      saveL({
        data: {
          dashboardId: selectedId!,
          widgets: localWidgets.map((w, i) => ({
            id: w.id,
            position: w.position ?? { x: 0, y: 0 },
            size: w.size ?? { w: 4, h: 3 },
            sortOrder: i,
          })),
        },
      }),
    onSuccess: () => {
      setDirty(false);
      invalidateWidgets();
    },
  });

  const resetLayoutMut = useMutation({
    mutationFn: () => resetL({ data: { dashboardId: selectedId! } }),
    onSuccess: () => {
      setDirty(false);
      invalidateWidgets();
    },
  });

  const changeSize = (id: string, w: number, h: number) => {
    setLocalWidgets((prev) => prev.map((lw) => (lw.id === id ? { ...lw, size: { w, h } } : lw)));
    setDirty(true);
  };

  const [dragId, setDragId] = useState<string | null>(null);
  const onDragStart = (id: string) => setDragId(id);
  const onDropOn = (targetId: string) => {
    if (!dragId || dragId === targetId) return;
    setLocalWidgets((prev) => {
      const from = prev.findIndex((w) => w.id === dragId);
      const to = prev.findIndex((w) => w.id === targetId);
      if (from < 0 || to < 0) return prev;
      const next = prev.slice();
      const [moved] = next.splice(from, 1);
      next.splice(to, 0, moved);
      return next;
    });
    setDragId(null);
    setDirty(true);
  };

  return (
    <div className="grid gap-4 lg:grid-cols-[280px_1fr]">
      {/* Sidebar */}
      <aside className="layer-2 flex flex-col max-h-[80vh]">
        <div className="p-4 border-b border-border flex items-center justify-between">
          <div className="flex items-center gap-2">
            <LayoutDashboard className="h-4 w-4 text-primary" />
            <h3 className="font-display font-semibold text-base">{t("dashboardManager.title")}</h3>
          </div>
          <Button
            variant="ghost"
            size="iconSM"
            className="rounded-full"
            onClick={() => setShowNewDashboard((s) => !s)}
            title={t("dashboardManager.newTitle")}
            aria-label={t("dashboardManager.newTitle")}
          >
            <Plus className="h-4 w-4" />
          </Button>
        </div>
        {showNewDashboard && (
          <div className="p-3 border-b border-border space-y-2 bg-surface-elevated/50">
            <Input
              autoFocus
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              placeholder={t("dashboardManager.namePlaceholder")}
              className="w-full h-9 px-3"
            />
            <div className="flex gap-1">
              <FilterChip
                active={newVisibility === "private"}
                onClick={() => setNewVisibility("private")}
                className="flex-1 justify-center gap-1"
              >
                <Lock className="h-3 w-3" /> {t("dashboardManager.visibility.private")}
              </FilterChip>
              <FilterChip
                active={newVisibility === "workspace"}
                onClick={() => canPublishDashboards && setNewVisibility("workspace")}
                disabled={!canPublishDashboards}
                title={canPublishDashboards ? "" : t("dashboardManager.adminOnlyOrgTip")}
                className="flex-1 justify-center gap-1 disabled:cursor-not-allowed disabled:opacity-50"
              >
                <Users className="h-3 w-3" /> {t("dashboardManager.visibility.workspace")}
              </FilterChip>
            </div>
            <Button
              size="sm"
              disabled={!newName || createMut.isPending}
              onClick={() => createMut.mutate({ name: newName, visibility: newVisibility })}
              className="w-full rounded-full"
            >
              {t("dashboardManager.createBtn")}
            </Button>
          </div>
        )}
        <ul className="flex-1 overflow-auto py-1">
          {(dashboards ?? []).map((d) => {
            const Icon = VIS_ICON[(d.visibility ?? "workspace") as keyof typeof VIS_ICON];
            const active = d.id === selectedId;
            const canEdit = d.visibility === "private" || isAdmin;
            return (
              <li key={d.id}>
                <div
                  className={`group flex items-center gap-1 px-3 py-2 text-base cursor-pointer border-l-2 transition-colors ${active ? "bg-surface-elevated border-primary" : "border-transparent hover:bg-surface-elevated/60"}`}
                  onClick={() => {
                    setSelectedId(d.id);
                    setEditMode(false);
                  }}
                >
                  <Icon className="h-3.5 w-3.5 text-muted-foreground shrink-0" />
                  {renamingId === d.id ? (
                    <Input
                      autoFocus
                      value={renameValue}
                      onChange={(e) => setRenameValue(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") renameMut.mutate({ id: d.id, name: renameValue });
                        if (e.key === "Escape") setRenamingId(null);
                      }}
                      onClick={(e) => e.stopPropagation()}
                      className="flex-1 min-w-0 text-xs h-9 px-3"
                    />
                  ) : (
                    <span className="flex-1 min-w-0 truncate">{d.name}</span>
                  )}
                  {d.is_default && <Star className="h-3 w-3 text-yellow-500 shrink-0" />}
                  {canEdit && renamingId !== d.id && (
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        setRenamingId(d.id);
                        setRenameValue(d.name);
                      }}
                      className="opacity-0 group-hover:opacity-100 p-0.5 hover:bg-[var(--bg-row-hover)] rounded"
                    >
                      <Pencil className="h-3 w-3" />
                    </button>
                  )}
                </div>
              </li>
            );
          })}
          {dashboards && dashboards.length === 0 && (
            <li className="px-3 py-6 text-center text-xs text-muted-foreground">
              {t("dashboardManager.emptyList")}
            </li>
          )}
        </ul>
      </aside>

      {/* Main */}
      <section className="layer-2 min-h-[70vh] flex flex-col">
        {selected ? (
          <>
            <header className="p-4 border-b border-border flex items-center justify-between flex-wrap gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <h2 className="font-display font-semibold truncate">{selected.name}</h2>
                <Badge variant="neutral" className="gap-1 uppercase text-[11px]">
                  {selected.visibility === "private" ? (
                    <>
                      <Lock className="h-3 w-3" />
                      {t("dashboardManager.visibility.private")}
                    </>
                  ) : selected.visibility === "workspace" ? (
                    <>
                      <Users className="h-3 w-3" />
                      {t("dashboardManager.visibility.workspace")}
                    </>
                  ) : (
                    <>
                      <Globe className="h-3 w-3" />
                      {t("dashboardManager.visibility.public")}
                    </>
                  )}
                </Badge>
                {dirty && (
                  <span className="text-xs text-amber-500 font-medium">
                    {t("dashboardManager.unsavedChanges")}
                  </span>
                )}
              </div>
              <div className="flex items-center gap-1">
                {editMode && (
                  <>
                    <Button
                      size="sm"
                      variant="outline"
                      className="rounded-full"
                      onClick={() => setLibraryOpen(true)}
                    >
                      <Plus className="h-3.5 w-3.5" /> {t("dashboardManager.addWidgetBtn")}
                    </Button>
                    <Button
                      size="sm"
                      className="rounded-full"
                      disabled={!dirty || saveLayoutMut.isPending}
                      onClick={() => saveLayoutMut.mutate()}
                    >
                      <Save className="h-3.5 w-3.5" /> {t("dashboardManager.saveLayout")}
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      className="rounded-full"
                      onClick={async () => {
                        if (await confirmDialog(t("dashboardManager.restoreConfirm")))
                          resetLayoutMut.mutate();
                      }}
                    >
                      <RotateCcw className="h-3.5 w-3.5" /> {t("dashboardManager.restoreDefault")}
                    </Button>
                  </>
                )}
                <Button
                  size="sm"
                  className="rounded-full"
                  variant={editMode ? "default" : "outline"}
                  onClick={() => setEditMode((m) => !m)}
                >
                  <Settings2 className="h-3.5 w-3.5" />{" "}
                  {editMode ? t("dashboardManager.doneEditing") : t("common:actions.edit")}
                </Button>
                <div className="relative group">
                  <Button
                    variant="ghost"
                    size="iconSM"
                    className="rounded-full"
                    aria-label={t("dashboardManager.actionsAria")}
                  >
                    <Layers className="h-4 w-4" />
                  </Button>
                  <div className="elevated-float absolute right-0 top-full mt-1 z-10 hidden group-hover:block min-w-[200px] p-1.5 text-base">
                    <button
                      onClick={() => cloneDashboardMut.mutate(selected.id)}
                      className="menu-row w-full text-left gap-2"
                    >
                      <Copy className="h-3.5 w-3.5" />
                      {t("dashboardManager.clone")}
                    </button>
                    <button
                      onClick={() => setDefaultMut.mutate(selected.id)}
                      className="menu-row w-full text-left gap-2"
                    >
                      <Star className="h-3.5 w-3.5" />
                      {t("dashboardManager.setDefault")}
                    </button>
                    {isAdmin && (
                      <>
                        <button
                          onClick={() =>
                            setVisibilityMut.mutate({ id: selected.id, visibility: "private" })
                          }
                          className="menu-row w-full text-left gap-2"
                        >
                          <Lock className="h-3.5 w-3.5" />
                          {t("dashboardManager.makePersonal")}
                        </button>
                        <button
                          onClick={() =>
                            setVisibilityMut.mutate({ id: selected.id, visibility: "workspace" })
                          }
                          className="menu-row w-full text-left gap-2"
                        >
                          <Users className="h-3.5 w-3.5" />
                          {t("dashboardManager.shareWithOrg")}
                        </button>
                      </>
                    )}
                    <button
                      onClick={async () => {
                        if (
                          await confirmDialog(
                            t("dashboardManager.confirmDelete", { name: selected.name }),
                          )
                        )
                          deleteDashboardMut.mutate(selected.id);
                      }}
                      className="menu-row menu-row-danger w-full text-left gap-2"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      {t("common:actions.delete")}
                    </button>
                  </div>
                </div>
              </div>
            </header>

            <div className="flex-1 overflow-auto p-4">
              {localWidgets.length === 0 ? (
                <div className="flex flex-col items-center justify-center h-full min-h-[400px] text-center gap-3">
                  <LayoutDashboard className="h-10 w-10 text-muted-foreground/50" />
                  <div>
                    <p className="font-medium">{t("dashboardManager.emptyDashboardTitle")}</p>
                    <p className="text-base text-muted-foreground">
                      {t("dashboardManager.emptyDashboardDesc")}
                    </p>
                  </div>
                  <Button
                    onClick={() => {
                      setEditMode(true);
                      setLibraryOpen(true);
                    }}
                  >
                    <Plus className="h-4 w-4" /> {t("dashboardManager.addFirstWidget")}
                  </Button>
                </div>
              ) : (
                <div className="grid grid-cols-12 gap-3 auto-rows-[80px]">
                  <AnimatePresence>
                    {localWidgets.map((w) => {
                      const size = w.size ?? { w: 4, h: 3 };
                      const unit =
                        (w.config?.unit as "count" | "currency" | "percent" | undefined) ?? "count";
                      const chartType =
                        (w.type as "kpi" | "line" | "area" | "bar" | "number") ?? "kpi";
                      return (
                        <motion.div
                          key={w.id}
                          layout
                          initial={{ opacity: 0, scale: 0.96 }}
                          animate={{ opacity: 1, scale: 1 }}
                          exit={{ opacity: 0, scale: 0.96 }}
                          transition={{ type: "spring", stiffness: 300, damping: 30 }}
                          draggable={editMode}
                          onDragStart={() => onDragStart(w.id)}
                          onDragOver={(e) => e.preventDefault()}
                          onDrop={() => onDropOn(w.id)}
                          className={`relative col-span-${size.w} row-span-${size.h} min-h-[160px]`}
                          style={{
                            gridColumn: `span ${Math.min(12, size.w)} / span ${Math.min(12, size.w)}`,
                            gridRow: `span ${Math.min(6, size.h)} / span ${Math.min(6, size.h)}`,
                          }}
                        >
                          {editMode && (
                            <div className="absolute inset-0 z-10 rounded-control border-2 border-dashed border-primary/40 bg-primary/5 pointer-events-none" />
                          )}
                          <BiMetricWidget
                            workspaceId={workspaceId}
                            metric={w.data_source as MetricKey}
                            title={w.title}
                            chart={chartType}
                            unit={unit}
                            className="h-full"
                          />
                          {editMode && (
                            <div className="absolute top-2 right-2 z-20 elevated-float flex items-center gap-1 p-1">
                              <GripVertical className="h-3.5 w-3.5 text-muted-foreground cursor-grab" />
                              <SelectMenu
                                value={
                                  SIZE_PRESETS.find((s) => s.w === size.w && s.h === size.h)?.id ??
                                  "md"
                                }
                                onChange={(e) => {
                                  const p = SIZE_PRESETS.find((s) => s.id === e.target.value);
                                  if (p) changeSize(w.id, p.w, p.h);
                                }}
                                className="h-8 text-xs"
                                title={t("dashboardManager.resizeTitle")}
                              >
                                {SIZE_PRESETS.map((p) => (
                                  <option key={p.id} value={p.id}>
                                    {t(p.labelKey)}
                                  </option>
                                ))}
                              </SelectMenu>
                              <Button
                                variant="ghost"
                                size="iconXS"
                                onClick={() => deleteWidgetMut.mutate(w.id)}
                                className="text-rose-500"
                                title={t("dashboardManager.removeWidgetTitle")}
                                aria-label={t("dashboardManager.removeWidgetTitle")}
                              >
                                <Trash2 className="h-3 w-3" />
                              </Button>
                            </div>
                          )}
                        </motion.div>
                      );
                    })}
                  </AnimatePresence>
                </div>
              )}
            </div>
          </>
        ) : (
          <div className="flex flex-col items-center justify-center h-full min-h-[400px] text-center gap-3 p-6">
            <LayoutDashboard className="h-10 w-10 text-muted-foreground/50" />
            <p className="text-base text-muted-foreground">
              {t("dashboardManager.selectDashboardEmpty")}
            </p>
          </div>
        )}
      </section>

      <WidgetLibrary
        open={libraryOpen}
        onClose={() => setLibraryOpen(false)}
        onAdd={(w) => addWidgetMut.mutate(w)}
      />
    </div>
  );
}
