import { useTranslation } from "react-i18next";
import { Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Label } from "@/components/ui/label";
import type { SegmentCondition, SegmentRules, SegmentRuleOp, TagEntity } from "@/hooks/use-tags";
import { useTags } from "@/hooks/use-tags";

const OPS = [
  { value: "eq", labelKey: "segmentBuilder.operators.equals", needsValue: true },
  { value: "neq", labelKey: "segmentBuilder.operators.notEquals", needsValue: true },
  { value: "contains", labelKey: "segmentBuilder.operators.contains", needsValue: true },
  { value: "not_contains", labelKey: "segmentBuilder.operators.notContains", needsValue: true },
  { value: "starts_with", labelKey: "segmentBuilder.operators.startsWith", needsValue: true },
  { value: "gt", label: ">", needsValue: true },
  { value: "gte", label: ">=", needsValue: true },
  { value: "lt", label: "<", needsValue: true },
  { value: "lte", label: "<=", needsValue: true },
  { value: "has_tag", labelKey: "segmentBuilder.operators.hasTag", needsValue: true },
  { value: "is_true", labelKey: "segmentBuilder.operators.isTrue", needsValue: false },
  { value: "is_false", labelKey: "segmentBuilder.operators.isFalse", needsValue: false },
  { value: "is_empty", labelKey: "segmentBuilder.operators.isEmpty", needsValue: false },
  { value: "is_not_empty", labelKey: "segmentBuilder.operators.isNotEmpty", needsValue: false },
] as const satisfies readonly (
  | { value: SegmentRuleOp; labelKey: string; needsValue: boolean; label?: never }
  | { value: SegmentRuleOp; label: string; needsValue: boolean; labelKey?: never }
)[];

const FIELD_SUGGESTIONS = {
  contact: [
    { value: "display_name", labelKey: "segmentBuilder.fields.name" },
    { value: "job_title", labelKey: "segmentBuilder.fields.jobTitle" },
    { value: "lead_status", labelKey: "segmentBuilder.fields.leadStatus" },
    { value: "customer_status", labelKey: "segmentBuilder.fields.customerStatus" },
    { value: "lifecycle_stage", labelKey: "segmentBuilder.fields.lifecycleStage" },
    { value: "is_favorite", labelKey: "segmentBuilder.fields.favorite" },
    { value: "is_archived", labelKey: "segmentBuilder.fields.archived" },
    { value: "do_not_contact", labelKey: "segmentBuilder.fields.doNotContact" },
    { value: "tags", labelKey: "segmentBuilder.fields.tags" },
  ],
  company: [
    { value: "name", labelKey: "segmentBuilder.fields.name" },
    { value: "industry", labelKey: "segmentBuilder.fields.industry" },
    { value: "size", labelKey: "segmentBuilder.fields.companySize" },
    { value: "annual_revenue", labelKey: "segmentBuilder.fields.annualRevenue" },
    { value: "country", labelKey: "segmentBuilder.fields.country" },
    { value: "status", labelKey: "segmentBuilder.fields.status" },
    { value: "tags", labelKey: "segmentBuilder.fields.tags" },
  ],
  lead: [
    { value: "name", labelKey: "segmentBuilder.fields.name" },
    { value: "status", labelKey: "segmentBuilder.fields.status" },
    { value: "source", labelKey: "segmentBuilder.fields.source" },
    { value: "score", labelKey: "segmentBuilder.fields.leadScore" },
    { value: "owner_id", labelKey: "segmentBuilder.fields.owner" },
    { value: "tags", labelKey: "segmentBuilder.fields.tags" },
  ],
  customer: [
    { value: "customer_status", labelKey: "segmentBuilder.fields.status" },
    { value: "lifetime_value", labelKey: "segmentBuilder.fields.lifetimeValue" },
    { value: "health_score", labelKey: "segmentBuilder.fields.healthScore" },
    { value: "tags", labelKey: "segmentBuilder.fields.tags" },
  ],
  deal: [
    { value: "name", labelKey: "segmentBuilder.fields.name" },
    { value: "stage", labelKey: "segmentBuilder.fields.stage" },
    { value: "value", labelKey: "segmentBuilder.fields.value" },
    { value: "probability", labelKey: "segmentBuilder.fields.probability" },
    { value: "tags", labelKey: "segmentBuilder.fields.tags" },
  ],
  task: [
    { value: "title", labelKey: "segmentBuilder.fields.title" },
    { value: "status", labelKey: "segmentBuilder.fields.status" },
    { value: "priority", labelKey: "segmentBuilder.fields.priority" },
    { value: "tags", labelKey: "segmentBuilder.fields.tags" },
  ],
} as const satisfies Record<TagEntity, readonly { value: string; labelKey: string }[]>;

interface Props {
  entityType: TagEntity;
  value: SegmentRules;
  onChange: (v: SegmentRules) => void;
}

export function SegmentBuilder({ entityType, value, onChange }: Props) {
  const { t } = useTranslation("crm");
  const { data: tags = [] } = useTags();
  const fields = FIELD_SUGGESTIONS[entityType];
  const conds = value?.conditions ?? [];

  const setOp = (op: "AND" | "OR") => onChange({ ...value, operator: op });

  const setCond = (i: number, patch: Partial<SegmentCondition>) => {
    const next = [...conds];
    next[i] = { ...next[i], ...patch };
    onChange({ ...value, conditions: next });
  };

  const addCond = () =>
    onChange({
      ...value,
      conditions: [...conds, { field: fields[0].value, op: "eq", value: "" }],
    });

  const removeCond = (i: number) =>
    onChange({ ...value, conditions: conds.filter((_, idx) => idx !== i) });

  return (
    <div className="space-y-3">
      <div className="flex items-center gap-2 text-base">
        <Label>{t("segmentBuilder.match")}</Label>
        <Select value={value.operator ?? "AND"} onValueChange={(v) => setOp(v as "AND" | "OR")}>
          <SelectTrigger className="w-28 h-9">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="AND">{t("segmentBuilder.logic.and")}</SelectItem>
            <SelectItem value="OR">{t("segmentBuilder.logic.or")}</SelectItem>
          </SelectContent>
        </Select>
        <span className="text-muted-foreground">{t("segmentBuilder.ofFollowing")}</span>
      </div>

      <div className="space-y-2">
        {conds.map((c, i) => {
          const opDef = OPS.find((o) => o.value === c.op);
          return (
            <div key={i} className="grid grid-cols-1 md:grid-cols-[1fr_1fr_1.4fr_auto] gap-2">
              <Select value={c.field} onValueChange={(v) => setCond(i, { field: v })}>
                <SelectTrigger className="h-9">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {fields.map((f) => (
                    <SelectItem key={f.value} value={f.value}>
                      {t(f.labelKey)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <Select value={c.op} onValueChange={(v) => setCond(i, { op: v as SegmentRuleOp })}>
                <SelectTrigger className="h-9">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {OPS.map((o) => (
                    <SelectItem key={o.value} value={o.value}>
                      {"labelKey" in o ? t(o.labelKey) : o.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              {opDef?.needsValue ? (
                c.op === "has_tag" ? (
                  <Select
                    value={(c.value as string) ?? ""}
                    onValueChange={(v) => setCond(i, { value: v })}
                  >
                    <SelectTrigger className="h-9">
                      <SelectValue placeholder={t("segmentBuilder.selectTagPlaceholder")} />
                    </SelectTrigger>
                    <SelectContent>
                      {tags.map((tag) => (
                        <SelectItem key={tag.id} value={tag.id}>
                          {tag.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                ) : (
                  <Input
                    className="h-9"
                    value={(c.value as string) ?? ""}
                    onChange={(e) => setCond(i, { value: e.target.value })}
                    placeholder={t("segmentBuilder.valuePlaceholder")}
                  />
                )
              ) : (
                <div />
              )}
              <Button
                variant="outline"
                size="iconSM"
                onClick={() => removeCond(i)}
                className="rounded-full text-muted-foreground hover:text-destructive"
                aria-label={t("segmentBuilder.removeConditionAria")}
              >
                <Trash2 className="h-4 w-4" />
              </Button>
            </div>
          );
        })}
      </div>

      <Button variant="outline" size="sm" className="rounded-full" onClick={addCond}>
        <Plus className="h-4 w-4 " />
        {t("segmentBuilder.addCondition")}
      </Button>
    </div>
  );
}
