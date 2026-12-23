import { useEffect, useState } from "react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Slider } from "@/components/ui/slider";
import { Textarea } from "@/components/ui/textarea";
import { X } from "lucide-react";
import { toast } from "sonner";
import { useTranslation } from "react-i18next";
import {
  useUpdateCustomer,
  CUSTOMER_STATUSES,
  type CustomerRow,
  type CustomerPatch,
} from "@/hooks/use-customers";

type Props = { open: boolean; onOpenChange: (v: boolean) => void; customer: CustomerRow | null };

const CUSTOMER_STATUS_KEYS = {
  prospect: "customerEdit.statuses.prospect",
  active: "customerEdit.statuses.active",
  at_risk: "customerEdit.statuses.atRisk",
  churned: "customerEdit.statuses.churned",
  vip: "customerEdit.statuses.vip",
} as const satisfies Record<(typeof CUSTOMER_STATUSES)[number], string>;

export function CustomerEditDialog({ open, onOpenChange, customer }: Props) {
  const { t } = useTranslation(["crm", "common"]);
  const update = useUpdateCustomer();
  const [form, setForm] = useState<CustomerPatch>({});
  const [segInput, setSegInput] = useState("");
  const [prefsText, setPrefsText] = useState("{}");

  useEffect(() => {
    if (open && customer) {
      setForm({
        customer_status: customer.customer_status ?? "active",
        customer_lifetime_value: customer.customer_lifetime_value ?? null,
        customer_health_score: customer.customer_health_score ?? 50,
        segments: customer.segments ?? [],
      });
      setPrefsText(JSON.stringify(customer.preferences ?? {}, null, 2));
      setSegInput("");
    }
  }, [open, customer]);

  const addSeg = () => {
    const s = segInput.trim();
    if (!s) return;
    if (!(form.segments ?? []).includes(s))
      setForm((f) => ({ ...f, segments: [...(f.segments ?? []), s] }));
    setSegInput("");
  };
  const removeSeg = (s: string) =>
    setForm((f) => ({ ...f, segments: (f.segments ?? []).filter((x) => x !== s) }));

  const submit = async () => {
    if (!customer) return;
    let preferences: Record<string, unknown> | undefined;
    try {
      preferences = prefsText.trim() ? JSON.parse(prefsText) : {};
    } catch {
      return toast.error(t("customerEdit.toasts.invalidJson"));
    }
    try {
      await update.mutateAsync({ id: customer.id, patch: { ...form, preferences } });
      toast.success(t("customerEdit.toasts.updated"));
      onOpenChange(false);
    } catch (e: unknown) {
      toast.error((e as Error).message || t("customerEdit.toasts.saveError"));
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>{t("customerEdit.title")}</DialogTitle>
        </DialogHeader>
        <div className="grid gap-3">
          <Field label={t("customerEdit.fields.status")}>
            <Select
              value={form.customer_status ?? "active"}
              onValueChange={(v) => setForm((f) => ({ ...f, customer_status: v }))}
            >
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {CUSTOMER_STATUSES.map((s) => (
                  <SelectItem key={s} value={s}>
                    {t(CUSTOMER_STATUS_KEYS[s])}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Field>
          <Field label={t("customerEdit.fields.lifetimeValue")}>
            <Input
              type="number"
              value={form.customer_lifetime_value ?? ""}
              onChange={(e) =>
                setForm((f) => ({
                  ...f,
                  customer_lifetime_value: e.target.value ? Number(e.target.value) : null,
                }))
              }
            />
          </Field>
          <Field
            label={t("customerEdit.fields.healthScore", { value: form.customer_health_score ?? 0 })}
          >
            <Slider
              value={[form.customer_health_score ?? 0]}
              min={0}
              max={100}
              step={1}
              onValueChange={([v]) => setForm((f) => ({ ...f, customer_health_score: v }))}
            />
          </Field>
          <Field label={t("customerEdit.fields.segments")}>
            <div className="flex flex-wrap gap-1.5 mb-2">
              {(form.segments ?? []).map((s) => (
                <span
                  key={s}
                  className="inline-flex items-center gap-1 rounded-control bg-(--brand-soft) text-accent text-xs px-2 py-1"
                >
                  {s}
                  <button type="button" onClick={() => removeSeg(s)} className="hover:opacity-70">
                    <X className="w-3 h-3" />
                  </button>
                </span>
              ))}
            </div>
            <div className="flex gap-2">
              <Input
                value={segInput}
                onChange={(e) => setSegInput(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && (e.preventDefault(), addSeg())}
                placeholder={t("customerEdit.placeholders.segments")}
              />
              <Button type="button" variant="secondary" onClick={addSeg}>
                {t("common:actions.add")}
              </Button>
            </div>
          </Field>
          <Field label={t("customerEdit.fields.preferencesJson")}>
            <Textarea
              rows={4}
              value={prefsText}
              onChange={(e) => setPrefsText(e.target.value)}
              className="font-mono text-xs"
            />
          </Field>
        </div>
        <DialogFooter>
          <Button variant="ghost" onClick={() => onOpenChange(false)}>
            {t("common:actions.cancel")}
          </Button>
          <Button onClick={submit} disabled={update.isPending}>
            {t("common:actions.save")}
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
