import { usePlatformCurrencies } from "@/hooks/use-platform-locale";
import { CURRENCY_CODES } from "@/lib/i18n/locale-data";
import { requireWorkspaceRole } from "@/lib/rbac";
import { createFileRoute } from "@tanstack/react-router";
import { useState, useMemo, useEffect } from "react";
import { useTranslation } from "react-i18next";
import type { TFunction } from "i18next";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import {
  FileText,
  Plus,
  Printer,
  Download,
  Mail,
  Trash2,
  CheckCircle2,
  XCircle,
  Palette,
  Loader2,
  Receipt,
  RefreshCw,
  FileMinus,
} from "lucide-react";
import { toast } from "sonner";

import { AppTopbar } from "@/components/app/app-topbar";
import { useActiveOrganization } from "@/hooks/use-organization";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { ColorPicker } from "@/components/ui/color-picker";
import { Input } from "@/components/ui/input";
import { ExpandableSearch } from "@/components/ui/expandable-search";
import { DatePicker, fromDateString, toDateString } from "@/shared/components";
import { Label } from "@/components/ui/label";
import { Checkbox } from "@/components/ui/checkbox";
import { Textarea } from "@/components/ui/textarea";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import {
  Table,
  TableHeader,
  TableRow,
  TableHead,
  TableBody,
  TableCell,
} from "@/components/ui/table";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
  DialogTrigger,
  DialogDescription,
} from "@/components/ui/dialog";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { ScrollArea } from "@/components/ui/scroll-area";

import {
  listBillingDocuments,
  getBillingDocument,
  createBillingDocument,
  issueBillingDocument,
  voidBillingDocument,
  markDocumentSent,
  deleteBillingDocument,
  listDocumentTemplates,
  upsertDocumentTemplate,
  listTaxRates,
} from "@/lib/billing/documents.functions";
import {
  downloadDocumentPdf,
  printDocumentPdf,
  type DocumentLike,
  type TemplateLike,
} from "@/lib/billing/document-pdf";
import { useTenantCurrency } from "@/hooks/use-currency";
import { useTenantTimezone, useZonedDateFormatter } from "@/hooks/use-timezone";
import { formatInTimezone } from "@/lib/datetime/timezone";

export const Route = createFileRoute("/_authenticated/billing-documents")({
  beforeLoad: requireWorkspaceRole("owner", "admin"),
  staticData: { breadcrumb: "Billing Documents" },
  head: () => ({
    meta: [
      { title: "Billing Documents" },
      {
        name: "description",
        content:
          "Manage invoices, credit notes, receipts, and refund receipts with branded templates, tax rules, and localization.",
      },
    ],
  }),
  component: BillingDocumentsPage,
});

type DocType = "invoice" | "credit_note" | "receipt" | "refund_receipt";
const DOC_TYPES: DocType[] = ["invoice", "credit_note", "receipt", "refund_receipt"];
const DOC_ICONS: Record<DocType, typeof FileText> = {
  invoice: FileText,
  credit_note: FileMinus,
  receipt: Receipt,
  refund_receipt: RefreshCw,
};

const LOCALES = [
  { value: "en-US", label: "English (US)" },
  { value: "en-GB", label: "English (UK)" },
  { value: "de-DE", label: "Deutsch" },
  { value: "es-ES", label: "Español" },
  { value: "fr-FR", label: "Français" },
  { value: "pt-BR", label: "Português (BR)" },
  { value: "it-IT", label: "Italiano" },
  { value: "nb-NO", label: "Norsk" },
  { value: "hi-IN", label: "हिन्दी" },
  { value: "ar-SA", label: "العربية" },
];

const CURRENCIES = CURRENCY_CODES;

function money(cents: number, currency: string, locale = "en-US") {
  return new Intl.NumberFormat(locale, { style: "currency", currency }).format(cents / 100);
}

function docPluralLabel(t: TFunction<["settings", "common"]>, docType: DocType): string {
  switch (docType) {
    case "invoice":
      return t("settings:billingDocs.docTypesPlural.invoice");
    case "credit_note":
      return t("settings:billingDocs.docTypesPlural.creditNote");
    case "receipt":
      return t("settings:billingDocs.docTypesPlural.receipt");
    case "refund_receipt":
      return t("settings:billingDocs.docTypesPlural.refundReceipt");
  }
}

function docSingularLabel(t: TFunction<["settings", "common"]>, docType: string): string {
  switch (docType) {
    case "invoice":
      return t("settings:billingDocs.docTypesSingular.invoice");
    case "credit_note":
      return t("settings:billingDocs.docTypesSingular.creditNote");
    case "receipt":
      return t("settings:billingDocs.docTypesSingular.receipt");
    case "refund_receipt":
      return t("settings:billingDocs.docTypesSingular.refundReceipt");
    default:
      return docType.replace(/_/g, " ");
  }
}

function docEmptyLabel(t: TFunction<["settings", "common"]>, docType: DocType): string {
  switch (docType) {
    case "invoice":
      return t("settings:billingDocs.empty.invoice");
    case "credit_note":
      return t("settings:billingDocs.empty.creditNote");
    case "receipt":
      return t("settings:billingDocs.empty.receipt");
    case "refund_receipt":
      return t("settings:billingDocs.empty.refundReceipt");
  }
}

function docStatusLabel(t: TFunction<["settings", "common"]>, status: string): string {
  switch (status) {
    case "draft":
      return t("settings:billingDocs.statuses.draft");
    case "issued":
      return t("settings:billingDocs.statuses.issued");
    case "sent":
      return t("settings:billingDocs.statuses.sent");
    case "paid":
      return t("settings:billingDocs.statuses.paid");
    case "void":
      return t("settings:billingDocs.statuses.void");
    case "refunded":
      return t("settings:billingDocs.statuses.refunded");
    default:
      return status;
  }
}

function statusBadge(status: string, label: string) {
  const variants: Record<string, string> = {
    draft: "bg-muted text-muted-foreground",
    issued: "bg-blue-500/15 text-blue-600 dark:text-blue-400",
    sent: "bg-purple-500/15 text-purple-600 dark:text-purple-400",
    paid: "bg-(--brand-soft) text-emerald-600 dark:text-emerald-400",
    void: "bg-red-500/15 text-red-600 dark:text-red-400",
    refunded: "bg-amber-500/15 text-amber-600 dark:text-amber-400",
  };
  return (
    <Badge className={variants[status] ?? ""} variant="outline">
      {label}
    </Badge>
  );
}

function BillingDocumentsPage() {
  const { t } = useTranslation(["settings", "common"]);
  const tz = useTenantTimezone();
  const { active: org } = useActiveOrganization();
  const qc = useQueryClient();
  const [tab, setTab] = useState<DocType>("invoice");
  const [search, setSearch] = useState("");
  const [openNew, setOpenNew] = useState(false);
  const [openTpl, setOpenTpl] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const listFn = useServerFn(listBillingDocuments);
  const tplListFn = useServerFn(listDocumentTemplates);
  const ratesFn = useServerFn(listTaxRates);

  const documents = useQuery({
    queryKey: ["billing-documents", org?.id, tab, search],
    enabled: !!org?.id,
    queryFn: () =>
      listFn({ data: { organization_id: org!.id, type: tab, search: search || undefined } }),
  });

  const templates = useQuery({
    queryKey: ["billing-doc-templates", org?.id],
    enabled: !!org?.id,
    queryFn: () => tplListFn({ data: { organization_id: org!.id } }),
  });

  const taxRates = useQuery({ queryKey: ["tax-rates"], queryFn: () => ratesFn() });

  const refresh = () => {
    qc.invalidateQueries({ queryKey: ["billing-documents"] });
    qc.invalidateQueries({ queryKey: ["billing-doc-templates"] });
  };

  return (
    <div className="flex flex-col h-full">
      <AppTopbar
        title={t("settings:billingDocs.title")}
        subtitle={t("settings:billingDocs.subtitle")}
      />
      <div className="flex-1 overflow-auto p-6 space-y-6 max-w-7xl w-full mx-auto">
        <Tabs value={tab} onValueChange={(v) => setTab(v as DocType)}>
          {/* One toolbar row: document tabs left, search + actions right */}
          <div className="flex flex-wrap items-center gap-2">
            <TabsList>
              {DOC_TYPES.map((docType) => {
                const Icon = DOC_ICONS[docType];
                return (
                  <TabsTrigger key={docType} value={docType} className="gap-2">
                    <Icon className="h-4 w-4" /> {docPluralLabel(t, docType)}
                  </TabsTrigger>
                );
              })}
            </TabsList>
            <div className="ml-auto flex items-center gap-2">
              <ExpandableSearch
                value={search}
                onChange={setSearch}
                placeholder={t("settings:billingDocs.searchPlaceholder")}
              />
              <Button variant="outline" className="rounded-full" onClick={() => setOpenTpl(true)}>
                <Palette className="h-4 w-4" /> {t("settings:billingDocs.templatesButton")}
              </Button>
              <Button className="rounded-full" onClick={() => setOpenNew(true)}>
                <Plus className="h-4 w-4" /> {t("settings:billingDocs.newDocumentButton")}
              </Button>
            </div>
          </div>

          {DOC_TYPES.map((docType) => (
            <TabsContent key={docType} value={docType} className="mt-4">
              <Card className="p-0 overflow-hidden">
                {documents.isLoading ? (
                  <div className="py-16 text-center text-muted-foreground">
                    <Loader2 className="h-6 w-6 mx-auto animate-spin" />
                  </div>
                ) : (documents.data ?? []).length === 0 ? (
                  <div className="py-16 text-center text-muted-foreground">
                    <FileText className="h-8 w-8 mx-auto mb-3 opacity-50" />
                    <p className="text-base">{docEmptyLabel(t, docType)}</p>
                  </div>
                ) : (
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>{t("settings:billingDocs.table.number")}</TableHead>
                        <TableHead>{t("settings:billingDocs.table.customer")}</TableHead>
                        <TableHead>{t("settings:billingDocs.table.issued")}</TableHead>
                        <TableHead>{t("settings:billingDocs.table.status")}</TableHead>
                        <TableHead className="text-right">
                          {t("settings:billingDocs.table.total")}
                        </TableHead>
                        <TableHead className="w-[100px]"></TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {(documents.data ?? []).map((d: any) => (
                        <TableRow
                          key={d.id}
                          className="cursor-pointer hover:bg-muted/50"
                          onClick={() => setSelectedId(d.id)}
                        >
                          <TableCell className="font-mono font-medium">{d.number}</TableCell>
                          <TableCell>
                            <div className="font-medium">{d.customer_name ?? "—"}</div>
                            {d.customer_email && (
                              <div className="text-xs text-muted-foreground">
                                {d.customer_email}
                              </div>
                            )}
                          </TableCell>
                          <TableCell className="text-base text-muted-foreground">
                            {formatInTimezone(
                              d.issued_at ?? d.created_at,
                              tz,
                              { dateStyle: "medium" },
                              d.locale,
                            )}
                          </TableCell>
                          <TableCell>
                            {statusBadge(d.status, docStatusLabel(t, d.status))}
                          </TableCell>
                          <TableCell className="text-right font-medium">
                            {money(d.total_cents, d.currency, d.locale)}
                          </TableCell>
                          <TableCell></TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                )}
              </Card>
            </TabsContent>
          ))}
        </Tabs>
      </div>

      {openNew && org && (
        <NewDocumentDialog
          open={openNew}
          onOpenChange={setOpenNew}
          organizationId={org.id}
          defaultType={tab}
          templates={templates.data ?? []}
          taxRates={taxRates.data ?? []}
          onCreated={() => {
            setOpenNew(false);
            refresh();
          }}
        />
      )}
      {openTpl && org && (
        <TemplatesDialog
          open={openTpl}
          onOpenChange={setOpenTpl}
          organizationId={org.id}
          templates={templates.data ?? []}
          onChanged={refresh}
        />
      )}
      {selectedId && (
        <DocumentDetail id={selectedId} onClose={() => setSelectedId(null)} onChanged={refresh} />
      )}
    </div>
  );
}

// -------------------- New Document Dialog --------------------

interface LineDraft {
  description: string;
  quantity: number;
  unit_amount_cents: number;
  tax_rate_id?: string | null;
}

function NewDocumentDialog({
  open,
  onOpenChange,
  organizationId,
  defaultType,
  templates,
  taxRates,
  onCreated,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  organizationId: string;
  defaultType: DocType;
  templates: any[];
  taxRates: any[];
  onCreated: () => void;
}) {
  const { t } = useTranslation(["settings", "common"]);
  const [type, setType] = useState<DocType>(defaultType);
  const [templateId, setTemplateId] = useState<string>(
    templates.find((tpl) => tpl.is_default)?.id ?? "",
  );
  const tenantCurrency = useTenantCurrency();
  const [customerName, setCustomerName] = useState("");
  const [customerEmail, setCustomerEmail] = useState("");
  const [customerTaxId, setCustomerTaxId] = useState("");
  const [currency, setCurrency] = useState(tenantCurrency);
  const currencies = usePlatformCurrencies(currency);
  // Sync currency when org data loads asynchronously (useState initial value
  // is captured at first render before the org query resolves).
  useEffect(() => {
    setCurrency(tenantCurrency);
  }, [tenantCurrency]);
  const [locale, setLocale] = useState("en-US");
  const [notes, setNotes] = useState("");
  const [dueAt, setDueAt] = useState("");
  const [discount, setDiscount] = useState(0);
  const [taxExempt, setTaxExempt] = useState(false);
  const [items, setItems] = useState<LineDraft[]>([
    { description: "", quantity: 1, unit_amount_cents: 0, tax_rate_id: null },
  ]);

  const createFn = useServerFn(createBillingDocument);
  const issueFn = useServerFn(issueBillingDocument);

  const totals = useMemo(() => {
    let sub = 0;
    let tax = 0;
    for (const it of items) {
      const line = Math.round(it.quantity * it.unit_amount_cents);
      sub += line;
      if (!taxExempt && it.tax_rate_id) {
        const r = taxRates.find((rate) => rate.id === it.tax_rate_id);
        if (r) tax += Math.round((line * Number(r.rate_percent)) / 100);
      }
    }
    return { sub, tax, total: sub - discount + tax };
  }, [items, discount, taxExempt, taxRates]);

  const create = useMutation({
    mutationFn: async (issue: boolean) => {
      const doc = await createFn({
        data: {
          organization_id: organizationId,
          type,
          template_id: templateId || undefined,
          customer_name: customerName || undefined,
          customer_email: customerEmail || undefined,
          customer_tax_id: customerTaxId || undefined,
          currency,
          locale,
          discount_cents: discount,
          line_items: items
            .filter((i) => i.description)
            .map((i) => ({
              description: i.description,
              quantity: Number(i.quantity),
              unit_amount_cents: Number(i.unit_amount_cents),
              tax_rate_id: i.tax_rate_id || undefined,
            })),
          notes: notes || undefined,
          due_at: dueAt ? new Date(dueAt).toISOString() : undefined,
          tax_exempt: taxExempt,
        },
      });
      if (issue) await issueFn({ data: { id: (doc as any).id } });
      return doc;
    },
    onSuccess: () => {
      toast.success(t("settings:billingDocs.toasts.created"));
      onCreated();
    },
    onError: (e: unknown) =>
      toast.error(e instanceof Error ? e.message : t("settings:billingDocs.errors.failed")),
  });

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-3xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{t("settings:billingDocs.newDialog.title")}</DialogTitle>
          <DialogDescription>{t("settings:billingDocs.newDialog.description")}</DialogDescription>
        </DialogHeader>

        <div className="grid grid-cols-2 gap-4">
          <div className="space-y-2">
            <Label>{t("settings:billingDocs.newDialog.documentType")}</Label>
            <Select value={type} onValueChange={(v) => setType(v as DocType)}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="invoice">{docSingularLabel(t, "invoice")}</SelectItem>
                <SelectItem value="credit_note">{docSingularLabel(t, "credit_note")}</SelectItem>
                <SelectItem value="receipt">{docSingularLabel(t, "receipt")}</SelectItem>
                <SelectItem value="refund_receipt">
                  {docSingularLabel(t, "refund_receipt")}
                </SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-2">
            <Label>{t("settings:billingDocs.newDialog.template")}</Label>
            <Select value={templateId} onValueChange={setTemplateId}>
              <SelectTrigger>
                <SelectValue placeholder={t("settings:billingDocs.newDialog.noTemplate")} />
              </SelectTrigger>
              <SelectContent>
                {templates.map((tpl) => (
                  <SelectItem key={tpl.id} value={tpl.id}>
                    {tpl.name}
                    {tpl.is_default ? ` • ${t("settings:billingDocs.templates.defaultTag")}` : ""}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-2">
            <Label>{t("settings:billingDocs.newDialog.customerName")}</Label>
            <Input value={customerName} onChange={(e) => setCustomerName(e.target.value)} />
          </div>
          <div className="space-y-2">
            <Label>{t("settings:billingDocs.newDialog.customerEmail")}</Label>
            <Input
              type="email"
              value={customerEmail}
              onChange={(e) => setCustomerEmail(e.target.value)}
            />
          </div>
          <div className="space-y-2">
            <Label>{t("settings:billingDocs.newDialog.customerTaxId")}</Label>
            <Input value={customerTaxId} onChange={(e) => setCustomerTaxId(e.target.value)} />
          </div>
          <div className="space-y-2">
            <Label>{t("settings:billingDocs.newDialog.dueDate")}</Label>
            <DatePicker value={fromDateString(dueAt)} onChange={(d) => setDueAt(toDateString(d))} />
          </div>
          <div className="space-y-2">
            <Label>{t("settings:billingDocs.newDialog.currency")}</Label>
            <Select value={currency} onValueChange={setCurrency}>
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
          <div className="space-y-2">
            <Label>{t("settings:billingDocs.newDialog.locale")}</Label>
            <Select value={locale} onValueChange={setLocale}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {LOCALES.map((l) => (
                  <SelectItem key={l.value} value={l.value}>
                    {l.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </div>

        <div className="space-y-2 mt-2">
          <div className="flex items-center justify-between">
            <Label>{t("settings:billingDocs.newDialog.lineItems")}</Label>
            <div className="flex items-center gap-2 text-xs text-muted-foreground">
              <Checkbox
                id="tax-exempt"
                checked={taxExempt}
                onCheckedChange={(v) => setTaxExempt(v === true)}
              />
              <Label htmlFor="tax-exempt" className="font-normal text-xs text-muted-foreground">
                {t("settings:billingDocs.newDialog.taxExempt")}
              </Label>
            </div>
          </div>
          <div className="border rounded-control divide-y">
            {items.map((it, idx) => (
              <div key={idx} className="grid grid-cols-12 gap-2 p-2 items-center">
                <Input
                  className="col-span-5"
                  placeholder={t("settings:billingDocs.newDialog.lineDescriptionPlaceholder")}
                  value={it.description}
                  onChange={(e) =>
                    setItems((s) =>
                      s.map((r, i) => (i === idx ? { ...r, description: e.target.value } : r)),
                    )
                  }
                />
                <Input
                  className="col-span-1"
                  type="number"
                  min={0}
                  step="0.01"
                  value={it.quantity}
                  onChange={(e) =>
                    setItems((s) =>
                      s.map((r, i) => (i === idx ? { ...r, quantity: Number(e.target.value) } : r)),
                    )
                  }
                />
                <Input
                  className="col-span-2"
                  type="number"
                  min={0}
                  step="0.01"
                  placeholder={t("settings:billingDocs.newDialog.unitPricePlaceholder")}
                  value={(it.unit_amount_cents / 100).toString()}
                  onChange={(e) =>
                    setItems((s) =>
                      s.map((r, i) =>
                        i === idx
                          ? { ...r, unit_amount_cents: Math.round(Number(e.target.value) * 100) }
                          : r,
                      ),
                    )
                  }
                />
                <Select
                  value={it.tax_rate_id ?? "none"}
                  onValueChange={(v) =>
                    setItems((s) =>
                      s.map((r, i) =>
                        i === idx ? { ...r, tax_rate_id: v === "none" ? null : v } : r,
                      ),
                    )
                  }
                >
                  <SelectTrigger className="col-span-3">
                    <SelectValue placeholder={t("settings:billingDocs.newDialog.noTax")} />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="none">
                      {t("settings:billingDocs.newDialog.noTax")}
                    </SelectItem>
                    {taxRates.map((r: any) => (
                      <SelectItem key={r.id} value={r.id}>
                        {r.name} ({Number(r.rate_percent)}%)
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <Button
                  size="iconSM"
                  variant="outline"
                  className="col-span-1 justify-self-end rounded-full"
                  onClick={() => setItems((s) => s.filter((_, i) => i !== idx))}
                >
                  <Trash2 className="h-4 w-4" />
                </Button>
              </div>
            ))}
          </div>
          <Button
            variant="outline"
            size="sm"
            onClick={() =>
              setItems((s) => [
                ...s,
                { description: "", quantity: 1, unit_amount_cents: 0, tax_rate_id: null },
              ])
            }
          >
            <Plus className="h-4 w-4 " /> {t("settings:billingDocs.newDialog.addLine")}
          </Button>
        </div>

        <div className="grid grid-cols-2 gap-4 mt-2">
          <div className="space-y-2">
            <Label>{t("settings:billingDocs.summary.discount")}</Label>
            <Input
              type="number"
              min={0}
              step="0.01"
              value={(discount / 100).toString()}
              onChange={(e) => setDiscount(Math.round(Number(e.target.value) * 100))}
            />
          </div>
          <div className="space-y-2">
            <Label>{t("settings:billingDocs.newDialog.notes")}</Label>
            <Textarea value={notes} onChange={(e) => setNotes(e.target.value)} rows={2} />
          </div>
        </div>

        <div className="border-t pt-3 space-y-1 text-base">
          <div className="flex justify-between">
            <span className="text-muted-foreground">
              {t("settings:billingDocs.summary.subtotal")}
            </span>
            <span>{money(totals.sub, currency, locale)}</span>
          </div>
          {discount > 0 && (
            <div className="flex justify-between">
              <span className="text-muted-foreground">
                {t("settings:billingDocs.summary.discount")}
              </span>
              <span>-{money(discount, currency, locale)}</span>
            </div>
          )}
          <div className="flex justify-between">
            <span className="text-muted-foreground">{t("settings:billingDocs.summary.tax")}</span>
            <span>{money(totals.tax, currency, locale)}</span>
          </div>
          <div className="flex justify-between font-semibold text-base pt-1">
            <span>{t("settings:billingDocs.summary.total")}</span>
            <span>{money(totals.total, currency, locale)}</span>
          </div>
        </div>

        <DialogFooter>
          <Button variant="ghost" onClick={() => onOpenChange(false)}>
            {t("common:actions.cancel")}
          </Button>
          <Button
            variant="outline"
            disabled={create.isPending}
            onClick={() => create.mutate(false)}
          >
            {t("settings:billingDocs.newDialog.saveDraft")}
          </Button>
          <Button disabled={create.isPending} onClick={() => create.mutate(true)}>
            {create.isPending && <Loader2 className="h-4 w-4 animate-spin" />}
            {t("settings:billingDocs.newDialog.createIssue")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

// -------------------- Templates Dialog --------------------

function TemplatesDialog({
  open,
  onOpenChange,
  organizationId,
  templates,
  onChanged,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  organizationId: string;
  templates: any[];
  onChanged: () => void;
}) {
  const { t } = useTranslation(["settings", "common"]);
  // An invoice template is created in the tenant currency, not dollars.
  const tenantCurrency = useTenantCurrency();
  const [editing, setEditing] = useState<any>(
    templates[0] ?? {
      organization_id: organizationId,
      name: t("settings:billingDocs.templates.defaultName"),
      is_default: true,
      document_type: "invoice",
      primary_color: "#0066FF",
      accent_color: "#0A0A0A",
      number_prefix: "INV-",
      number_padding: 5,
      currency: tenantCurrency,
      locale: "en-US",
    },
  );
  const upsertFn = useServerFn(upsertDocumentTemplate);

  const save = useMutation({
    mutationFn: () => upsertFn({ data: { ...editing, organization_id: organizationId } }),
    onSuccess: () => {
      toast.success(t("settings:billingDocs.templates.savedToast"));
      onChanged();
    },
    onError: (e: unknown) =>
      toast.error(e instanceof Error ? e.message : t("settings:billingDocs.errors.failed")),
  });

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-4xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{t("settings:billingDocs.templates.title")}</DialogTitle>
          <DialogDescription>{t("settings:billingDocs.templates.description")}</DialogDescription>
        </DialogHeader>

        <div className="grid grid-cols-4 gap-4">
          <div className="col-span-1 layer-2 p-2 space-y-1">
            {templates.map((tpl) => (
              <button
                key={tpl.id}
                onClick={() => setEditing(tpl)}
                className={`w-full text-left px-2.5 py-2 rounded-[12px] text-base transition-colors ${editing?.id === tpl.id ? "bg-[var(--bg-row-active)]" : "hover:bg-[var(--bg-row-hover)]"}`}
              >
                <div className="font-medium truncate">{tpl.name}</div>
                {tpl.is_default && (
                  <div className="text-xs text-muted-foreground">
                    {t("settings:billingDocs.templates.defaultBadge")}
                  </div>
                )}
              </button>
            ))}
            <Button
              variant="ghost"
              size="sm"
              className="w-full justify-start"
              onClick={() =>
                setEditing({
                  organization_id: organizationId,
                  name: t("settings:billingDocs.templates.newName"),
                  is_default: false,
                  document_type: "invoice",
                  primary_color: "#0066FF",
                  accent_color: "#0A0A0A",
                  number_prefix: "INV-",
                  number_padding: 5,
                  currency: tenantCurrency,
                  locale: "en-US",
                })
              }
            >
              <Plus className="h-4 w-4" /> {t("settings:billingDocs.templates.newButton")}
            </Button>
          </div>

          <div className="col-span-3 grid grid-cols-2 gap-3">
            <div className="space-y-2 col-span-2">
              <Label>{t("settings:billingDocs.templates.templateName")}</Label>
              <Input
                value={editing.name ?? ""}
                onChange={(e) => setEditing({ ...editing, name: e.target.value })}
              />
            </div>
            <div className="space-y-2">
              <Label>{t("settings:billingDocs.templates.companyName")}</Label>
              <Input
                value={editing.company_name ?? ""}
                onChange={(e) => setEditing({ ...editing, company_name: e.target.value })}
              />
            </div>
            <div className="space-y-2">
              <Label>{t("settings:billingDocs.templates.companyEmail")}</Label>
              <Input
                value={editing.company_email ?? ""}
                onChange={(e) => setEditing({ ...editing, company_email: e.target.value })}
              />
            </div>
            <div className="space-y-2">
              <Label>{t("settings:billingDocs.templates.companyPhone")}</Label>
              <Input
                value={editing.company_phone ?? ""}
                onChange={(e) => setEditing({ ...editing, company_phone: e.target.value })}
              />
            </div>
            <div className="space-y-2">
              <Label>{t("settings:billingDocs.templates.website")}</Label>
              <Input
                value={editing.company_website ?? ""}
                onChange={(e) => setEditing({ ...editing, company_website: e.target.value })}
              />
            </div>
            <div className="space-y-2">
              <Label>{t("settings:billingDocs.templates.taxId")}</Label>
              <Input
                value={editing.company_tax_id ?? ""}
                onChange={(e) => setEditing({ ...editing, company_tax_id: e.target.value })}
              />
            </div>
            <div className="space-y-2">
              <Label>{t("settings:billingDocs.templates.logoUrl")}</Label>
              <Input
                value={editing.company_logo_url ?? ""}
                onChange={(e) => setEditing({ ...editing, company_logo_url: e.target.value })}
              />
            </div>
            <div className="space-y-2 col-span-2">
              <Label>{t("settings:billingDocs.templates.addressJson")}</Label>
              <Textarea
                rows={3}
                value={JSON.stringify(editing.company_address ?? {}, null, 2)}
                onChange={(e) => {
                  try {
                    setEditing({ ...editing, company_address: JSON.parse(e.target.value) });
                  } catch {
                    /* ignore */
                  }
                }}
              />
            </div>
            <div className="space-y-2">
              <Label>{t("settings:billingDocs.templates.primaryColor")}</Label>
              <ColorPicker
                value={editing.primary_color ?? "#0066FF"}
                onChange={(color) => setEditing({ ...editing, primary_color: color })}
                allowOpacity={false}
                clearable={false}
                ariaLabel={t("settings:billingDocs.templates.primaryColor")}
              />
            </div>
            <div className="space-y-2">
              <Label>{t("settings:billingDocs.templates.accentColor")}</Label>
              <ColorPicker
                value={editing.accent_color ?? "#0A0A0A"}
                onChange={(color) => setEditing({ ...editing, accent_color: color })}
                allowOpacity={false}
                clearable={false}
                ariaLabel={t("settings:billingDocs.templates.accentColor")}
              />
            </div>
            <div className="space-y-2">
              <Label>{t("settings:billingDocs.templates.numberPrefix")}</Label>
              <Input
                value={editing.number_prefix ?? "INV-"}
                onChange={(e) => setEditing({ ...editing, number_prefix: e.target.value })}
              />
            </div>
            <div className="space-y-2">
              <Label>{t("settings:billingDocs.templates.numberPadding")}</Label>
              <Input
                type="number"
                value={editing.number_padding ?? 5}
                onChange={(e) => setEditing({ ...editing, number_padding: Number(e.target.value) })}
              />
            </div>
            <div className="space-y-2 col-span-2">
              <Label>{t("settings:billingDocs.templates.footerNote")}</Label>
              <Input
                value={editing.footer_note ?? ""}
                onChange={(e) => setEditing({ ...editing, footer_note: e.target.value })}
              />
            </div>
            <div className="space-y-2 col-span-2">
              <Label>{t("settings:billingDocs.templates.terms")}</Label>
              <Textarea
                rows={3}
                value={editing.terms ?? ""}
                onChange={(e) => setEditing({ ...editing, terms: e.target.value })}
              />
            </div>
            <div className="flex items-center gap-2 col-span-2 text-base">
              <Checkbox
                id="is-default-template"
                checked={!!editing.is_default}
                onCheckedChange={(v) => setEditing({ ...editing, is_default: v === true })}
              />
              <Label htmlFor="is-default-template" className="font-normal">
                {t("settings:billingDocs.templates.setDefault")}
              </Label>
            </div>
          </div>
        </div>

        <DialogFooter>
          <Button variant="ghost" onClick={() => onOpenChange(false)}>
            {t("common:actions.close")}
          </Button>
          <Button onClick={() => save.mutate()} disabled={save.isPending}>
            {save.isPending && <Loader2 className="h-4 w-4 animate-spin" />}
            {t("settings:billingDocs.templates.saveTemplate")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

// -------------------- Document Detail Sheet --------------------

function DocumentDetail({
  id,
  onClose,
  onChanged,
}: {
  id: string;
  onClose: () => void;
  onChanged: () => void;
}) {
  const { t } = useTranslation(["settings", "common"]);
  const zonedDate = useZonedDateFormatter();
  const getFn = useServerFn(getBillingDocument);
  const issueFn = useServerFn(issueBillingDocument);
  const voidFn = useServerFn(voidBillingDocument);
  const emailFn = useServerFn(markDocumentSent);
  const delFn = useServerFn(deleteBillingDocument);

  const q = useQuery({ queryKey: ["billing-doc", id], queryFn: () => getFn({ data: { id } }) });
  const [emailTo, setEmailTo] = useState("");
  const [openEmail, setOpenEmail] = useState(false);

  const doc = q.data?.document as DocumentLike | undefined;
  const template = q.data?.template as TemplateLike | null | undefined;
  const history = q.data?.history ?? [];

  const issue = useMutation({
    mutationFn: () => issueFn({ data: { id } }),
    onSuccess: () => {
      toast.success(t("settings:billingDocs.detail.issuedToast"));
      q.refetch();
      onChanged();
    },
  });
  const voidM = useMutation({
    mutationFn: () => voidFn({ data: { id, reason: "voided from UI" } }),
    onSuccess: () => {
      toast.success(t("settings:billingDocs.detail.voidedToast"));
      q.refetch();
      onChanged();
    },
  });
  const email = useMutation({
    mutationFn: () => emailFn({ data: { id, to_email: emailTo } }),
    onSuccess: () => {
      toast.success(t("settings:billingDocs.detail.emailLoggedToast"));
      setOpenEmail(false);
      q.refetch();
      onChanged();
    },
    onError: (e: unknown) =>
      toast.error(e instanceof Error ? e.message : t("settings:billingDocs.errors.failed")),
  });
  const del = useMutation({
    mutationFn: () => delFn({ data: { id } }),
    onSuccess: () => {
      toast.success(t("settings:billingDocs.detail.deletedToast"));
      onClose();
      onChanged();
    },
    onError: (e: unknown) =>
      toast.error(e instanceof Error ? e.message : t("settings:billingDocs.errors.failed")),
  });

  return (
    <Sheet open onOpenChange={(v) => !v && onClose()}>
      <SheetContent className="w-full sm:max-w-2xl overflow-y-auto">
        <SheetHeader>
          <SheetTitle>{doc ? `${doc.number}` : t("common:actions.loading")}</SheetTitle>
        </SheetHeader>
        {doc && (
          <div className="space-y-4 mt-4">
            <div className="flex flex-wrap gap-2">
              <Button
                size="sm"
                variant="outline"
                onClick={() => downloadDocumentPdf(doc, template ?? null)}
              >
                <Download className="h-4 w-4" /> {t("settings:billingDocs.detail.downloadPdf")}
              </Button>
              <Button
                size="sm"
                variant="outline"
                onClick={() => printDocumentPdf(doc, template ?? null)}
              >
                <Printer className="h-4 w-4" /> {t("settings:billingDocs.detail.print")}
              </Button>
              <Button
                size="sm"
                variant="outline"
                onClick={() => {
                  setEmailTo(doc.customer_email ?? "");
                  setOpenEmail(true);
                }}
              >
                <Mail className="h-4 w-4" /> {t("settings:billingDocs.detail.emailButton")}
              </Button>
              {doc.status === "draft" && (
                <Button size="sm" onClick={() => issue.mutate()} disabled={issue.isPending}>
                  <CheckCircle2 className="h-4 w-4" /> {t("settings:billingDocs.detail.issue")}
                </Button>
              )}
              {["issued", "sent"].includes(doc.status) && (
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => voidM.mutate()}
                  disabled={voidM.isPending}
                >
                  <XCircle className="h-4 w-4" /> {t("settings:billingDocs.detail.void")}
                </Button>
              )}
              {doc.status === "draft" && (
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => del.mutate()}
                  disabled={del.isPending}
                >
                  <Trash2 className="h-4 w-4" /> {t("common:actions.delete")}
                </Button>
              )}
            </div>

            <Card className="p-4 space-y-3">
              <div className="flex items-center justify-between">
                <div>
                  <div className="text-muted-foreground uppercase text-[11px]">
                    {docSingularLabel(t, doc.type)}
                  </div>
                  <div className="font-mono font-semibold">{doc.number}</div>
                </div>
                {statusBadge(doc.status, docStatusLabel(t, doc.status))}
              </div>
              <div className="grid grid-cols-2 gap-3 text-base">
                <div>
                  <div className="text-muted-foreground text-xs">
                    {t("settings:billingDocs.table.customer")}
                  </div>
                  <div>{doc.customer_name ?? "—"}</div>
                  <div className="text-muted-foreground">{doc.customer_email}</div>
                </div>
                <div>
                  <div className="text-muted-foreground text-xs">
                    {t("settings:billingDocs.summary.total")}
                  </div>
                  <div className="text-xl font-semibold">
                    {money(doc.total_cents, doc.currency, doc.locale)}
                  </div>
                </div>
              </div>
            </Card>

            <Card className="p-0 overflow-hidden">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>{t("settings:billingDocs.detail.table.description")}</TableHead>
                    <TableHead className="text-right">
                      {t("settings:billingDocs.detail.table.qty")}
                    </TableHead>
                    <TableHead className="text-right">
                      {t("settings:billingDocs.detail.table.unit")}
                    </TableHead>
                    <TableHead className="text-right">
                      {t("settings:billingDocs.detail.table.amount")}
                    </TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {doc.line_items.map((it, i) => (
                    <TableRow key={i}>
                      <TableCell>{it.description}</TableCell>
                      <TableCell className="text-right">{it.quantity}</TableCell>
                      <TableCell className="text-right">
                        {money(it.unit_amount_cents, doc.currency, doc.locale)}
                      </TableCell>
                      <TableCell className="text-right">
                        {money(
                          Math.round(it.quantity * it.unit_amount_cents),
                          doc.currency,
                          doc.locale,
                        )}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </Card>

            <Card className="p-4 space-y-1 text-base">
              <div className="flex justify-between">
                <span className="text-muted-foreground">
                  {t("settings:billingDocs.summary.subtotal")}
                </span>
                <span>{money(doc.subtotal_cents, doc.currency, doc.locale)}</span>
              </div>
              {doc.discount_cents !== 0 && (
                <div className="flex justify-between">
                  <span className="text-muted-foreground">
                    {t("settings:billingDocs.summary.discount")}
                  </span>
                  <span>{money(doc.discount_cents, doc.currency, doc.locale)}</span>
                </div>
              )}
              {(doc.tax_breakdown ?? []).map((taxItem, i) => (
                <div key={i} className="flex justify-between">
                  <span className="text-muted-foreground">
                    {taxItem.name} ({taxItem.rate_percent}%)
                  </span>
                  <span>{money(taxItem.tax_cents, doc.currency, doc.locale)}</span>
                </div>
              ))}
              <div className="flex justify-between font-semibold text-base pt-1 border-t">
                <span>{t("settings:billingDocs.summary.total")}</span>
                <span>{money(doc.total_cents, doc.currency, doc.locale)}</span>
              </div>
            </Card>

            <div>
              <h4 className="text-md font-semibold mb-2">
                {t("settings:billingDocs.detail.activityTitle")}
              </h4>
              <ScrollArea className="h-40 border rounded-control p-2">
                {(history as any[]).length === 0 && (
                  <div className="text-xs text-muted-foreground">
                    {t("settings:billingDocs.detail.emptyActivity")}
                  </div>
                )}
                {(history as any[]).map((h) => (
                  <div key={h.id} className="text-xs py-1 border-b last:border-b-0">
                    <span className="font-medium capitalize">{h.action}</span>
                    <span className="text-muted-foreground">
                      {" "}
                      · {zonedDate(h.created_at, { dateStyle: "medium", timeStyle: "short" })}
                    </span>
                  </div>
                ))}
              </ScrollArea>
            </div>
          </div>
        )}

        <Dialog open={openEmail} onOpenChange={setOpenEmail}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>{t("settings:billingDocs.detail.emailDialogTitle")}</DialogTitle>
            </DialogHeader>
            <div className="space-y-2">
              <Label>{t("settings:billingDocs.detail.recipientEmail")}</Label>
              <Input type="email" value={emailTo} onChange={(e) => setEmailTo(e.target.value)} />
              <p className="text-xs text-muted-foreground">
                {t("settings:billingDocs.detail.emailDialogHint")}
              </p>
            </div>
            <DialogFooter>
              <Button variant="ghost" onClick={() => setOpenEmail(false)}>
                {t("common:actions.cancel")}
              </Button>
              <Button onClick={() => email.mutate()} disabled={!emailTo || email.isPending}>
                {t("settings:billingDocs.detail.send")}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </SheetContent>
    </Sheet>
  );
}
