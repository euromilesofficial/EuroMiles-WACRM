import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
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
import { X } from "lucide-react";
import { toast } from "sonner";
import {
  useCreateLead,
  useUpdateLead,
  LEAD_STATUSES,
  LEAD_RATINGS,
  LEAD_SOURCES,
  type LeadInput,
  type LeadRow,
} from "@/hooks/use-leads";
import { useWorkspaceMembers, useCurrentWorkspace } from "@/hooks/use-workspace";
import { DateTimePicker } from "@/shared/components";
import { CustomFieldsSection } from "@/components/app/custom-fields/custom-fields-section";

const LEAD_STATUS_KEYS = {
  new: "leadForm.statuses.new",
  contacted: "leadForm.statuses.contacted",
  working: "leadForm.statuses.working",
  qualified: "leadForm.statuses.qualified",
  unqualified: "leadForm.statuses.unqualified",
  disqualified: "leadForm.statuses.disqualified",
  nurturing: "leadForm.statuses.nurturing",
  converted: "leadForm.statuses.converted",
} as const satisfies Record<(typeof LEAD_STATUSES)[number], string>;

const LEAD_SOURCE_KEYS = {
  website: "leadForm.sources.website",
  referral: "leadForm.sources.referral",
  cold_outbound: "leadForm.sources.coldOutbound",
  event: "leadForm.sources.event",
  advertising: "leadForm.sources.advertising",
  social: "leadForm.sources.social",
  partner: "leadForm.sources.partner",
  import: "leadForm.sources.import",
  manual: "leadForm.sources.manual",
  other: "leadForm.sources.other",
} as const satisfies Record<(typeof LEAD_SOURCES)[number], string>;

const LEAD_RATING_KEYS = {
  hot: "leadForm.ratings.hot",
  warm: "leadForm.ratings.warm",
  cold: "leadForm.ratings.cold",
} as const satisfies Record<(typeof LEAD_RATINGS)[number], string>;

type Props = {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  initial?: LeadRow | null;
};

export function LeadFormDialog({ open, onOpenChange, initial }: Props) {
  const { t } = useTranslation(["crm", "common"]);
  const isEdit = !!initial;
  const { active } = useCurrentWorkspace();
  const { data: members } = useWorkspaceMembers(active?.id);
  const create = useCreateLead();
  const update = useUpdateLead();

  const [form, setForm] = useState<LeadInput>(() => baseline(initial));
  const [tagInput, setTagInput] = useState("");

  useEffect(() => {
    if (open) {
      setForm(baseline(initial));
      setTagInput("");
    }
  }, [open, initial]);

  const set = <K extends keyof LeadInput>(k: K, v: LeadInput[K]) =>
    setForm((s) => ({ ...s, [k]: v }));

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

  const submit = async () => {
    if (!form.email && !form.phone && !form.first_name && !form.last_name && !form.company_name) {
      return toast.error(t("leadForm.errors.missingIdentity"));
    }
    try {
      if (isEdit && initial) {
        await update.mutateAsync({ id: initial.id, patch: form });
        toast.success(t("leadForm.toasts.updated"));
      } else {
        await create.mutateAsync(form);
        toast.success(t("leadForm.toasts.captured"));
      }
      onOpenChange(false);
    } catch (e: unknown) {
      toast.error((e as Error).message || t("leadForm.errors.saveFailed"));
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{isEdit ? t("leadForm.editTitle") : t("leadForm.newTitle")}</DialogTitle>
        </DialogHeader>
        <div className="grid gap-3">
          <div className="grid grid-cols-2 gap-3">
            <Field label={t("leadForm.fields.firstName")}>
              <Input
                value={form.first_name ?? ""}
                onChange={(e) => set("first_name", e.target.value)}
              />
            </Field>
            <Field label={t("leadForm.fields.lastName")}>
              <Input
                value={form.last_name ?? ""}
                onChange={(e) => set("last_name", e.target.value)}
              />
            </Field>
            <Field label={t("leadForm.fields.email")}>
              <Input
                type="email"
                value={form.email ?? ""}
                onChange={(e) => set("email", e.target.value)}
              />
            </Field>
            <Field label={t("leadForm.fields.phone")}>
              <Input value={form.phone ?? ""} onChange={(e) => set("phone", e.target.value)} />
            </Field>
            <Field label={t("leadForm.fields.company")}>
              <Input
                value={form.company_name ?? ""}
                onChange={(e) => set("company_name", e.target.value)}
              />
            </Field>
            <Field label={t("leadForm.fields.jobTitle")}>
              <Input
                value={form.job_title ?? ""}
                onChange={(e) => set("job_title", e.target.value)}
              />
            </Field>
          </div>

          <div className="grid grid-cols-3 gap-3">
            <Field label={t("leadForm.fields.source")}>
              <Select value={form.source ?? "manual"} onValueChange={(v) => set("source", v)}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {LEAD_SOURCES.map((s) => (
                    <SelectItem key={s} value={s}>
                      {t(LEAD_SOURCE_KEYS[s])}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>
            <Field label={t("leadForm.fields.status")}>
              <Select value={form.status ?? "new"} onValueChange={(v) => set("status", v)}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {LEAD_STATUSES.map((s) => (
                    <SelectItem key={s} value={s}>
                      {t(LEAD_STATUS_KEYS[s])}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>
            <Field label={t("leadForm.fields.rating")}>
              <Select
                value={form.rating ?? "none"}
                onValueChange={(v) => set("rating", v === "none" ? null : v)}
              >
                <SelectTrigger>
                  <SelectValue placeholder="—" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">{t("leadForm.ratings.unrated")}</SelectItem>
                  {LEAD_RATINGS.map((s) => (
                    <SelectItem key={s} value={s}>
                      {t(LEAD_RATING_KEYS[s])}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <Field label={t("leadForm.fields.owner")}>
              <Select
                value={form.owner_id ?? "unassigned"}
                onValueChange={(v) => set("owner_id", v === "unassigned" ? null : v)}
              >
                <SelectTrigger>
                  <SelectValue placeholder={t("leadForm.owner.unassigned")} />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="unassigned">{t("leadForm.owner.unassigned")}</SelectItem>
                  {(members ?? []).map((m) => (
                    <SelectItem key={m.user_id} value={m.user_id}>
                      {m.display_name || m.user_id.slice(0, 8)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>
            <Field label={t("leadForm.fields.nextFollowUp")}>
              <DateTimePicker
                value={form.next_follow_up_at ? new Date(form.next_follow_up_at) : undefined}
                onChange={(d) => set("next_follow_up_at", d ? d.toISOString() : null)}
              />
            </Field>
          </div>

          <Field label={t("leadForm.fields.leadScore", { score: form.score ?? 0 })}>
            <Slider
              value={[form.score ?? 0]}
              min={0}
              max={100}
              step={1}
              onValueChange={([v]) => set("score", v)}
            />
          </Field>
          <Field label={t("leadForm.fields.scoreReason")}>
            <Input
              value={form.score_reason ?? ""}
              onChange={(e) => set("score_reason", e.target.value)}
              placeholder={t("leadForm.fields.scoreReasonPlaceholder")}
            />
          </Field>

          <Field label={t("leadForm.fields.tags")}>
            <div className="flex flex-wrap gap-1.5 mb-2">
              {(form.tags ?? []).map((tag) => (
                <span
                  key={tag}
                  className="inline-flex items-center gap-1 rounded-control bg-(--brand-soft) text-accent text-xs px-2 py-1"
                >
                  {tag}
                  <button type="button" onClick={() => removeTag(tag)} className="hover:opacity-70">
                    <X className="w-3 h-3" />
                  </button>
                </span>
              ))}
            </div>
            <div className="flex gap-2">
              <Input
                value={tagInput}
                onChange={(e) => setTagInput(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && (e.preventDefault(), addTag())}
                placeholder={t("leadForm.fields.addTagPlaceholder")}
              />
              <Button type="button" variant="secondary" onClick={addTag}>
                {t("common:actions.add")}
              </Button>
            </div>
          </Field>

          <Field label={t("leadForm.fields.notes")}>
            <RichTextarea
              rows={3}
              value={form.notes ?? ""}
              onChange={(value) => set("notes", value)}
            />
          </Field>
          <CustomFieldsSection
            entity="lead"
            values={form.custom_fields ?? {}}
            onChange={(next) => set("custom_fields", next)}
          />
        </div>

        <DialogFooter>
          <Button variant="ghost" onClick={() => onOpenChange(false)}>
            {t("common:actions.cancel")}
          </Button>
          <Button onClick={submit} disabled={create.isPending || update.isPending}>
            {isEdit ? t("common:actions.save") : t("leadForm.actions.capture")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="grid gap-1.5">
      <Label className="text-xs">{label}</Label>
      {children}
    </div>
  );
}

function baseline(l?: LeadRow | null): LeadInput {
  return {
    first_name: l?.first_name ?? null,
    last_name: l?.last_name ?? null,
    email: l?.email ?? null,
    phone: l?.phone ?? null,
    company_name: l?.company_name ?? null,
    job_title: l?.job_title ?? null,
    source: l?.source ?? "manual",
    status: l?.status ?? "new",
    score: l?.score ?? 0,
    score_reason: l?.score_reason ?? null,
    rating: l?.rating ?? null,
    owner_id: l?.owner_id ?? null,
    next_follow_up_at: l?.next_follow_up_at ?? null,
    tags: l?.tags ?? [],
    notes: l?.notes ?? null,
    custom_fields: l?.custom_fields ?? {},
  };
}
