import { usePlatformCurrencies } from "@/hooks/use-platform-locale";
import { useEffect, useState, useMemo } from "react";
import { useTranslation } from "react-i18next";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
  DialogDescription,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { RichTextarea } from "@/shared/components/rich-textarea";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Slider } from "@/components/ui/slider";
import { Badge } from "@/components/ui/badge";
import { X, Loader2 } from "lucide-react";
import { toast } from "sonner";
import {
  useCreateDeal,
  useUpdateDeal,
  usePipelines,
  useStages,
  useContactsLite,
  useCompaniesLite,
  DEAL_PRIORITIES,
  DEAL_STATUSES,
  CURRENCIES,
  type DealInput,
  type DealPriority,
  type DealRow,
  type DealStatus,
} from "@/hooks/use-deals";
import { useWorkspaceMembers } from "@/hooks/use-workspace";
import { useCurrentWorkspace } from "@/hooks/use-workspace";
import { useTenantCurrency } from "@/hooks/use-currency";
import { DatePicker } from "@/shared/components";
import { format as fmtDate, parseISO } from "date-fns";

const DEAL_STATUS_KEYS = {
  open: "dealForm.statuses.open",
  won: "dealForm.statuses.won",
  lost: "dealForm.statuses.lost",
  abandoned: "dealForm.statuses.abandoned",
} as const satisfies Record<DealStatus, string>;

const DEAL_PRIORITY_KEYS = {
  low: "dealForm.priorities.low",
  normal: "dealForm.priorities.normal",
  high: "dealForm.priorities.high",
  urgent: "dealForm.priorities.urgent",
} as const satisfies Record<DealPriority, string>;

type Props = {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  initial?: DealRow | null;
  defaults?: DealInput;
};

/** `fallbackCurrency` is required: a default of "USD" here silently overrode the tenant's. */
function baseline(
  initial: DealRow | null | undefined,
  defaults: DealInput | undefined,
  fallbackCurrency: string,
): DealInput {
  if (initial) {
    return {
      title: initial.title,
      description: initial.description,
      amount: initial.amount,
      currency: initial.currency,
      probability: initial.probability,
      status: initial.status,
      priority: initial.priority,
      pipeline_id: initial.pipeline_id,
      stage_id: initial.stage_id,
      owner_id: initial.owner_id,
      contact_id: initial.contact_id,
      company_id: initial.company_id,
      expected_close_date: initial.expected_close_date,
      source: initial.source,
      tags: initial.tags ?? [],
    };
  }
  return {
    title: "",
    amount: 0,
    currency: fallbackCurrency,
    probability: 10,
    status: "open",
    priority: "normal",
    tags: [],
    ...defaults,
  };
}

export function DealFormDialog({ open, onOpenChange, initial, defaults }: Props) {
  const { t, i18n } = useTranslation(["crm", "common"]);
  const locale = i18n.language || "en";
  const isEdit = !!initial;
  const { active } = useCurrentWorkspace();
  const tenantCurrency = useTenantCurrency();
  const { data: members } = useWorkspaceMembers(active?.id);
  const { data: pipelines } = usePipelines();
  const create = useCreateDeal();
  const update = useUpdateDeal();

  const [form, setForm] = useState<DealInput>(() => baseline(initial, defaults, tenantCurrency));
  const currencies = usePlatformCurrencies(form.currency ?? tenantCurrency);
  const [tagInput, setTagInput] = useState("");

  useEffect(() => {
    if (open) {
      setForm(baseline(initial, defaults, tenantCurrency));
      setTagInput("");
    }
  }, [open, initial, defaults]);

  const set = <K extends keyof DealInput>(k: K, v: DealInput[K]) =>
    setForm((s) => ({ ...s, [k]: v }));

  const pipelineId =
    form.pipeline_id ?? pipelines?.find((p) => p.is_default)?.id ?? pipelines?.[0]?.id ?? null;
  const { data: stages } = useStages(pipelineId);

  // Auto-set pipeline when creating new & pipelines load
  useEffect(() => {
    if (!isEdit && !form.pipeline_id && pipelines?.length) {
      const def = pipelines.find((p) => p.is_default) ?? pipelines[0];
      setForm((s) => ({ ...s, pipeline_id: def.id }));
    }
  }, [pipelines, isEdit, form.pipeline_id]);

  // Auto-set stage when pipeline changes / stages load
  useEffect(() => {
    if (!form.stage_id && stages?.length) {
      setForm((s) => ({ ...s, stage_id: stages[0].id, probability: stages[0].probability }));
    }
  }, [stages, form.stage_id]);

  const { data: contacts } = useContactsLite();
  const { data: companies } = useCompaniesLite();

  const contactOptions = useMemo(() => contacts ?? [], [contacts]);
  const companyOptions = useMemo(() => companies ?? [], [companies]);

  const addTag = () => {
    const tag = tagInput.trim();
    if (!tag) return;
    if (!(form.tags ?? []).includes(tag)) set("tags", [...(form.tags ?? []), tag]);
    setTagInput("");
  };
  const removeTag = (tag: string) =>
    set(
      "tags",
      (form.tags ?? []).filter((x) => x !== tag),
    );

  const busy = create.isPending || update.isPending;

  const submit = async () => {
    if (!form.title?.trim()) {
      toast.error(t("dealForm.errors.titleRequired"));
      return;
    }
    try {
      if (isEdit && initial) {
        await update.mutateAsync({ id: initial.id, patch: form });
        toast.success(t("dealForm.toasts.updated"));
      } else {
        await create.mutateAsync(form);
        toast.success(t("dealForm.toasts.created"));
      }
      onOpenChange(false);
    } catch (e) {
      const msg = e instanceof Error ? e.message : t("dealForm.errors.saveFailed");
      toast.error(msg);
    }
  };

  const formattedProbability = new Intl.NumberFormat(locale, {
    style: "percent",
    maximumFractionDigits: 0,
  }).format((form.probability ?? 0) / 100);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{isEdit ? t("dealForm.editTitle") : t("dealForm.newTitle")}</DialogTitle>
          <DialogDescription>
            {isEdit ? t("dealForm.editDescription") : t("dealForm.newDescription")}
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          <div>
            <Label>{t("dealForm.fields.title")}</Label>
            <Input
              value={form.title ?? ""}
              onChange={(e) => set("title", e.target.value)}
              placeholder={t("dealForm.fields.titlePlaceholder")}
              autoFocus
            />
          </div>

          <div>
            <Label>{t("dealForm.fields.description")}</Label>
            <RichTextarea
              rows={3}
              value={form.description ?? ""}
              onChange={(value) => set("description", value)}
              placeholder={t("dealForm.fields.descriptionPlaceholder")}
            />
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <div>
              <Label>{t("dealForm.fields.amount")}</Label>
              <Input
                type="number"
                min={0}
                step={0.01}
                value={form.amount ?? 0}
                onChange={(e) => set("amount", Number(e.target.value) || 0)}
              />
            </div>
            <div>
              <Label>{t("dealForm.fields.currency")}</Label>
              <Select
                value={form.currency ?? tenantCurrency}
                onValueChange={(v) => set("currency", v)}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent className="max-h-72">
                  {currencies.map((c) => (
                    <SelectItem key={c} value={c}>
                      {c}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label>{t("dealForm.fields.expectedClose")}</Label>
              <DatePicker
                value={form.expected_close_date ? parseISO(form.expected_close_date) : undefined}
                onChange={(d) => set("expected_close_date", d ? fmtDate(d, "yyyy-MM-dd") : null)}
              />
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <div>
              <Label>{t("dealForm.fields.pipeline")}</Label>
              <Select
                value={form.pipeline_id ?? undefined}
                onValueChange={(v) => setForm((s) => ({ ...s, pipeline_id: v, stage_id: null }))}
              >
                <SelectTrigger>
                  <SelectValue placeholder={t("dealForm.fields.pipelinePlaceholder")} />
                </SelectTrigger>
                <SelectContent>
                  {(pipelines ?? []).map((p) => (
                    <SelectItem key={p.id} value={p.id}>
                      {p.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label>{t("dealForm.fields.stage")}</Label>
              <Select
                value={form.stage_id ?? undefined}
                onValueChange={(v) => {
                  const st = stages?.find((s) => s.id === v);
                  setForm((s) => ({
                    ...s,
                    stage_id: v,
                    probability: st?.probability ?? s.probability,
                    status: st?.is_won ? "won" : st?.is_lost ? "lost" : "open",
                  }));
                }}
                disabled={!stages?.length}
              >
                <SelectTrigger>
                  <SelectValue placeholder={t("dealForm.fields.stagePlaceholder")} />
                </SelectTrigger>
                <SelectContent>
                  {(stages ?? []).map((s) => (
                    <SelectItem key={s.id} value={s.id}>
                      {s.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>

          <div>
            <Label>
              {t("dealForm.fields.winProbability", { probability: formattedProbability })}
            </Label>
            <Slider
              value={[form.probability ?? 0]}
              min={0}
              max={100}
              step={5}
              onValueChange={([v]) => set("probability", v)}
            />
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <div>
              <Label>{t("dealForm.fields.priority")}</Label>
              <Select
                value={form.priority ?? "normal"}
                onValueChange={(v) => set("priority", v as DealInput["priority"])}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {DEAL_PRIORITIES.map((p) => (
                    <SelectItem key={p} value={p}>
                      {t(DEAL_PRIORITY_KEYS[p])}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label>{t("dealForm.fields.status")}</Label>
              <Select
                value={form.status ?? "open"}
                onValueChange={(v) => set("status", v as DealInput["status"])}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {DEAL_STATUSES.map((s) => (
                    <SelectItem key={s} value={s}>
                      {t(DEAL_STATUS_KEYS[s])}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label>{t("dealForm.fields.owner")}</Label>
              <Select
                value={form.owner_id ?? "__none__"}
                onValueChange={(v) => set("owner_id", v === "__none__" ? null : v)}
              >
                <SelectTrigger>
                  <SelectValue placeholder={t("dealForm.owner.unassigned")} />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="__none__">{t("dealForm.owner.unassigned")}</SelectItem>
                  {(members ?? []).map((m) => (
                    <SelectItem key={m.user_id} value={m.user_id}>
                      {m.display_name ?? m.email ?? m.user_id.slice(0, 6)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <div>
              <Label>{t("dealForm.fields.relatedContact")}</Label>
              <Select
                value={form.contact_id ?? "__none__"}
                onValueChange={(v) => set("contact_id", v === "__none__" ? null : v)}
              >
                <SelectTrigger>
                  <SelectValue placeholder={t("dealForm.related.none")} />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="__none__">{t("dealForm.related.none")}</SelectItem>
                  {contactOptions.slice(0, 200).map((c) => (
                    <SelectItem key={c.id} value={c.id}>
                      {c.full_name ||
                        [c.first_name, c.last_name].filter(Boolean).join(" ") ||
                        c.email ||
                        c.phone ||
                        c.id.slice(0, 6)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label>{t("dealForm.fields.relatedCompany")}</Label>
              <Select
                value={form.company_id ?? "__none__"}
                onValueChange={(v) => set("company_id", v === "__none__" ? null : v)}
              >
                <SelectTrigger>
                  <SelectValue placeholder={t("dealForm.related.none")} />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="__none__">{t("dealForm.related.none")}</SelectItem>
                  {companyOptions.slice(0, 200).map((c) => (
                    <SelectItem key={c.id} value={c.id}>
                      {c.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>

          <div>
            <Label>{t("dealForm.fields.source")}</Label>
            <Input
              value={form.source ?? ""}
              onChange={(e) => set("source", e.target.value)}
              placeholder={t("dealForm.fields.sourcePlaceholder")}
            />
          </div>

          <div>
            <Label>{t("dealForm.fields.tags")}</Label>
            <div className="flex gap-2">
              <Input
                value={tagInput}
                onChange={(e) => setTagInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    addTag();
                  }
                }}
                placeholder={t("dealForm.fields.addTagPlaceholder")}
              />
              <Button type="button" variant="outline" onClick={addTag}>
                {t("common:actions.add")}
              </Button>
            </div>
            {(form.tags ?? []).length > 0 && (
              <div className="flex flex-wrap gap-1.5 mt-2">
                {(form.tags ?? []).map((tag) => (
                  <Badge key={tag} variant="secondary" className="gap-1">
                    {tag}
                    <button onClick={() => removeTag(tag)} className="hover:text-destructive">
                      <X className="w-3 h-3" />
                    </button>
                  </Badge>
                ))}
              </div>
            )}
          </div>
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)} disabled={busy}>
            {t("common:actions.cancel")}
          </Button>
          <Button onClick={submit} disabled={busy}>
            {busy && <Loader2 className="w-4 h-4 mr-1.5 animate-spin" />}
            {isEdit ? t("common:actions.saveChanges") : t("dealForm.actions.createDeal")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
