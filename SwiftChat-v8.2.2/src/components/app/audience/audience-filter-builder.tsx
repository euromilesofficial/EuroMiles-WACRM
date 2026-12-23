import { useState } from "react";
import { Trans, useTranslation } from "react-i18next";
import { Plus, X, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import type {
  AudienceFilter,
  AudienceCondition,
  AudienceField,
  AudienceOperator,
} from "@/hooks/use-audience";

const FIELDS = [
  {
    value: "search",
    labelKey: "audienceFilter.fields.search",
    groupKey: "audienceFilter.groups.basic",
  },
  {
    value: "tags",
    labelKey: "audienceFilter.fields.tags",
    groupKey: "audienceFilter.groups.basic",
  },
  {
    value: "segments",
    labelKey: "audienceFilter.fields.segments",
    groupKey: "audienceFilter.groups.basic",
  },
  {
    value: "lifecycle_stage",
    labelKey: "audienceFilter.fields.lifecycleStage",
    groupKey: "audienceFilter.groups.crm",
  },
  {
    value: "lead_status",
    labelKey: "audienceFilter.fields.leadStatus",
    groupKey: "audienceFilter.groups.crm",
  },
  {
    value: "customer_status",
    labelKey: "audienceFilter.fields.customerStatus",
    groupKey: "audienceFilter.groups.crm",
  },
  {
    value: "customer_lifetime_value",
    labelKey: "audienceFilter.fields.lifetimeValue",
    groupKey: "audienceFilter.groups.crm",
  },
  {
    value: "owner_id",
    labelKey: "audienceFilter.fields.owner",
    groupKey: "audienceFilter.groups.crm",
  },
  {
    value: "assigned_agent_id",
    labelKey: "audienceFilter.fields.assignedAgent",
    groupKey: "audienceFilter.groups.crm",
  },
  {
    value: "country",
    labelKey: "audienceFilter.fields.country",
    groupKey: "audienceFilter.groups.location",
  },
  {
    value: "city",
    labelKey: "audienceFilter.fields.city",
    groupKey: "audienceFilter.groups.location",
  },
  {
    value: "language",
    labelKey: "audienceFilter.fields.language",
    groupKey: "audienceFilter.groups.location",
  },
  {
    value: "timezone",
    labelKey: "audienceFilter.fields.timezone",
    groupKey: "audienceFilter.groups.location",
  },
  {
    value: "is_favorite",
    labelKey: "audienceFilter.fields.isFavorite",
    groupKey: "audienceFilter.groups.flags",
  },
  {
    value: "do_not_contact",
    labelKey: "audienceFilter.fields.doNotContact",
    groupKey: "audienceFilter.groups.flags",
  },
  {
    value: "created_at",
    labelKey: "audienceFilter.fields.createdAt",
    groupKey: "audienceFilter.groups.activity",
  },
  {
    value: "last_seen_at",
    labelKey: "audienceFilter.fields.lastSeen",
    groupKey: "audienceFilter.groups.activity",
  },
  {
    value: "pipeline_stage",
    labelKey: "audienceFilter.fields.pipelineStage",
    groupKey: "audienceFilter.groups.activity",
  },
  {
    value: "last_conversation_at",
    labelKey: "audienceFilter.fields.lastConversation",
    groupKey: "audienceFilter.groups.activity",
  },
  {
    value: "last_campaign_id",
    labelKey: "audienceFilter.fields.lastCampaign",
    groupKey: "audienceFilter.groups.activity",
  },
] as const satisfies readonly { value: AudienceField; labelKey: string; groupKey: string }[];

const OPERATORS = {
  text: [
    { value: "eq", labelKey: "audienceFilter.operators.equals" },
    { value: "contains", labelKey: "audienceFilter.operators.contains" },
    { value: "is_null", labelKey: "audienceFilter.operators.isEmpty" },
    { value: "not_null", labelKey: "audienceFilter.operators.isSet" },
  ],
  array: [
    { value: "in", labelKey: "audienceFilter.operators.anyOf" },
    { value: "not_in", labelKey: "audienceFilter.operators.noneOf" },
  ],
  number: [
    { value: "gte", label: "≥" },
    { value: "gt", label: ">" },
    { value: "lte", label: "≤" },
    { value: "lt", label: "<" },
  ],
  date: [
    { value: "within_days", labelKey: "audienceFilter.operators.withinDays" },
    { value: "is_null", labelKey: "audienceFilter.operators.never" },
    { value: "not_null", labelKey: "audienceFilter.operators.any" },
  ],
  bool: [{ value: "eq", labelKey: "audienceFilter.operators.is" }],
} as const;

type OperatorOption =
  | {
      value: AudienceOperator;
      labelKey: (typeof OPERATORS)["text" | "array" | "date" | "bool"][number]["labelKey"];
      label?: never;
    }
  | { value: AudienceOperator; label: string; labelKey?: never };

function opsFor(field: AudienceField): readonly OperatorOption[] {
  if (["tags", "segments"].includes(field)) return OPERATORS.array;
  if (field === "customer_lifetime_value") return OPERATORS.number;
  if (["created_at", "last_seen_at", "last_conversation_at"].includes(field)) return OPERATORS.date;
  if (["is_favorite", "do_not_contact"].includes(field)) return OPERATORS.bool;
  return OPERATORS.text;
}

function uid() {
  return Math.random().toString(36).slice(2, 10);
}

export interface AudienceFilterBuilderProps {
  value: AudienceFilter;
  onChange: (next: AudienceFilter) => void;
  compact?: boolean;
}

export function AudienceFilterBuilder({ value, onChange, compact }: AudienceFilterBuilderProps) {
  const { t } = useTranslation("crm");
  const [aiOpen, setAiOpen] = useState(false);

  const addCondition = () => {
    onChange({
      ...value,
      conditions: [
        ...value.conditions,
        { id: uid(), field: "tags", operator: "in", value: [] } satisfies AudienceCondition,
      ],
    });
  };

  const updateCondition = (id: string, patch: Partial<AudienceCondition>) => {
    onChange({
      ...value,
      conditions: value.conditions.map((c) => (c.id === id ? { ...c, ...patch } : c)),
    });
  };

  const removeCondition = (id: string) => {
    onChange({ ...value, conditions: value.conditions.filter((c) => c.id !== id) });
  };

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between flex-wrap gap-2">
        <div className="flex items-center gap-2">
          <Label className="text-xs">{t("audienceFilter.match")}</Label>
          <Select
            value={value.logic}
            onValueChange={(v) => onChange({ ...value, logic: v as "AND" | "OR" })}
          >
            <SelectTrigger className="h-8 w-auto min-w-[7.25rem] rounded-full px-3">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="AND">{t("audienceFilter.logic.and")}</SelectItem>
              <SelectItem value="OR">{t("audienceFilter.logic.or")}</SelectItem>
            </SelectContent>
          </Select>
          <Badge variant="secondary" className="rounded-full text-xs">
            {t("audienceFilter.conditionsCount", { count: value.conditions.length })}
          </Badge>
        </div>
        <div className="flex items-center gap-2">
          {!compact && (
            <Button
              variant="outline"
              size="sm"
              onClick={() => setAiOpen((v) => !v)}
              className="h-8 rounded-full px-3 gap-1.5 text-xs"
            >
              <Sparkles className="h-3.5 w-3.5" /> {t("audienceFilter.aiSegment")}
            </Button>
          )}
          <Button
            size="sm"
            onClick={addCondition}
            className="h-8 rounded-full px-3.5 gap-1.5 text-xs"
          >
            <Plus className="h-3.5 w-3.5" /> {t("audienceFilter.addFilter")}
          </Button>
        </div>
      </div>

      {aiOpen && (
        <AiSuggestionBox
          onApply={(f) => {
            onChange(f);
            setAiOpen(false);
          }}
        />
      )}

      <div className="space-y-2">
        {value.conditions.length === 0 && (
          <p className="text-base text-muted-foreground py-4 text-center border border-dashed rounded-control">
            <Trans
              t={t}
              i18nKey="audienceFilter.empty"
              components={{ b: <span className="font-medium" /> }}
            />
          </p>
        )}
        {value.conditions.map((c) => (
          <ConditionRow
            key={c.id}
            condition={c}
            onChange={(patch) => updateCondition(c.id, patch)}
            onRemove={() => removeCondition(c.id)}
          />
        ))}
      </div>
    </div>
  );
}

function ConditionRow({
  condition,
  onChange,
  onRemove,
}: {
  condition: AudienceCondition;
  onChange: (patch: Partial<AudienceCondition>) => void;
  onRemove: () => void;
}) {
  const { t } = useTranslation(["crm", "common"]);
  const ops = opsFor(condition.field);
  const isMulti =
    ["tags", "segments", "in", "not_in"].includes(condition.operator) ||
    ["tags", "segments"].includes(condition.field);
  const isBool = ["is_favorite", "do_not_contact"].includes(condition.field);
  const isDateNumber =
    condition.field === "customer_lifetime_value" || condition.operator === "within_days";
  const nullish = condition.operator === "is_null" || condition.operator === "not_null";

  return (
    <div className="layer-2 flex items-start gap-2 p-2">
      <div className="grid grid-cols-1 md:grid-cols-3 gap-2 flex-1">
        <Select
          value={condition.field}
          onValueChange={(v) =>
            onChange({
              field: v as AudienceField,
              operator: opsFor(v as AudienceField)[0].value,
              value: undefined,
            })
          }
        >
          <SelectTrigger className="h-9">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {FIELDS.map((f) => (
              <SelectItem key={f.value} value={f.value}>
                <span className="text-muted-foreground text-xs">{t(f.groupKey)}</span>{" "}
                {t(f.labelKey)}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>

        <Select
          value={condition.operator}
          onValueChange={(v) => onChange({ operator: v as AudienceOperator })}
        >
          <SelectTrigger className="h-9">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {ops.map((o) => (
              <SelectItem key={o.value} value={o.value}>
                {o.labelKey ? t(o.labelKey) : o.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>

        {!nullish && (
          <>
            {isBool ? (
              <Select
                value={String(condition.value ?? "true")}
                onValueChange={(v) => onChange({ value: v === "true" })}
              >
                <SelectTrigger className="h-9">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="true">{t("audienceFilter.boolean.true")}</SelectItem>
                  <SelectItem value="false">{t("audienceFilter.boolean.false")}</SelectItem>
                </SelectContent>
              </Select>
            ) : isMulti ? (
              <Input
                className="h-9"
                placeholder={t("audienceFilter.placeholders.commaSeparated")}
                value={
                  Array.isArray(condition.value) ? (condition.value as string[]).join(", ") : ""
                }
                onChange={(e) =>
                  onChange({
                    value: e.target.value
                      .split(",")
                      .map((s) => s.trim())
                      .filter(Boolean),
                  })
                }
              />
            ) : isDateNumber ? (
              <Input
                type="number"
                className="h-9"
                placeholder={
                  condition.operator === "within_days"
                    ? t("audienceFilter.placeholders.days")
                    : t("audienceFilter.placeholders.value")
                }
                value={typeof condition.value === "number" ? condition.value : ""}
                onChange={(e) => onChange({ value: Number(e.target.value) })}
              />
            ) : (
              <Input
                className="h-9"
                placeholder={t("audienceFilter.placeholders.value")}
                value={typeof condition.value === "string" ? condition.value : ""}
                onChange={(e) => onChange({ value: e.target.value })}
              />
            )}
          </>
        )}
      </div>
      <Button
        variant="ghost"
        size="iconSM"
        className="rounded-full shrink-0"
        onClick={onRemove}
        aria-label={t("common:actions.remove")}
      >
        <X className="h-4 w-4" />
      </Button>
    </div>
  );
}

function AiSuggestionBox({ onApply }: { onApply: (f: AudienceFilter) => void }) {
  const { t } = useTranslation("crm");
  const [q, setQ] = useState("");
  const suggest = () => {
    // Deterministic keyword-based AI-style suggester (no API cost).
    const text = q.toLowerCase();
    const conditions: AudienceCondition[] = [];
    if (/\bvip|top|high[- ]value\b/.test(text))
      conditions.push({
        id: uid(),
        field: "customer_lifetime_value",
        operator: "gte",
        value: 1000,
      });
    if (/\blead(s)?\b/.test(text))
      conditions.push({ id: uid(), field: "lifecycle_stage", operator: "eq", value: "lead" });
    if (/\bcustomer(s)?\b/.test(text))
      conditions.push({ id: uid(), field: "lifecycle_stage", operator: "eq", value: "customer" });
    const country = text.match(/\b(in|from) ([a-z ]{2,20})\b/)?.[2]?.trim();
    if (country)
      conditions.push({ id: uid(), field: "country", operator: "contains", value: country });
    const days = Number(text.match(/last (\d+) days?/)?.[1]);
    if (days > 0)
      conditions.push({ id: uid(), field: "last_seen_at", operator: "within_days", value: days });
    if (/\bopt(ed)?[- ]in\b/.test(text))
      conditions.push({ id: uid(), field: "do_not_contact", operator: "eq", value: false });
    if (!conditions.length)
      conditions.push({ id: uid(), field: "search", operator: "contains", value: q });
    onApply({ conditions, logic: "AND" });
  };
  return (
    <div className="p-3 border rounded-control bg-muted/40 space-y-2">
      <Label className="text-xs">{t("audienceFilter.ai.label")}</Label>
      <div className="flex gap-2">
        <Input
          placeholder={t("audienceFilter.ai.placeholder")}
          value={q}
          onChange={(e) => setQ(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && suggest()}
        />
        <Button size="sm" onClick={suggest} className="h-9 rounded-full px-4 gap-1.5 shrink-0">
          <Sparkles className="h-3.5 w-3.5" /> {t("audienceFilter.ai.suggest")}
        </Button>
      </div>
    </div>
  );
}
