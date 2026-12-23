import { createFileRoute } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import type { TFunction } from "i18next";
import { Users, Plus, Pencil, Trash2, Copy, RefreshCw, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { AppTopbar } from "@/components/app/app-topbar";
import { useNavLabel } from "@/lib/i18n/nav-label";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { EmptyState } from "@/shared/components/empty-state";
import { SearchBox } from "@/shared/components/search-box";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { supabase } from "@/integrations/supabase/client";
import { useCurrentWorkspace } from "@/hooks/use-workspace";
import { useTenantTimezone } from "@/hooks/use-timezone";
import { formatInTimezone } from "@/lib/datetime/timezone";
import {
  useSegments,
  useUpsertSegment,
  useDeleteSegment,
  useMarketingRealtime,
  type SegmentRow,
} from "@/hooks/use-marketing";
import { SegmentEditorDialog } from "@/components/app/segments/segment-editor-dialog";
import {
  countSegmentMembers,
  type SegmentCondition,
  type SegmentFilterDefinition,
} from "@/lib/marketing/segment-filters";

export const Route = createFileRoute("/_authenticated/segments")({
  component: SegmentsPage,
});

function normalizeDef(def: unknown): SegmentFilterDefinition {
  if (!def || typeof def !== "object") return { logic: "AND", conditions: [] };
  const raw = def as { logic?: string; conditions?: unknown };
  return {
    logic: raw.logic === "OR" ? "OR" : "AND",
    conditions: Array.isArray(raw.conditions) ? (raw.conditions as SegmentCondition[]) : [],
  };
}

function describeSegmentCondition(
  c: SegmentCondition,
  t: TFunction<["crm", "common"]>,
  locale: string,
): string {
  switch (c.field) {
    case "tags": {
      const vals = c.values.filter(Boolean).join(", ") || "—";
      if (c.op === "contains_any") return t("segmentsPage.conditions.tagsAny", { values: vals });
      if (c.op === "contains_all") return t("segmentsPage.conditions.tagsAll", { values: vals });
      return t("segmentsPage.conditions.tagsNone", { values: vals });
    }
    case "last_seen_at": {
      if (c.op === "never") return t("segmentsPage.conditions.neverActive");
      if (c.op === "ever") return t("segmentsPage.conditions.everActive");
      const days = c.days ?? 0;
      const formattedCount = new Intl.NumberFormat(locale).format(days);
      if (c.op === "within_days") {
        return t("segmentsPage.conditions.activeWithinDays", { count: days, formattedCount });
      }
      return t("segmentsPage.conditions.inactiveMoreThanDays", { count: days, formattedCount });
    }
    case "lifecycle_stage":
      return c.op === "is"
        ? t("segmentsPage.conditions.lifecycleIs", { value: c.value })
        : t("segmentsPage.conditions.lifecycleIsNot", { value: c.value });
    case "customer_status":
      return c.op === "is"
        ? t("segmentsPage.conditions.statusIs", { value: c.value })
        : t("segmentsPage.conditions.statusIsNot", { value: c.value });
    case "source":
      return c.op === "is"
        ? t("segmentsPage.conditions.sourceIs", { value: c.value })
        : t("segmentsPage.conditions.sourceIsNot", { value: c.value });
    case "do_not_contact":
      return c.value ? t("segmentsPage.conditions.dncOn") : t("segmentsPage.conditions.dncOff");
    case "custom_field": {
      if (c.op === "equals") {
        return t("segmentsPage.conditions.customFieldEquals", { key: c.key, value: c.value });
      }
      if (c.op === "not_equals") {
        return t("segmentsPage.conditions.customFieldNotEquals", { key: c.key, value: c.value });
      }
      return t("segmentsPage.conditions.customFieldContains", { key: c.key, value: c.value });
    }
    default:
      return t("segmentsPage.conditions.unknown");
  }
}

function SegmentsPage() {
  useMarketingRealtime();
  const { t, i18n } = useTranslation(["crm", "common"]);
  const navLabel = useNavLabel();
  const locale = i18n.language || "en";
  const tz = useTenantTimezone();
  const { active } = useCurrentWorkspace();
  const { data: segments, isLoading } = useSegments();
  const upsert = useUpsertSegment();
  const del = useDeleteSegment();

  const [search, setSearch] = useState("");
  const [editorOpen, setEditorOpen] = useState(false);
  const [editing, setEditing] = useState<SegmentRow | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<SegmentRow | null>(null);
  const [recomputingId, setRecomputingId] = useState<string | null>(null);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = segments ?? [];
    if (!q) return list;
    return list.filter(
      (s) => s.name.toLowerCase().includes(q) || (s.description ?? "").toLowerCase().includes(q),
    );
  }, [segments, search]);

  function openNew() {
    setEditing(null);
    setEditorOpen(true);
  }

  function openEdit(s: SegmentRow) {
    setEditing(s);
    setEditorOpen(true);
  }

  async function handleDuplicate(s: SegmentRow) {
    if (!active) return;
    try {
      await upsert.mutateAsync({
        workspace_id: active.id,
        name: t("segmentsPage.copyName", { name: s.name }),
        description: s.description,
        color: s.color,
        icon: s.icon,
        filter_definition: s.filter_definition,
        is_dynamic: s.is_dynamic,
        member_count: s.member_count,
      });
      toast.success(t("segmentsPage.toasts.duplicated"));
    } catch (e) {
      toast.error(e instanceof Error ? e.message : t("segmentsPage.toasts.duplicateFailed"));
    }
  }

  async function handleRecompute(s: SegmentRow) {
    if (!active) return;
    setRecomputingId(s.id);
    try {
      const def = normalizeDef(s.filter_definition);
      const count = await countSegmentMembers(supabase, active.id, def);
      // Plain UPDATE, not upsert: an upsert builds an INSERT row first and fails the
      // NOT NULL check on `name` even though the segment already exists.
      const { error: updErr } = await supabase
        .from("customer_segments")
        .update({ member_count: count, last_computed_at: new Date().toISOString() })
        .eq("id", s.id)
        .eq("workspace_id", active.id);
      if (updErr) throw updErr;
      toast.success(
        t("segmentsPage.toasts.recomputed", {
          count,
          formattedCount: new Intl.NumberFormat(locale).format(count),
        }),
      );
    } catch (e) {
      // Supabase errors are plain objects, not Error instances, so read .message directly.
      const msg =
        e instanceof Error
          ? e.message
          : typeof (e as { message?: unknown })?.message === "string"
            ? (e as { message: string }).message
            : "";
      toast.error(
        msg
          ? t("segmentsPage.toasts.recomputeFailedWithReason", { reason: msg })
          : t("segmentsPage.toasts.recomputeFailed"),
      );
    } finally {
      setRecomputingId(null);
    }
  }

  async function handleDelete() {
    if (!confirmDelete) return;
    try {
      await del.mutateAsync(confirmDelete.id);
      toast.success(t("segmentsPage.toasts.deleted"));
      setConfirmDelete(null);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : t("segmentsPage.toasts.deleteFailed"));
    }
  }

  return (
    <>
      <AppTopbar
        title={navLabel("Segments")}
        subtitle={t("segmentsPage.subtitle")}
        actions={
          <Button size="sm" onClick={openNew}>
            <Plus className="h-4 w-4" /> {t("segmentsPage.newSegment")}
          </Button>
        }
      />
      <main className="p-6 space-y-6 max-w-7xl w-full mx-auto">
        <SearchBox
          value={search}
          onChange={setSearch}
          placeholder={t("segmentsPage.searchPlaceholder")}
          className="max-w-sm"
        />

        {isLoading ? (
          <div className="text-base text-muted-foreground">{t("segmentsPage.loading")}</div>
        ) : filtered.length === 0 ? (
          <div className="rounded-control border border-[var(--hairline)] bg-[var(--bg-layer-2)]">
            <EmptyState
              icon={Users}
              variant={search.trim() ? "filter" : "default"}
              title={
                search.trim() ? t("segmentsPage.empty.noMatches") : t("segmentsPage.empty.title")
              }
              description={t("segmentsPage.empty.description")}
              action={
                search.trim() ? (
                  <Button
                    size="sm"
                    variant="outline"
                    className="h-9 rounded-full px-4"
                    onClick={() => setSearch("")}
                  >
                    {t("common:actions.clear", { defaultValue: "Clear" })}
                  </Button>
                ) : (
                  <Button size="sm" className="h-9 rounded-full px-5" onClick={openNew}>
                    <Plus className="h-4 w-4" /> {t("segmentsPage.empty.createFirst")}
                  </Button>
                )
              }
            />
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {filtered.map((s) => {
              const def = normalizeDef(s.filter_definition);
              const preview = def.conditions
                .slice(0, 3)
                .map((cond) => describeSegmentCondition(cond, t, locale));
              const extra = def.conditions.length - preview.length;
              return (
                <div
                  key={s.id}
                  className="rounded-control border border-[var(--control-border)] bg-card p-4 flex flex-col gap-3"
                >
                  <div className="flex items-center gap-2.5">
                    <div
                      className="w-9 h-9 rounded-full grid place-items-center text-base font-semibold shrink-0"
                      style={{
                        background: s.color ? `${s.color}22` : "hsl(var(--accent) / 0.1)",
                        color: s.color ?? "hsl(var(--accent))",
                      }}
                    >
                      {s.name[0]?.toUpperCase()}
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="font-medium truncate">{s.name}</div>
                      <div className="text-xs text-muted-foreground">
                        {t("segmentsPage.card.members", {
                          count: s.member_count,
                          formattedCount: new Intl.NumberFormat(locale).format(s.member_count),
                        })}
                      </div>
                    </div>
                    <Badge
                      variant={s.is_dynamic ? "default" : "secondary"}
                      className="rounded-full text-[11px] shrink-0"
                    >
                      {s.is_dynamic
                        ? t("segmentsPage.card.dynamic")
                        : t("segmentsPage.card.static")}
                    </Badge>
                  </div>

                  {s.description && (
                    <div className="text-xs text-muted-foreground line-clamp-2">
                      {s.description}
                    </div>
                  )}

                  <div className="space-y-1 text-xs text-muted-foreground">
                    {preview.length === 0 ? (
                      <div className="italic">{t("segmentsPage.card.noFilters")}</div>
                    ) : (
                      preview.map((line, i) => (
                        <div key={i} className="truncate">
                          • {line}
                        </div>
                      ))
                    )}
                    {extra > 0 && <div>{t("segmentsPage.card.moreRules", { count: extra })}</div>}
                    {def.conditions.length > 1 && (
                      <div className="uppercase text-[11px]">
                        {def.logic === "OR"
                          ? t("segmentsPage.card.matchAny")
                          : t("segmentsPage.card.matchAll")}
                      </div>
                    )}
                  </div>

                  <div className="mt-auto flex items-center justify-between border-t border-[var(--hairline)] pt-3">
                    <div className="text-xs text-muted-foreground">
                      {s.last_computed_at
                        ? t("segmentsPage.card.updatedAt", {
                            date: formatInTimezone(s.last_computed_at, tz, {}, locale),
                          })
                        : t("segmentsPage.card.notComputed")}
                    </div>
                    <div className="flex items-center gap-1">
                      <Button
                        size="iconSM"
                        variant="ghost"
                        className="rounded-full"
                        title={t("segmentsPage.card.recomputeTitle")}
                        aria-label={t("segmentsPage.card.recomputeTitle")}
                        disabled={recomputingId === s.id}
                        onClick={() => handleRecompute(s)}
                      >
                        {recomputingId === s.id ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <RefreshCw className="h-3.5 w-3.5" />
                        )}
                      </Button>
                      <Button
                        size="iconSM"
                        variant="ghost"
                        className="rounded-full"
                        title={t("segmentsPage.card.duplicateTitle")}
                        aria-label={t("segmentsPage.card.duplicateTitle")}
                        onClick={() => handleDuplicate(s)}
                      >
                        <Copy className="h-3.5 w-3.5" />
                      </Button>
                      <Button
                        size="iconSM"
                        variant="ghost"
                        className="rounded-full"
                        title={t("common:actions.edit")}
                        aria-label={t("common:actions.edit")}
                        onClick={() => openEdit(s)}
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </Button>
                      <Button
                        size="iconSM"
                        variant="ghost"
                        className="rounded-full text-destructive"
                        title={t("common:actions.delete")}
                        aria-label={t("common:actions.delete")}
                        onClick={() => setConfirmDelete(s)}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </main>

      <SegmentEditorDialog open={editorOpen} onOpenChange={setEditorOpen} segment={editing} />

      <AlertDialog open={!!confirmDelete} onOpenChange={(o) => !o && setConfirmDelete(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t("segmentsPage.deleteDialog.title")}</AlertDialogTitle>
            <AlertDialogDescription>
              {t("segmentsPage.deleteDialog.description", { name: confirmDelete?.name ?? "" })}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel className="rounded-full">
              {t("common:actions.cancel")}
            </AlertDialogCancel>
            <AlertDialogAction
              onClick={handleDelete}
              className="rounded-full bg-destructive text-destructive-foreground"
            >
              {t("common:actions.delete")}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
