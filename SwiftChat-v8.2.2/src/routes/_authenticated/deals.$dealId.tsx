import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { AppTopbar } from "@/components/app/app-topbar";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { DatePicker, fromDateString, toDateString } from "@/shared/components";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Checkbox } from "@/components/ui/checkbox";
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
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
  DropdownMenuSeparator,
} from "@/components/ui/dropdown-menu";
import {
  ArrowLeft,
  Trash2,
  Pencil,
  MoreHorizontal,
  Copy,
  DollarSign,
  Calendar,
  Flame,
  Building2,
  User as UserIcon,
  MessageSquare,
  Target,
  Plus,
  Loader2,
  Check,
  X,
  Megaphone,
  Sparkles,
} from "lucide-react";
import { toast } from "sonner";
import { useCurrencyFormatter, useTenantCurrency } from "@/hooks/use-currency";
import {
  useDeal,
  useUpdateDeal,
  useDeleteDeal,
  useDuplicateDeal,
  useStages,
  usePipelines,
  useContactsLite,
  useCompaniesLite,
  useCampaignsLite,
  useConversationsLite,
  useDealTasks,
  useCreateDealTask,
  useToggleDealTask,
  useDeleteDealTask,
  DEAL_STATUSES,
  DEAL_PRIORITIES,
  type DealPriority,
  type DealRow,
  type DealStatus,
} from "@/hooks/use-deals";
import { useCurrentWorkspace, useWorkspaceMembers } from "@/hooks/use-workspace";
import { useTenantTimezone } from "@/hooks/use-timezone";
import { formatInTimezone } from "@/lib/datetime/timezone";
import { DealFormDialog } from "@/components/app/deals/deal-form-dialog";
import { AISalesAssistantPanel } from "@/components/app/deals/ai-sales-assistant-panel";
import { DealDocumentsPanel } from "@/components/app/deals/deal-documents-panel";
import { useSalesRealtime } from "@/hooks/use-sales-realtime";
import { ActivityTimeline } from "@/components/app/timeline/activity-timeline";
import { CustomFieldsSection } from "@/components/app/custom-fields/custom-fields-section";
import { PermissionGate } from "@/components/app/permission-gate";
import { useCanAct } from "@/hooks/use-permissions";
import { cn } from "@/lib/utils";

const DEAL_STATUS_KEYS = {
  open: "dealDetail.statuses.open",
  won: "dealDetail.statuses.won",
  lost: "dealDetail.statuses.lost",
  abandoned: "dealDetail.statuses.abandoned",
} as const satisfies Record<DealStatus, string>;

const DEAL_PRIORITY_KEYS = {
  low: "dealDetail.priorities.low",
  normal: "dealDetail.priorities.normal",
  high: "dealDetail.priorities.high",
  urgent: "dealDetail.priorities.urgent",
} as const satisfies Record<DealPriority, string>;

const CONVERSATION_STATUS_KEYS = {
  open: "dealDetail.related.conversationStatuses.open",
  pending: "dealDetail.related.conversationStatuses.pending",
  resolved: "dealDetail.related.conversationStatuses.resolved",
  snoozed: "dealDetail.related.conversationStatuses.snoozed",
  closed: "dealDetail.related.conversationStatuses.closed",
  spam: "dealDetail.related.conversationStatuses.spam",
} as const;

function lookupKey<T extends Record<string, string>>(map: T, value: string): T[keyof T] | null {
  return Object.prototype.hasOwnProperty.call(map, value) ? map[value as keyof T] : null;
}

export const Route = createFileRoute("/_authenticated/deals/$dealId")({
  staticData: { breadcrumb: "Deal" },
  head: () => ({ meta: [{ title: "Deal" }] }),
  component: DealDetailPage,
});

function DealDetailPage() {
  const { t, i18n } = useTranslation(["crm", "common"]);
  const locale = i18n.language || "en";
  const money = useCurrencyFormatter({ locale, maximumFractionDigits: 0 });
  const { dealId } = Route.useParams();
  const navigate = useNavigate();
  const { active } = useCurrentWorkspace();
  const tenantCurrency = useTenantCurrency();
  const tz = useTenantTimezone();
  useSalesRealtime();
  const { data: deal, isLoading } = useDeal(dealId);
  const { data: pipelines } = usePipelines();
  const { data: stages } = useStages(deal?.pipeline_id);
  const { data: members } = useWorkspaceMembers(active?.id);
  const { data: contacts } = useContactsLite();
  const { data: companies } = useCompaniesLite();
  const { data: campaigns } = useCampaignsLite();
  const { data: conversations } = useConversationsLite(deal?.contact_id);

  const update = useUpdateDeal();
  const del = useDeleteDeal();
  const canDelete = useCanAct("deals.delete");
  const duplicate = useDuplicateDeal();

  const [edit, setEdit] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);

  const owner = useMemo(
    () => members?.find((m) => m.user_id === deal?.owner_id) ?? null,
    [members, deal?.owner_id],
  );
  const contact = useMemo(
    () => contacts?.find((c) => c.id === deal?.contact_id) ?? null,
    [contacts, deal?.contact_id],
  );
  const company = useMemo(
    () => companies?.find((c) => c.id === deal?.company_id) ?? null,
    [companies, deal?.company_id],
  );

  if (isLoading) {
    return (
      <>
        <AppTopbar title={t("common:actions.loading")} />
        <main className="p-6 text-base text-muted-foreground">{t("dealDetail.loadingDeal")}</main>
      </>
    );
  }
  if (!deal) {
    return (
      <>
        <AppTopbar title={t("dealDetail.notFoundTitle")} />
        <main className="p-6 text-center">
          <Target className="w-10 h-10 mx-auto text-muted-foreground/50 mb-2" />
          <p className="text-base text-muted-foreground mb-3">
            {t("dealDetail.notFoundDescription")}
          </p>
          <Link to="/deals">
            <Button variant="outline" size="sm">
              <ArrowLeft className="w-4 h-4 mr-1.5" /> {t("dealDetail.backToDeals")}
            </Button>
          </Link>
        </main>
      </>
    );
  }

  const stage = stages?.find((s) => s.id === deal.stage_id);
  const overdue =
    deal.expected_close_date &&
    new Date(deal.expected_close_date) < new Date() &&
    deal.status === "open";

  const handleDuplicate = async () => {
    try {
      const copy = await duplicate.mutateAsync(deal.id);
      toast.success(t("dealDetail.toasts.duplicated"));
      navigate({ to: "/deals/$dealId", params: { dealId: copy.id } });
    } catch (e) {
      toast.error(e instanceof Error ? e.message : t("dealDetail.errors.duplicateFailed"));
    }
  };

  const handleDelete = async () => {
    if (!canDelete) return;
    try {
      await del.mutateAsync({ id: deal.id });
      toast.success(t("dealDetail.toasts.deleted"));
      navigate({ to: "/deals" });
    } catch (e) {
      toast.error(e instanceof Error ? e.message : t("dealDetail.errors.deleteFailed"));
    }
  };

  const patchField = async (patch: Partial<DealRow>) => {
    try {
      await update.mutateAsync({ id: deal.id, patch });
    } catch (e) {
      toast.error(e instanceof Error ? e.message : t("dealDetail.errors.updateFailed"));
    }
  };

  const formattedProbability = new Intl.NumberFormat(locale, {
    style: "percent",
    maximumFractionDigits: 0,
  }).format((deal.probability ?? 0) / 100);

  return (
    <>
      <AppTopbar
        title={deal.title}
        subtitle={company?.name ?? contact?.full_name ?? t("dealDetail.subtitleFallback")}
        actions={
          <>
            <Button variant="outline" size="sm" onClick={() => setEdit(true)}>
              <Pencil className="w-4 h-4 mr-1.5" /> {t("common:actions.edit")}
            </Button>
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="light" size="iconSM" className="rounded-full">
                  <MoreHorizontal className="w-4 h-4" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                <DropdownMenuItem onClick={handleDuplicate}>
                  <Copy className="w-4 h-4" /> {t("dealDetail.actions.duplicate")}
                </DropdownMenuItem>
                <PermissionGate permission="deals.delete">
                  <DropdownMenuSeparator />
                  <DropdownMenuItem
                    onClick={() => setConfirmDelete(true)}
                    className="text-destructive"
                  >
                    <Trash2 className="w-4 h-4" /> {t("common:actions.delete")}
                  </DropdownMenuItem>
                </PermissionGate>
              </DropdownMenuContent>
            </DropdownMenu>
          </>
        }
      />

      <main className="p-6 space-y-6 max-w-7xl w-full mx-auto">
        {/* Header card */}
        <div className="flex flex-wrap items-start gap-4 layer-2 p-4">
          <div
            className="w-14 h-14 rounded-control flex items-center justify-center flex-shrink-0"
            style={{ backgroundColor: `${stage?.color ?? "#6366f1"}20` }}
          >
            <Target className="w-6 h-6" style={{ color: stage?.color ?? "#6366f1" }} />
          </div>
          <div className="flex-1 min-w-[220px]">
            <div className="flex items-center gap-2 flex-wrap">
              <h1 className="text-xl font-display font-semibold">{deal.title}</h1>
              <Badge
                variant={
                  deal.status === "won"
                    ? "default"
                    : deal.status === "lost"
                      ? "destructive"
                      : "secondary"
                }
              >
                {t(DEAL_STATUS_KEYS[deal.status])}
              </Badge>
              {deal.priority !== "normal" && (
                <Badge
                  variant={deal.priority === "urgent" ? "destructive" : "secondary"}
                  className="gap-1"
                >
                  {deal.priority === "urgent" && <Flame className="w-3 h-3" />}
                  {t(DEAL_PRIORITY_KEYS[deal.priority])}
                </Badge>
              )}
            </div>
            {deal.description && (
              <p className="text-base text-muted-foreground mt-1 line-clamp-2">{deal.description}</p>
            )}
            <div className="flex flex-wrap gap-3 mt-2 text-xs text-muted-foreground">
              <span className="inline-flex items-center gap-1">
                <DollarSign className="w-3.5 h-3.5" />
                <span className="font-medium text-foreground">
                  {money(Number(deal.amount || 0), deal.currency || tenantCurrency)}
                </span>
              </span>
              <span className="inline-flex items-center gap-1">
                {t("dealDetail.winProbability", { probability: formattedProbability })}
              </span>
              {deal.expected_close_date && (
                <span
                  className={cn("inline-flex items-center gap-1", overdue && "text-destructive")}
                >
                  <Calendar className="w-3.5 h-3.5" />
                  {formatInTimezone(deal.expected_close_date, tz, {}, locale)}
                  {overdue && t("dealDetail.overdueSuffix")}
                </span>
              )}
              {deal.actual_close_date && (
                <span>
                  {t("dealDetail.closedAt", {
                    date: formatInTimezone(deal.actual_close_date, tz, {}, locale),
                  })}
                </span>
              )}
            </div>
            {deal.tags?.length > 0 && (
              <div className="flex flex-wrap gap-1.5 mt-2">
                {deal.tags.map((tag) => (
                  <Badge key={tag} variant="outline" className="text-xs">
                    {tag}
                  </Badge>
                ))}
              </div>
            )}
          </div>

          {/* Quick actions column */}
          <div className="flex flex-col gap-2 items-end">
            {deal.status === "open" && (
              <div className="flex gap-1.5">
                <Button
                  size="sm"
                  variant="outline"
                  className="border-emerald-500/40 text-emerald-600 hover:bg-emerald-500/10"
                  onClick={() => patchField({ status: "won" })}
                >
                  <Check className="w-4 h-4 mr-1.5" /> {t("dealDetail.actions.markWon")}
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  className="border-destructive/40 text-destructive hover:bg-destructive/10"
                  onClick={() => patchField({ status: "lost" })}
                >
                  <X className="w-4 h-4 mr-1.5" /> {t("dealDetail.actions.markLost")}
                </Button>
              </div>
            )}
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          {/* Left: tabs */}
          <div className="lg:col-span-2 space-y-4">
            <Tabs defaultValue="ai">
              <TabsList>
                <TabsTrigger value="ai">
                  <Sparkles className="w-3.5 h-3.5 " /> {t("dealDetail.tabs.aiAssistant")}
                </TabsTrigger>
                <TabsTrigger value="timeline">{t("dealDetail.tabs.timeline")}</TabsTrigger>
                <TabsTrigger value="tasks">{t("dealDetail.tabs.tasks")}</TabsTrigger>
                <TabsTrigger value="documents">{t("dealDetail.tabs.documents")}</TabsTrigger>
                <TabsTrigger value="related">{t("dealDetail.tabs.related")}</TabsTrigger>
                <TabsTrigger value="custom">{t("dealDetail.tabs.customFields")}</TabsTrigger>
              </TabsList>

              <TabsContent value="ai" className="mt-4">
                <AISalesAssistantPanel dealId={deal.id} />
              </TabsContent>

              <TabsContent value="ai" className="mt-4">
                <AISalesAssistantPanel dealId={deal.id} />
              </TabsContent>

              <TabsContent value="timeline" className="mt-4">
                <ActivityTimeline entityType="deal" entityId={deal.id} />
              </TabsContent>

              <TabsContent value="tasks" className="mt-4">
                <DealTasksTab dealId={deal.id} members={members ?? []} />
              </TabsContent>

              <TabsContent value="documents" className="mt-4">
                <DealDocumentsPanel dealId={deal.id} />
              </TabsContent>

              <TabsContent value="related" className="mt-4 space-y-3">
                {/* Related conversation(s) */}
                <Card className="p-4">
                  <div className="flex items-center justify-between mb-2">
                    <h3 className="text-md font-semibold flex items-center gap-1.5">
                      <MessageSquare className="w-4 h-4" /> {t("dealDetail.related.conversations")}
                    </h3>
                    <span className="text-xs text-muted-foreground">
                      {conversations?.length ?? 0}
                    </span>
                  </div>
                  {contact ? (
                    conversations && conversations.length > 0 ? (
                      <ul className="space-y-1.5">
                        {conversations.slice(0, 8).map((c) => {
                          const convStatusKey = lookupKey(CONVERSATION_STATUS_KEYS, c.status);
                          return (
                            <li key={c.id}>
                              <Link
                                to="/inbox"
                                search={{ conversationId: c.id }}
                                className="flex items-start gap-2 p-2 rounded-control hover:bg-muted/50 transition-colors"
                              >
                                <MessageSquare className="w-3.5 h-3.5 mt-0.5 text-muted-foreground flex-shrink-0" />
                                <div className="min-w-0 flex-1">
                                  <div className="text-base font-medium truncate">
                                    {c.subject ||
                                      c.last_message_preview ||
                                      t("dealDetail.related.conversationFallback")}
                                  </div>
                                  {c.last_message_at && (
                                    <div className="text-xs text-muted-foreground">
                                      {formatInTimezone(
                                        c.last_message_at,
                                        tz,
                                        {
                                          dateStyle: "short",
                                          timeStyle: "short",
                                        },
                                        locale,
                                      )}
                                    </div>
                                  )}
                                </div>
                                <Badge variant="outline" className="text-xs">
                                  {convStatusKey ? t(convStatusKey) : c.status}
                                </Badge>
                              </Link>
                            </li>
                          );
                        })}
                      </ul>
                    ) : (
                      <p className="text-base text-muted-foreground">
                        {t("dealDetail.related.noConversationsForContact")}
                      </p>
                    )
                  ) : (
                    <p className="text-base text-muted-foreground">
                      {t("dealDetail.related.linkContactHint")}
                    </p>
                  )}
                </Card>

                {/* Campaign link */}
                <Card className="p-4">
                  <h3 className="text-md font-semibold flex items-center gap-1.5 mb-2">
                    <Megaphone className="w-4 h-4" /> {t("dealDetail.related.campaign")}
                  </h3>
                  <Select
                    value={(deal.custom_fields?.campaign_id as string) ?? "__none__"}
                    onValueChange={(v) =>
                      patchField({
                        custom_fields: {
                          ...(deal.custom_fields ?? {}),
                          campaign_id: v === "__none__" ? null : v,
                        },
                      })
                    }
                  >
                    <SelectTrigger>
                      <SelectValue placeholder={t("dealDetail.related.noCampaign")} />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="__none__">{t("dealDetail.related.noCampaign")}</SelectItem>
                      {(campaigns ?? []).map((c) => (
                        <SelectItem key={c.id} value={c.id}>
                          {c.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </Card>
              </TabsContent>

              <TabsContent value="custom" className="mt-4">
                <Card className="p-4">
                  <CustomFieldsSection
                    entity="deal"
                    values={deal.custom_fields ?? {}}
                    onChange={(next) => patchField({ custom_fields: next })}
                  />
                </Card>
              </TabsContent>
            </Tabs>
          </div>

          {/* Right: quick edit sidebar */}
          <div className="space-y-4">
            <Card className="p-4 space-y-3">
              <h3 className="text-md font-semibold">{t("dealDetail.sidebar.details")}</h3>

              <QuickField label={t("dealDetail.fields.pipeline")}>
                <Select
                  value={deal.pipeline_id ?? undefined}
                  onValueChange={(v) => patchField({ pipeline_id: v, stage_id: null })}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {(pipelines ?? []).map((p) => (
                      <SelectItem key={p.id} value={p.id}>
                        {p.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </QuickField>

              <QuickField label={t("dealDetail.fields.stage")}>
                <Select
                  value={deal.stage_id ?? undefined}
                  onValueChange={(v) => {
                    const st = stages?.find((s) => s.id === v);
                    patchField({
                      stage_id: v,
                      probability: st?.probability ?? deal.probability,
                      status: st?.is_won ? "won" : st?.is_lost ? "lost" : "open",
                    });
                  }}
                >
                  <SelectTrigger>
                    <SelectValue placeholder="—" />
                  </SelectTrigger>
                  <SelectContent>
                    {(stages ?? []).map((s) => (
                      <SelectItem key={s.id} value={s.id}>
                        {s.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </QuickField>

              <QuickField label={t("dealDetail.fields.owner")}>
                <Select
                  value={deal.owner_id ?? "__none__"}
                  onValueChange={(v) => patchField({ owner_id: v === "__none__" ? null : v })}
                >
                  <SelectTrigger>
                    <SelectValue placeholder={t("dealDetail.owner.unassigned")}>
                      {owner ? (
                        <span className="flex items-center gap-1.5">
                          <Avatar className="w-4 h-4">
                            <AvatarFallback className="text-xs">
                              {(owner.display_name ?? owner.email ?? "?").slice(0, 1).toUpperCase()}
                            </AvatarFallback>
                          </Avatar>
                          {owner.display_name ?? owner.email}
                        </span>
                      ) : (
                        t("dealDetail.owner.unassigned")
                      )}
                    </SelectValue>
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="__none__">{t("dealDetail.owner.unassigned")}</SelectItem>
                    {(members ?? []).map((m) => (
                      <SelectItem key={m.user_id} value={m.user_id}>
                        {m.display_name ?? m.email ?? m.user_id.slice(0, 6)}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </QuickField>

              <QuickField label={t("dealDetail.fields.priority")}>
                <Select
                  value={deal.priority}
                  onValueChange={(v) => patchField({ priority: v as DealRow["priority"] })}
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
              </QuickField>

              <QuickField label={t("dealDetail.fields.status")}>
                <Select
                  value={deal.status}
                  onValueChange={(v) => patchField({ status: v as DealRow["status"] })}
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
              </QuickField>

              <QuickField label={t("dealDetail.fields.expectedClose")}>
                <DatePicker
                  value={fromDateString(deal.expected_close_date ?? "")}
                  onChange={(d) => patchField({ expected_close_date: toDateString(d) || null })}
                />
              </QuickField>

              <QuickField label={t("dealDetail.fields.amount")}>
                <div className="flex gap-1.5">
                  <Input
                    type="number"
                    min={0}
                    step={0.01}
                    className="flex-1"
                    defaultValue={deal.amount}
                    onBlur={(e) => {
                      const v = Number(e.target.value);
                      if (v !== deal.amount) patchField({ amount: v || 0 });
                    }}
                  />
                  <Select value={deal.currency} onValueChange={(v) => patchField({ currency: v })}>
                    <SelectTrigger className="w-[80px]">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {["USD", "EUR", "GBP", "NOK", "INR", "AUD", "CAD"].map((c) => (
                        <SelectItem key={c} value={c}>
                          {c}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </QuickField>
            </Card>

            {/* Related contact/company */}
            <Card className="p-4 space-y-3">
              <h3 className="text-md font-semibold">{t("dealDetail.sidebar.related")}</h3>

              <div>
                <div className="text-xs text-muted-foreground mb-1 flex items-center gap-1">
                  <UserIcon className="w-3 h-3" /> {t("dealDetail.fields.contact")}
                </div>
                <Select
                  value={deal.contact_id ?? "__none__"}
                  onValueChange={(v) => patchField({ contact_id: v === "__none__" ? null : v })}
                >
                  <SelectTrigger>
                    <SelectValue placeholder={t("dealDetail.related.none")} />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="__none__">{t("dealDetail.related.none")}</SelectItem>
                    {(contacts ?? []).slice(0, 200).map((c) => (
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
                {contact && (
                  <Link
                    to="/contacts/$contactId"
                    params={{ contactId: contact.id }}
                    className="text-xs text-primary hover:underline mt-1 inline-block"
                  >
                    {t("dealDetail.related.viewContact")}
                  </Link>
                )}
              </div>

              <div>
                <div className="text-xs text-muted-foreground mb-1 flex items-center gap-1">
                  <Building2 className="w-3 h-3" /> {t("dealDetail.fields.company")}
                </div>
                <Select
                  value={deal.company_id ?? "__none__"}
                  onValueChange={(v) => patchField({ company_id: v === "__none__" ? null : v })}
                >
                  <SelectTrigger>
                    <SelectValue placeholder={t("dealDetail.related.none")} />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="__none__">{t("dealDetail.related.none")}</SelectItem>
                    {(companies ?? []).slice(0, 200).map((c) => (
                      <SelectItem key={c.id} value={c.id}>
                        {c.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div>
                <div className="text-xs text-muted-foreground mb-1">
                  {t("dealDetail.fields.source")}
                </div>
                <Input
                  defaultValue={deal.source ?? ""}
                  onBlur={(e) => {
                    if (e.target.value !== (deal.source ?? ""))
                      patchField({ source: e.target.value || null });
                  }}
                  placeholder={t("dealDetail.fields.sourcePlaceholder")}
                />
              </div>
            </Card>
          </div>
        </div>
      </main>

      <DealFormDialog open={edit} onOpenChange={setEdit} initial={deal} />

      <AlertDialog open={confirmDelete} onOpenChange={setConfirmDelete}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t("dealDetail.deleteDialog.title")}</AlertDialogTitle>
            <AlertDialogDescription>
              {t("dealDetail.deleteDialog.description")}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{t("common:actions.cancel")}</AlertDialogCancel>
            <AlertDialogAction
              onClick={handleDelete}
              className="bg-destructive hover:bg-destructive/90"
            >
              {t("common:actions.delete")}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}

function QuickField({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <div className="text-xs text-muted-foreground mb-1">{label}</div>
      {children}
    </div>
  );
}

/* ---------------------------- Tasks tab ---------------------------- */

function DealTasksTab({
  dealId,
  members,
}: {
  dealId: string;
  members: { user_id: string; display_name: string | null; email: string | null }[];
}) {
  const { t } = useTranslation("crm");
  const { data: tasks = [], isLoading } = useDealTasks(dealId);
  const create = useCreateDealTask();
  const toggle = useToggleDealTask();
  const del = useDeleteDealTask();
  const [title, setTitle] = useState("");
  const [due, setDue] = useState("");

  const add = async () => {
    if (!title.trim()) return;
    try {
      await create.mutateAsync({ dealId, title: title.trim(), due_at: due || null });
      setTitle("");
      setDue("");
      toast.success(t("dealDetail.tasks.toasts.added"));
    } catch (e) {
      toast.error(e instanceof Error ? e.message : t("dealDetail.tasks.errors.addFailed"));
    }
  };

  const open = tasks.filter((task) => task.status !== "completed");
  const done = tasks.filter((task) => task.status === "completed");

  return (
    <Card className="p-4 space-y-3">
      <div className="flex gap-2">
        <Input
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") add();
          }}
          placeholder={t("dealDetail.tasks.placeholder")}
          className="flex-1"
        />
        <DatePicker
          value={fromDateString(due)}
          onChange={(d) => setDue(toDateString(d))}
          className="w-[180px]"
        />
        <Button onClick={add} disabled={!title.trim() || create.isPending} size="sm">
          {create.isPending ? (
            <Loader2 className="w-4 h-4 animate-spin" />
          ) : (
            <Plus className="w-4 h-4" />
          )}
        </Button>
      </div>

      {isLoading ? (
        <div className="text-base text-muted-foreground py-4">{t("dealDetail.tasks.loading")}</div>
      ) : tasks.length === 0 ? (
        <div className="text-base text-muted-foreground text-center py-6">
          {t("dealDetail.tasks.empty")}
        </div>
      ) : (
        <div className="space-y-1">
          {open.map((task) => (
            <TaskRow
              key={task.id}
              task={task}
              dealId={dealId}
              members={members}
              onToggle={(isDone) => toggle.mutate({ id: task.id, done: isDone, dealId })}
              onDelete={() => del.mutate({ id: task.id, dealId })}
            />
          ))}
          {done.length > 0 && (
            <>
              <div className="text-xs  text-muted-foreground pt-3 pb-1">
                {t("dealDetail.tasks.completed")}
              </div>
              {done.map((task) => (
                <TaskRow
                  key={task.id}
                  task={task}
                  dealId={dealId}
                  members={members}
                  onToggle={(isDone) => toggle.mutate({ id: task.id, done: isDone, dealId })}
                  onDelete={() => del.mutate({ id: task.id, dealId })}
                />
              ))}
            </>
          )}
        </div>
      )}
    </Card>
  );
}

function TaskRow({
  task,
  members,
  onToggle,
  onDelete,
}: {
  task: {
    id: string;
    title: string;
    status: string;
    due_at: string | null;
    assigned_to: string | null;
  };
  dealId: string;
  members: { user_id: string; display_name: string | null; email: string | null }[];
  onToggle: (done: boolean) => void;
  onDelete: () => void;
}) {
  const { i18n } = useTranslation("crm");
  const locale = i18n.language || "en";
  const done = task.status === "completed";
  const assignee = members.find((m) => m.user_id === task.assigned_to);
  const overdue = !done && task.due_at && new Date(task.due_at) < new Date();
  const tz = useTenantTimezone();
  return (
    <div className="group flex items-center gap-2 py-1.5 px-2 rounded-control hover:bg-muted/40">
      <Checkbox checked={done} onCheckedChange={(v) => onToggle(!!v)} />
      <div className="flex-1 min-w-0">
        <div className={cn("text-base truncate", done && "line-through text-muted-foreground")}>
          {task.title}
        </div>
        <div className="flex items-center gap-2 text-xs text-muted-foreground">
          {task.due_at && (
            <span className={cn(overdue && "text-destructive")}>
              <Calendar className="w-3 h-3 inline mr-0.5" />
              {formatInTimezone(task.due_at, tz, {}, locale)}
            </span>
          )}
          {assignee && <span>· {assignee.display_name ?? assignee.email}</span>}
        </div>
      </div>
      <Button
        size="icon"
        variant="outline"
        className="opacity-0 group-hover:opacity-100"
        onClick={onDelete}
      >
        <Trash2 className="w-3.5 h-3.5" />
      </Button>
    </div>
  );
}
