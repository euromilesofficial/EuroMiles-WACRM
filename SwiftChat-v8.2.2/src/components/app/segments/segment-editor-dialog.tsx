import { useEffect, useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Trans, useTranslation } from "react-i18next";
import { Plus, Trash2, Users, Loader2 } from "lucide-react";
import { toast } from "sonner";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { Badge } from "@/components/ui/badge";
import { supabase } from "@/integrations/supabase/client";
import { useCurrentWorkspace } from "@/hooks/use-workspace";
import { useUpsertSegment, type SegmentRow } from "@/hooks/use-marketing";
import {
  type SegmentCondition,
  type SegmentFilterDefinition,
  EMPTY_DEFINITION,
  countSegmentMembers,
} from "@/lib/marketing/segment-filters";
import { cn } from "@/lib/utils";

type Props = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  segment?: SegmentRow | null;
};

const FIELD_LABEL_KEYS = {
  tags: "segmentDialog.fields.tag",
  last_seen_at: "segmentDialog.fields.lastActivity",
  lifecycle_stage: "segmentDialog.fields.lifecycleStage",
  customer_status: "segmentDialog.fields.customerStatus",
  source: "segmentDialog.fields.source",
  do_not_contact: "segmentDialog.fields.doNotContact",
  custom_field: "segmentDialog.fields.customField",
} as const satisfies Record<SegmentCondition["field"], string>;

const DEFAULT_CONDITION: Record<SegmentCondition["field"], SegmentCondition> = {
  tags: { field: "tags", op: "contains_any", values: [] },
  last_seen_at: { field: "last_seen_at", op: "within_days", days: 30 },
  lifecycle_stage: { field: "lifecycle_stage", op: "is", value: "lead" },
  customer_status: { field: "customer_status", op: "is", value: "active" },
  source: { field: "source", op: "is", value: "" },
  do_not_contact: { field: "do_not_contact", op: "is", value: false },
  custom_field: { field: "custom_field", op: "equals", key: "", value: "" },
};

function normalizeDefinition(def: unknown): SegmentFilterDefinition {
  if (!def || typeof def !== "object") return { ...EMPTY_DEFINITION };
  const raw = def as { logic?: string; conditions?: unknown };
  const conditions = Array.isArray(raw.conditions) ? (raw.conditions as SegmentCondition[]) : [];
  const logic = raw.logic === "OR" ? "OR" : "AND";
  return { logic, conditions };
}

export function SegmentEditorDialog({ open, onOpenChange, segment }: Props) {
  const { t, i18n } = useTranslation(["crm", "common"]);
  const locale = i18n.language || "en";
  const { active } = useCurrentWorkspace();
  const upsert = useUpsertSegment();

  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [isDynamic, setIsDynamic] = useState(true);
  const [definition, setDefinition] = useState<SegmentFilterDefinition>({ ...EMPTY_DEFINITION });

  // Reset local state whenever the dialog opens for a new segment.
  useEffect(() => {
    if (!open) return;
    setName(segment?.name ?? "");
    setDescription(segment?.description ?? "");
    setIsDynamic(segment?.is_dynamic ?? true);
    setDefinition(normalizeDefinition(segment?.filter_definition));
  }, [open, segment]);

  // Live preview: run a count query whenever the definition changes.
  const previewQuery = useQuery({
    queryKey: ["segment-preview", active?.id, definition],
    enabled: open && !!active?.id,
    queryFn: () => countSegmentMembers(supabase, active!.id, definition),
    // Keep it snappy but not spammy — a small debounce via staleTime.
    staleTime: 500,
  });

  const conditionSummary = useMemo(() => {
    if (definition.conditions.length === 0) return t("segmentDialog.rules.emptySummary");
    return t("segmentDialog.rules.summary", {
      count: definition.conditions.length,
      logic:
        definition.logic === "OR"
          ? t("segmentDialog.rules.logicOr")
          : t("segmentDialog.rules.logicAnd"),
    });
  }, [definition, t]);

  function updateCondition(index: number, patch: Partial<SegmentCondition>) {
    setDefinition((prev) => ({
      ...prev,
      conditions: prev.conditions.map((c, i) =>
        i === index ? ({ ...c, ...patch } as SegmentCondition) : c,
      ),
    }));
  }

  function replaceCondition(index: number, field: SegmentCondition["field"]) {
    setDefinition((prev) => ({
      ...prev,
      conditions: prev.conditions.map((c, i) =>
        i === index ? { ...DEFAULT_CONDITION[field] } : c,
      ),
    }));
  }

  function addCondition() {
    setDefinition((prev) => ({
      ...prev,
      conditions: [...prev.conditions, { ...DEFAULT_CONDITION.tags }],
    }));
  }

  function removeCondition(index: number) {
    setDefinition((prev) => ({
      ...prev,
      conditions: prev.conditions.filter((_, i) => i !== index),
    }));
  }

  async function handleSave() {
    if (!active) return;
    const trimmed = name.trim();
    if (!trimmed) {
      toast.error(t("segmentDialog.toasts.nameRequired"));
      return;
    }
    try {
      const memberCount = previewQuery.data ?? 0;
      await upsert.mutateAsync({
        id: segment?.id,
        workspace_id: active.id,
        name: trimmed,
        description: description.trim() || null,
        is_dynamic: isDynamic,
        filter_definition: definition as unknown as SegmentRow["filter_definition"],
        member_count: memberCount,
        last_computed_at: new Date().toISOString(),
      });
      toast.success(
        segment ? t("segmentDialog.toasts.updated") : t("segmentDialog.toasts.created"),
      );
      onOpenChange(false);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : t("segmentDialog.toasts.saveFailed"));
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-3xl">
        <DialogHeader>
          <DialogTitle>
            {segment ? t("segmentDialog.titleEdit") : t("segmentDialog.titleNew")}
          </DialogTitle>
          <DialogDescription>{t("segmentDialog.description")}</DialogDescription>
        </DialogHeader>

        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-2">
            <Label htmlFor="seg-name">{t("segmentDialog.labels.name")}</Label>
            <Input
              id="seg-name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder={t("segmentDialog.placeholders.name")}
            />
          </div>
          <div className="space-y-2">
            <Label>{t("segmentDialog.labels.type")}</Label>
            <div className="flex items-center justify-between rounded-control border p-2  ">
              <span className="text-base">
                {isDynamic ? t("segmentDialog.typeDynamic") : t("segmentDialog.typeStatic")}
              </span>
              <Switch checked={isDynamic} onCheckedChange={setIsDynamic} />
            </div>
          </div>
        </div>

        <div className="space-y-2">
          <Label htmlFor="seg-desc">{t("segmentDialog.labels.description")}</Label>
          <Textarea
            id="seg-desc"
            rows={2}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder={t("segmentDialog.placeholders.description")}
          />
        </div>

        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <div>
              <div className="text-base font-semibold">{t("segmentDialog.rules.title")}</div>
              <div className="text-xs text-muted-foreground">{conditionSummary}</div>
            </div>
            <div className="flex items-center gap-2">
              <Label className="text-xs">{t("segmentDialog.rules.match")}</Label>
              <Select
                value={definition.logic}
                onValueChange={(v) =>
                  setDefinition((prev) => ({ ...prev, logic: v as "AND" | "OR" }))
                }
              >
                <SelectTrigger className="h-8 w-[92px]">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="AND">{t("segmentDialog.rules.matchAll")}</SelectItem>
                  <SelectItem value="OR">{t("segmentDialog.rules.matchAny")}</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>

          <div className="space-y-2 max-h-[300px] overflow-y-auto rounded-control border p-2">
            {definition.conditions.length === 0 ? (
              <div className="p-4 text-center text-xs text-muted-foreground">
                {t("segmentDialog.rules.emptyList")}
              </div>
            ) : (
              definition.conditions.map((cond, index) => (
                <ConditionRow
                  key={index}
                  condition={cond}
                  onFieldChange={(field) => replaceCondition(index, field)}
                  onChange={(patch) => updateCondition(index, patch)}
                  onRemove={() => removeCondition(index)}
                />
              ))
            )}
          </div>

          <Button
            variant="outline"
            size="sm"
            className="rounded-full"
            onClick={addCondition}
            type="button"
          >
            <Plus className="h-3.5 w-3.5" /> {t("segmentDialog.rules.addRule")}
          </Button>
        </div>

        <div className="flex items-center justify-between rounded-control bg-[var(--bg-recessed)] bg-card border p-3">
          <div className="flex items-center gap-2 text-base">
            <Users className="h-4 w-4 text-muted-foreground" />
            <span>
              {previewQuery.isFetching ? (
                <Trans
                  t={t}
                  i18nKey="segmentDialog.preview.loading"
                  components={{
                    spinner: (
                      <span className="font-medium">
                        <Loader2 className="inline h-3.5 w-3.5 animate-spin" />
                      </span>
                    ),
                  }}
                />
              ) : (
                <Trans
                  t={t}
                  i18nKey="segmentDialog.preview.matches"
                  count={previewQuery.data ?? 0}
                  values={{
                    formattedCount: new Intl.NumberFormat(locale).format(previewQuery.data ?? 0),
                  }}
                  components={{ b: <span className="font-medium" /> }}
                />
              )}
            </span>
          </div>
          {previewQuery.isError && (
            <Badge variant="destructive" className="text-xs">
              {t("segmentDialog.preview.failed")}
            </Badge>
          )}
        </div>

        <DialogFooter>
          <Button variant="ghost" onClick={() => onOpenChange(false)}>
            {t("common:actions.cancel")}
          </Button>
          <Button onClick={handleSave} disabled={upsert.isPending}>
            {upsert.isPending
              ? t("common:actions.saving")
              : segment
                ? t("common:actions.saveChanges")
                : t("segmentDialog.createSegment")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/* -------- Row -------- */

function ConditionRow({
  condition,
  onFieldChange,
  onChange,
  onRemove,
}: {
  condition: SegmentCondition;
  onFieldChange: (field: SegmentCondition["field"]) => void;
  onChange: (patch: Partial<SegmentCondition>) => void;
  onRemove: () => void;
}) {
  const { t } = useTranslation(["crm", "common"]);
  return (
    <div
      className={cn("flex flex-wrap items-center gap-2 rounded-control border bg-background p-2")}
    >
      <Select
        value={condition.field}
        onValueChange={(v) => onFieldChange(v as SegmentCondition["field"])}
      >
        <SelectTrigger className="h-8 w-[170px]">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {(Object.keys(FIELD_LABEL_KEYS) as Array<SegmentCondition["field"]>).map((k) => (
            <SelectItem key={k} value={k}>
              {t(FIELD_LABEL_KEYS[k])}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>

      <ConditionInputs condition={condition} onChange={onChange} />

      <Button
        variant="outline"
        size="iconSM"
        className="ml-auto rounded-full shrink-0"
        onClick={onRemove}
        type="button"
        aria-label={t("common:actions.remove")}
        title={t("common:actions.remove")}
      >
        <Trash2 className="h-3.5 w-3.5" />
      </Button>
    </div>
  );
}

function ConditionInputs({
  condition,
  onChange,
}: {
  condition: SegmentCondition;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  onChange: (patch: any) => void;
}) {
  const { t } = useTranslation("crm");
  switch (condition.field) {
    case "tags":
      return (
        <>
          <Select value={condition.op} onValueChange={(v) => onChange({ op: v })}>
            <SelectTrigger className="h-8 w-[140px]">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="contains_any">
                {t("segmentDialog.operators.containsAnyOf")}
              </SelectItem>
              <SelectItem value="contains_all">
                {t("segmentDialog.operators.containsAllOf")}
              </SelectItem>
              <SelectItem value="not_contains">
                {t("segmentDialog.operators.doesNotContain")}
              </SelectItem>
            </SelectContent>
          </Select>
          <Input
            className="h-8 flex-1 min-w-[180px]"
            placeholder={t("segmentDialog.placeholders.tags")}
            value={condition.values.join(", ")}
            onChange={(e) =>
              onChange({
                values: e.target.value
                  .split(",")
                  .map((s) => s.trim())
                  .filter(Boolean),
              })
            }
          />
        </>
      );
    case "last_seen_at":
      return (
        <>
          <Select value={condition.op} onValueChange={(v) => onChange({ op: v })}>
            <SelectTrigger className="h-8 w-[170px]">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="within_days">{t("segmentDialog.operators.withinDays")}</SelectItem>
              <SelectItem value="older_than_days">
                {t("segmentDialog.operators.olderThanDays")}
              </SelectItem>
              <SelectItem value="ever">{t("segmentDialog.operators.ever")}</SelectItem>
              <SelectItem value="never">{t("segmentDialog.operators.never")}</SelectItem>
            </SelectContent>
          </Select>
          {(condition.op === "within_days" || condition.op === "older_than_days") && (
            <>
              <Input
                type="number"
                min={0}
                className="h-8 w-[90px]"
                value={condition.days ?? 0}
                onChange={(e) => onChange({ days: Math.max(0, Number(e.target.value) || 0) })}
              />
              <span className="text-xs text-muted-foreground">
                {t("segmentDialog.units.days", { count: condition.days ?? 0 })}
              </span>
            </>
          )}
        </>
      );
    case "lifecycle_stage":
    case "customer_status":
    case "source":
      return (
        <>
          <Select value={condition.op} onValueChange={(v) => onChange({ op: v })}>
            <SelectTrigger className="h-8 w-[90px]">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="is">{t("segmentDialog.operators.is")}</SelectItem>
              <SelectItem value="is_not">{t("segmentDialog.operators.isNot")}</SelectItem>
            </SelectContent>
          </Select>
          <Input
            className="h-8 flex-1 min-w-[180px]"
            value={condition.value}
            onChange={(e) => onChange({ value: e.target.value })}
            placeholder={
              condition.field === "lifecycle_stage"
                ? t("segmentDialog.placeholders.lifecycleExample")
                : t("segmentDialog.placeholders.value")
            }
          />
        </>
      );
    case "do_not_contact":
      return (
        <div className="flex items-center gap-2">
          <span className="text-base">{t("segmentDialog.operators.is")}</span>
          <Select
            value={condition.value ? "true" : "false"}
            onValueChange={(v) => onChange({ value: v === "true" })}
          >
            <SelectTrigger className="h-8 w-[100px]">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="true">{t("segmentDialog.boolean.on")}</SelectItem>
              <SelectItem value="false">{t("segmentDialog.boolean.off")}</SelectItem>
            </SelectContent>
          </Select>
        </div>
      );
    case "custom_field":
      return (
        <>
          <Input
            className="h-8 w-[150px]"
            value={condition.key}
            onChange={(e) => onChange({ key: e.target.value })}
            placeholder={t("segmentDialog.placeholders.fieldKey")}
          />
          <Select value={condition.op} onValueChange={(v) => onChange({ op: v })}>
            <SelectTrigger className="h-8 w-[120px]">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="equals">{t("segmentDialog.operators.equals")}</SelectItem>
              <SelectItem value="not_equals">{t("segmentDialog.operators.notEquals")}</SelectItem>
              <SelectItem value="contains">{t("segmentDialog.operators.contains")}</SelectItem>
            </SelectContent>
          </Select>
          <Input
            className="h-8 flex-1 min-w-[150px]"
            value={condition.value}
            onChange={(e) => onChange({ value: e.target.value })}
            placeholder={t("segmentDialog.placeholders.value")}
          />
        </>
      );
    default:
      return null;
  }
}
