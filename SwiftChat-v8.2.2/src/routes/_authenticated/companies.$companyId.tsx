import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { AppTopbar } from "@/components/app/app-topbar";
import { ActionBar } from "@/components/app/action-bar";
import { Button } from "@/components/ui/button";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import { DropdownMenuItem } from "@/components/ui/dropdown-menu";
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
  ArrowLeft,
  Building2,
  Globe,
  Mail,
  Phone,
  MapPin,
  Users,
  Briefcase,
  DollarSign,
  CheckSquare,
  StickyNote,
  MessageCircle,
  Megaphone,
  BarChart3,
  Clock,
  Star,
  Archive,
  ArchiveRestore,
  Trash2,
  Pencil,
  Linkedin,
  Twitter,
  Pin,
  X,
} from "lucide-react";
import { toast } from "sonner";
import {
  useCompany,
  useCompanyContacts,
  useCompanyDeals,
  useCompanyTasks,
  useCompanyNotes,
  useCompanyConversations,
  useCompanyCampaigns,
  useCompanyTimeline,
  useCompanyDetailRealtime,
  useUpdateCompany,
  useDeleteCompany,
  useAddCompanyNote,
  useDeleteCompanyNote,
  companyInitials,
} from "@/hooks/use-companies";
import { useTranslation } from "react-i18next";
import { CompanyFormDialog } from "@/components/app/companies/company-form-dialog";
import { ActivityTimeline } from "@/components/app/timeline/activity-timeline";
import { useTenantCurrency } from "@/hooks/use-currency";
import { useZonedDateFormatter } from "@/hooks/use-timezone";
import { PermissionGate } from "@/components/app/permission-gate";
import { useCanAct } from "@/hooks/use-permissions";

export const Route = createFileRoute("/_authenticated/companies/$companyId")({
  staticData: { breadcrumb: "Company" },
  head: () => ({ meta: [{ title: "Company" }] }),
  component: CompanyDetailPage,
});

const STATUS_LABEL_KEYS = {
  active: "companyDetail.statuses.active",
  prospect: "companyDetail.statuses.prospect",
  customer: "companyDetail.statuses.customer",
  partner: "companyDetail.statuses.partner",
  vendor: "companyDetail.statuses.vendor",
  inactive: "companyDetail.statuses.inactive",
} as const;

const INDUSTRY_LABEL_KEYS = {
  Software: "companyDetail.industries.software",
  SaaS: "companyDetail.industries.saas",
  "E-commerce": "companyDetail.industries.ecommerce",
  Retail: "companyDetail.industries.retail",
  Manufacturing: "companyDetail.industries.manufacturing",
  Healthcare: "companyDetail.industries.healthcare",
  Finance: "companyDetail.industries.finance",
  Education: "companyDetail.industries.education",
  "Real Estate": "companyDetail.industries.realEstate",
  Media: "companyDetail.industries.media",
  Consulting: "companyDetail.industries.consulting",
  Hospitality: "companyDetail.industries.hospitality",
  Logistics: "companyDetail.industries.logistics",
  Other: "companyDetail.industries.other",
} as const;

const BUSINESS_TYPE_LABEL_KEYS = {
  B2B: "companyDetail.businessTypes.b2b",
  B2C: "companyDetail.businessTypes.b2c",
  B2B2C: "companyDetail.businessTypes.b2b2c",
  Marketplace: "companyDetail.businessTypes.marketplace",
  Nonprofit: "companyDetail.businessTypes.nonprofit",
  Government: "companyDetail.businessTypes.government",
} as const;

const DEAL_STATUS_KEYS = {
  open: "companyDetail.dealStatuses.open",
  won: "companyDetail.dealStatuses.won",
  lost: "companyDetail.dealStatuses.lost",
} as const;

const TASK_STATUS_KEYS = {
  open: "companyDetail.taskStatuses.open",
  in_progress: "companyDetail.taskStatuses.inProgress",
  completed: "companyDetail.taskStatuses.completed",
  cancelled: "companyDetail.taskStatuses.cancelled",
  done: "companyDetail.taskStatuses.done",
} as const;

const PRIORITY_KEYS = {
  low: "companyDetail.priorities.low",
  normal: "companyDetail.priorities.normal",
  medium: "companyDetail.priorities.medium",
  high: "companyDetail.priorities.high",
  urgent: "companyDetail.priorities.urgent",
} as const;

const CONVERSATION_STATUS_KEYS = {
  open: "companyDetail.conversationStatuses.open",
  pending: "companyDetail.conversationStatuses.pending",
  on_hold: "companyDetail.conversationStatuses.onHold",
  resolved: "companyDetail.conversationStatuses.resolved",
  closed: "companyDetail.conversationStatuses.closed",
} as const;

const CAMPAIGN_STATUS_KEYS = {
  draft: "companyDetail.campaignStatuses.draft",
  scheduled: "companyDetail.campaignStatuses.scheduled",
  sending: "companyDetail.campaignStatuses.sending",
  running: "companyDetail.campaignStatuses.running",
  sent: "companyDetail.campaignStatuses.sent",
  completed: "companyDetail.campaignStatuses.completed",
  paused: "companyDetail.campaignStatuses.paused",
  cancelled: "companyDetail.campaignStatuses.cancelled",
  failed: "companyDetail.campaignStatuses.failed",
} as const;

function lookupKey<T extends Record<string, string>>(map: T, key: string): T[keyof T] | null {
  return Object.prototype.hasOwnProperty.call(map, key) ? map[key as keyof T] : null;
}

function CompanyDetailPage() {
  const { t, i18n } = useTranslation(["crm", "common"]);
  const tenantCurrency = useTenantCurrency();
  const formatZonedDate = useZonedDateFormatter();
  const { companyId } = Route.useParams();
  const navigate = useNavigate();
  useCompanyDetailRealtime(companyId);

  const { data: company, isLoading } = useCompany(companyId);
  const update = useUpdateCompany();
  const del = useDeleteCompany();
  const canDelete = useCanAct("companies.delete");

  const [openEdit, setOpenEdit] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);

  if (isLoading) {
    return (
      <>
        <AppTopbar title={t("common:actions.loading")} />
        <main className="p-6 text-base text-muted-foreground">{t("common:actions.loading")}</main>
      </>
    );
  }
  if (!company) {
    return (
      <>
        <AppTopbar title={t("companyDetail.notFound.title")} />
        <main className="p-6 text-center">
          <Building2 className="w-10 h-10 mx-auto text-muted-foreground/50 mb-2" />
          <p className="text-base text-muted-foreground mb-3">
            {t("companyDetail.notFound.description")}
          </p>
          <Link to="/companies">
            <Button variant="outline" size="sm">
              <ArrowLeft className="w-4 h-4 mr-1.5" /> {t("companyDetail.notFound.back")}
            </Button>
          </Link>
        </main>
      </>
    );
  }

  const locale = i18n.language || "en";
  const industryKey = company.industry ? lookupKey(INDUSTRY_LABEL_KEYS, company.industry) : null;
  const industryLabel = industryKey ? t(industryKey) : company.industry;
  const statusKey = lookupKey(STATUS_LABEL_KEYS, company.status);
  const businessTypeKey = company.business_type
    ? lookupKey(BUSINESS_TYPE_LABEL_KEYS, company.business_type)
    : null;

  return (
    <>
      <AppTopbar
        title={company.name}
        subtitle={industryLabel ?? t("companyDetail.subtitleFallback")}
        actions={
          <div className="hidden md:block">
            <ActionBar
              primary={[
                <Button key="edit" size="sm" onClick={() => setOpenEdit(true)}>
                  <Pencil className="w-4 h-4 " /> {t("common:actions.edit")}
                </Button>,
                <Button
                  key="favorite"
                  size="sm"
                  variant="ghost"
                  onClick={() =>
                    update.mutate({ id: company.id, patch: { is_favorite: !company.is_favorite } })
                  }
                >
                  <Star
                    className={`w-4 h-4 mr-1 ${company.is_favorite ? "fill-yellow-400 text-yellow-400" : ""}`}
                  />{" "}
                  {t("companyDetail.actions.favorite")}
                </Button>,
              ]}
              overflow={[
                <DropdownMenuItem
                  key="archive"
                  onClick={() =>
                    update.mutate({ id: company.id, patch: { is_archived: !company.is_archived } })
                  }
                >
                  {company.is_archived ? (
                    <>
                      <ArchiveRestore className="w-4 h-4 mr-2" />{" "}
                      {t("companyDetail.actions.restore")}
                    </>
                  ) : (
                    <>
                      <Archive className="w-4 h-4 mr-2" /> {t("companyDetail.actions.archive")}
                    </>
                  )}
                </DropdownMenuItem>,
                <PermissionGate key="delete" permission="companies.delete">
                  <DropdownMenuItem
                    className="text-destructive focus:text-destructive"
                    onClick={() => setConfirmDelete(true)}
                  >
                    <Trash2 className="w-4 h-4 mr-2" /> {t("common:actions.delete")}
                  </DropdownMenuItem>
                </PermissionGate>,
              ]}
            />
          </div>
        }
      />
      <main className="p-6 space-y-6 max-w-7xl w-full mx-auto">
        <div className="layer-2 flex flex-wrap items-start gap-4 p-4 md:p-6">
          <Avatar className="w-16 h-16 rounded-control">
            {company.logo_url ? <AvatarImage src={company.logo_url} alt={company.name} /> : null}
            <AvatarFallback className="rounded-control text-lg bg-(--brand-soft) text-accent">
              {companyInitials(company)}
            </AvatarFallback>
          </Avatar>
          <div className="flex-1 min-w-[200px]">
            <div className="flex items-center gap-2 flex-wrap">
              <h1 className="text-xl md:text-2xl font-display font-semibold">{company.name}</h1>
              {company.is_favorite && <Star className="w-4 h-4 fill-yellow-400 text-yellow-400" />}
              <Badge variant="secondary">{statusKey ? t(statusKey) : company.status}</Badge>
              {company.is_archived && (
                <Badge variant="outline">{t("companyDetail.badges.archived")}</Badge>
              )}
            </div>
            {company.legal_name && (
              <div className="text-base text-muted-foreground">{company.legal_name}</div>
            )}
            {company.description && (
              <p className="text-base mt-2 text-muted-foreground max-w-2xl">
                {company.description}
              </p>
            )}
            <div className="flex flex-wrap gap-3 mt-3 text-xs text-muted-foreground">
              {company.website && (
                <a
                  href={company.website}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 hover:text-foreground"
                >
                  <Globe className="w-3.5 h-3.5" /> {company.website.replace(/^https?:\/\//, "")}
                </a>
              )}
              {company.email && (
                <a
                  href={`mailto:${company.email}`}
                  className="inline-flex items-center gap-1 hover:text-foreground"
                >
                  <Mail className="w-3.5 h-3.5" /> {company.email}
                </a>
              )}
              {company.phone && (
                <a
                  href={`tel:${company.phone}`}
                  className="inline-flex items-center gap-1 hover:text-foreground"
                >
                  <Phone className="w-3.5 h-3.5" /> {company.phone}
                </a>
              )}
              {(company.address?.city || company.country) && (
                <span className="inline-flex items-center gap-1">
                  <MapPin className="w-3.5 h-3.5" />
                  {[company.address?.city, company.country ?? company.address?.country]
                    .filter(Boolean)
                    .join(", ")}
                </span>
              )}
              {company.linkedin_url && (
                <a
                  href={company.linkedin_url}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 hover:text-foreground"
                >
                  <Linkedin className="w-3.5 h-3.5" />
                </a>
              )}
              {company.twitter_handle && (
                <a
                  href={`https://twitter.com/${company.twitter_handle.replace("@", "")}`}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 hover:text-foreground"
                >
                  <Twitter className="w-3.5 h-3.5" /> {company.twitter_handle}
                </a>
              )}
            </div>
            {(company.tags?.length ?? 0) > 0 && (
              <div className="flex flex-wrap gap-1.5 mt-3">
                {company.tags.map((tag) => (
                  <Badge key={tag} variant="outline" className="text-xs">
                    {tag}
                  </Badge>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Sidebar + tabs layout */}
        <div className="grid gap-4 lg:grid-cols-[280px_1fr]">
          <aside className="layer-2 p-4 space-y-3 text-base h-fit">
            <h3 className="font-medium text-muted-foreground uppercase text-[11px]">
              {t("companyDetail.sidebar.profile")}
            </h3>
            <Row label={t("companyDetail.fields.industry")} value={industryLabel} />
            <Row
              label={t("companyDetail.fields.businessType")}
              value={businessTypeKey ? t(businessTypeKey) : company.business_type}
            />
            <Row label={t("companyDetail.fields.companySize")} value={company.company_size} />
            <Row
              label={t("companyDetail.fields.annualRevenue")}
              value={
                company.annual_revenue
                  ? `${company.currency ? `${company.currency} ` : ""}${new Intl.NumberFormat(locale).format(Number(company.annual_revenue))}`
                  : null
              }
            />
            <Row label={t("companyDetail.fields.domain")} value={company.domain} />
            <Row
              label={t("companyDetail.fields.country")}
              value={company.country ?? company.address?.country ?? null}
            />
            <Row label={t("companyDetail.fields.timezone")} value={company.timezone} />
            <Row label={t("companyDetail.fields.source")} value={company.source} />
            <Row
              label={t("companyDetail.fields.created")}
              value={formatZonedDate(company.created_at, {})}
            />
            {company.about && (
              <>
                <h3 className="font-medium text-muted-foreground uppercase text-[11px] pt-2 border-t border-border">
                  {t("companyDetail.sidebar.about")}
                </h3>
                <p className="text-xs text-muted-foreground whitespace-pre-wrap">{company.about}</p>
              </>
            )}
            {Object.keys(company.custom_fields ?? {}).length > 0 && (
              <>
                <h3 className="font-medium text-muted-foreground uppercase text-[11px] pt-2 border-t border-border">
                  {t("companyDetail.sidebar.customFields")}
                </h3>
                {Object.entries(company.custom_fields).map(([k, v]) => (
                  <Row key={k} label={k} value={String(v ?? "")} />
                ))}
              </>
            )}
          </aside>

          <div className="layer-2">
            <Tabs defaultValue="contacts">
              <div className="border-b border-[var(--hairline)] p-3">
                <TabsList>
                  <TabTrigger
                    v="contacts"
                    icon={<Users className="w-4 h-4" />}
                    label={t("companyDetail.tabs.contacts")}
                  />
                  <TabTrigger
                    v="deals"
                    icon={<Briefcase className="w-4 h-4" />}
                    label={t("companyDetail.tabs.deals")}
                  />
                  <TabTrigger
                    v="tasks"
                    icon={<CheckSquare className="w-4 h-4" />}
                    label={t("companyDetail.tabs.tasks")}
                  />
                  <TabTrigger
                    v="notes"
                    icon={<StickyNote className="w-4 h-4" />}
                    label={t("companyDetail.tabs.notes")}
                  />
                  <TabTrigger
                    v="conversations"
                    icon={<MessageCircle className="w-4 h-4" />}
                    label={t("companyDetail.tabs.conversations")}
                  />
                  <TabTrigger
                    v="campaigns"
                    icon={<Megaphone className="w-4 h-4" />}
                    label={t("companyDetail.tabs.campaigns")}
                  />
                  <TabTrigger
                    v="analytics"
                    icon={<BarChart3 className="w-4 h-4" />}
                    label={t("companyDetail.tabs.analytics")}
                  />
                  <TabTrigger
                    v="timeline"
                    icon={<Clock className="w-4 h-4" />}
                    label={t("companyDetail.tabs.timeline")}
                  />
                </TabsList>
              </div>
              <TabsContent value="contacts" className="p-0">
                <ContactsTab companyId={company.id} />
              </TabsContent>
              <TabsContent value="deals" className="p-0">
                <DealsTab companyId={company.id} currency={company.currency ?? tenantCurrency} />
              </TabsContent>
              <TabsContent value="tasks" className="p-0">
                <TasksTab companyId={company.id} />
              </TabsContent>
              <TabsContent value="notes" className="p-0">
                <NotesTab companyId={company.id} />
              </TabsContent>
              <TabsContent value="conversations" className="p-0">
                <ConversationsTab companyId={company.id} />
              </TabsContent>
              <TabsContent value="campaigns" className="p-0">
                <CampaignsTab companyId={company.id} />
              </TabsContent>
              <TabsContent value="analytics" className="p-0">
                <AnalyticsTab
                  companyId={company.id}
                  currency={company.currency ?? tenantCurrency}
                />
              </TabsContent>
              <TabsContent value="timeline" className="p-4">
                <ActivityTimeline entityType="company" entityId={company.id} />
              </TabsContent>
            </Tabs>
          </div>
        </div>
      </main>

      <CompanyFormDialog open={openEdit} onOpenChange={setOpenEdit} initial={company} />

      <AlertDialog open={confirmDelete} onOpenChange={setConfirmDelete}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t("companyDetail.deleteDialog.title")}</AlertDialogTitle>
            <AlertDialogDescription>
              {t("companyDetail.deleteDialog.description")}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{t("common:actions.cancel")}</AlertDialogCancel>
            <AlertDialogAction
              onClick={async () => {
                if (!canDelete) return;
                await del.mutateAsync({ id: company.id });
                toast.success(t("companyDetail.toasts.deleted"));
                navigate({ to: "/companies" });
              }}
            >
              {t("common:actions.delete")}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}

function TabTrigger({ v, icon, label }: { v: string; icon: React.ReactNode; label: string }) {
  return (
    <TabsTrigger value={v} className="gap-1.5">
      {icon} <span className="hidden sm:inline">{label}</span>
    </TabsTrigger>
  );
}

function Row({ label, value }: { label: string; value: string | number | null | undefined }) {
  if (value == null || value === "") return null;
  return (
    <div className="flex justify-between gap-2">
      <span className="text-xs text-muted-foreground">{label}</span>
      <span className="text-xs text-right truncate max-w-[60%]">{String(value)}</span>
    </div>
  );
}

function EmptyRow({ icon, text }: { icon: React.ReactNode; text: string }) {
  return (
    <div className="p-8 text-center text-base text-muted-foreground">
      {icon}
      <div className="mt-2">{text}</div>
    </div>
  );
}

/* ---------------------------- Tabs ---------------------------- */

function ContactsTab({ companyId }: { companyId: string }) {
  const { t } = useTranslation("crm");
  const { data = [] } = useCompanyContacts(companyId);
  if (!data.length)
    return (
      <EmptyRow
        icon={<Users className="w-8 h-8 mx-auto text-muted-foreground/40" />}
        text={t("companyDetail.contacts.empty")}
      />
    );
  return (
    <div className="divide-y divide-border/60">
      {data.map((c) => {
        const name =
          c.display_name ||
          [c.first_name, c.last_name].filter(Boolean).join(" ") ||
          c.name ||
          c.email ||
          t("companyDetail.contacts.unnamed");
        return (
          <Link
            key={c.id}
            to="/contacts/$contactId"
            params={{ contactId: c.id }}
            className="flex items-center gap-3 p-3 hover:bg-muted/40"
          >
            <Avatar className="w-8 h-8">
              <AvatarImage src={c.avatar_url ?? undefined} />
              <AvatarFallback className="text-xs">{(name[0] ?? "?").toUpperCase()}</AvatarFallback>
            </Avatar>
            <div className="flex-1 min-w-0">
              <div className="text-base font-medium truncate">{name}</div>
              <div className="text-xs text-muted-foreground truncate">
                {c.job_title ?? ""} {c.email ? `· ${c.email}` : ""}
              </div>
            </div>
            {c.lifecycle_stage && (
              <Badge variant="secondary" className="text-xs">
                {c.lifecycle_stage}
              </Badge>
            )}
          </Link>
        );
      })}
    </div>
  );
}

function DealsTab({ companyId, currency }: { companyId: string; currency: string }) {
  const { t, i18n } = useTranslation("crm");
  const { data = [] } = useCompanyDeals(companyId);
  if (!data.length)
    return (
      <EmptyRow
        icon={<Briefcase className="w-8 h-8 mx-auto text-muted-foreground/40" />}
        text={t("companyDetail.deals.empty")}
      />
    );
  const nf = new Intl.NumberFormat(i18n.language || "en");
  return (
    <div className="divide-y divide-border/60">
      {data.map((d) => {
        const rawStatus = String(d.status ?? "");
        const statusKey = rawStatus ? lookupKey(DEAL_STATUS_KEYS, rawStatus) : null;
        return (
          <div key={String(d.id)} className="flex items-center gap-3 p-3">
            <Briefcase className="w-4 h-4 text-muted-foreground" />
            <div className="flex-1 min-w-0">
              <div className="text-base font-medium truncate">
                {String(d.title ?? t("companyDetail.deals.untitled"))}
              </div>
              <div className="text-xs text-muted-foreground">
                {statusKey ? t(statusKey) : rawStatus}
                {d.probability != null ? ` · ${d.probability}%` : ""}
              </div>
            </div>
            <div className="text-base font-semibold">
              {String(d.currency ?? currency)} {nf.format(Number(d.amount ?? 0))}
            </div>
          </div>
        );
      })}
    </div>
  );
}

function TasksTab({ companyId }: { companyId: string }) {
  const { t } = useTranslation("crm");
  const { data = [] } = useCompanyTasks(companyId);
  const formatZonedDate = useZonedDateFormatter();
  if (!data.length)
    return (
      <EmptyRow
        icon={<CheckSquare className="w-8 h-8 mx-auto text-muted-foreground/40" />}
        text={t("companyDetail.tasks.empty")}
      />
    );
  return (
    <div className="divide-y divide-border/60">
      {data.map((task) => {
        const rawStatus = String(task.status ?? "");
        const statusKey = rawStatus ? lookupKey(TASK_STATUS_KEYS, rawStatus) : null;
        const rawPriority = task.priority ? String(task.priority) : "";
        const priorityKey = rawPriority ? lookupKey(PRIORITY_KEYS, rawPriority) : null;
        return (
          <div key={String(task.id)} className="flex items-center gap-3 p-3">
            <CheckSquare className="w-4 h-4 text-muted-foreground" />
            <div className="flex-1 min-w-0">
              <div className="text-base font-medium truncate">{String(task.title ?? "")}</div>
              <div className="text-xs text-muted-foreground">
                {statusKey ? t(statusKey) : rawStatus}
                {rawPriority ? ` · ${priorityKey ? t(priorityKey) : rawPriority}` : ""}
              </div>
            </div>
            {task.due_at ? (
              <div className="text-xs text-muted-foreground">
                {formatZonedDate(String(task.due_at), {})}
              </div>
            ) : null}
          </div>
        );
      })}
    </div>
  );
}

function NotesTab({ companyId }: { companyId: string }) {
  const { t } = useTranslation("crm");
  const { data = [] } = useCompanyNotes(companyId);
  const formatZonedDate = useZonedDateFormatter();
  const add = useAddCompanyNote();
  const remove = useDeleteCompanyNote();
  const [body, setBody] = useState("");
  const submit = async () => {
    if (!body.trim()) return;
    await add.mutateAsync({ companyId, body: body.trim() });
    setBody("");
    toast.success(t("companyDetail.notes.toasts.added"));
  };
  return (
    <div className="p-3 space-y-3">
      <div className=" rounded-[12px] border border-[var(--hairline)] p-2">
        <Textarea
          rows={2}
          placeholder={t("companyDetail.notes.placeholder")}
          value={body}
          onChange={(e) => setBody(e.target.value)}
          className="border-0 focus-visible:ring-0 resize-none"
        />
        <div className="flex justify-end">
          <Button size="sm" onClick={submit} disabled={add.isPending || !body.trim()}>
            {t("companyDetail.notes.post")}
          </Button>
        </div>
      </div>
      {!data.length ? (
        <EmptyRow
          icon={<StickyNote className="w-8 h-8 mx-auto text-muted-foreground/40" />}
          text={t("companyDetail.notes.empty")}
        />
      ) : (
        <div className="space-y-2">
          {data.map((n) => (
            <div
              key={n.id}
              className=" rounded-[12px] border border-[var(--hairline)] p-3 text-base group"
            >
              <div className="flex items-start gap-2">
                {n.is_pinned && <Pin className="w-3.5 h-3.5 text-accent mt-0.5" />}
                <p className="whitespace-pre-wrap flex-1">{n.body}</p>
                <Button
                  size="icon"
                  variant="outline"
                  className="opacity-0 group-hover:opacity-100"
                  onClick={() => remove.mutate({ id: n.id, companyId })}
                >
                  <X className="w-3.5 h-3.5" />
                </Button>
              </div>
              <div className="text-xs text-muted-foreground mt-1">
                {formatZonedDate(n.created_at, { dateStyle: "short", timeStyle: "short" })}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function ConversationsTab({ companyId }: { companyId: string }) {
  const { t } = useTranslation("crm");
  const { data = [] } = useCompanyConversations(companyId);
  const formatZonedDate = useZonedDateFormatter();
  if (!data.length)
    return (
      <EmptyRow
        icon={<MessageCircle className="w-8 h-8 mx-auto text-muted-foreground/40" />}
        text={t("companyDetail.conversations.empty")}
      />
    );
  return (
    <div className="divide-y divide-border/60">
      {data.map((c) => {
        const rawStatus = String(c.status ?? "");
        const statusKey = rawStatus ? lookupKey(CONVERSATION_STATUS_KEYS, rawStatus) : null;
        return (
          <div key={String(c.id)} className="flex items-center gap-3 p-3">
            <MessageCircle className="w-4 h-4 text-muted-foreground" />
            <div className="flex-1 min-w-0">
              <div className="text-base truncate">
                {String(c.ai_summary ?? t("companyDetail.conversations.fallbackTitle"))}
              </div>
              <div className="text-xs text-muted-foreground">
                {statusKey ? t(statusKey) : rawStatus}
                {c.unread_count
                  ? ` · ${t("companyDetail.conversations.unread", { count: Number(c.unread_count) })}`
                  : ""}
              </div>
            </div>
            {c.last_message_at ? (
              <div className="text-xs text-muted-foreground">
                {formatZonedDate(String(c.last_message_at), {})}
              </div>
            ) : null}
          </div>
        );
      })}
    </div>
  );
}

function CampaignsTab({ companyId }: { companyId: string }) {
  const { t, i18n } = useTranslation("crm");
  const { data = [] } = useCompanyCampaigns(companyId);
  if (!data.length)
    return (
      <EmptyRow
        icon={<Megaphone className="w-8 h-8 mx-auto text-muted-foreground/40" />}
        text={t("companyDetail.campaigns.empty")}
      />
    );
  const nf = new Intl.NumberFormat(i18n.language || "en");
  return (
    <div className="divide-y divide-border/60">
      {data.map((c) => {
        const rawStatus = String(c.status ?? "");
        const statusKey = rawStatus ? lookupKey(CAMPAIGN_STATUS_KEYS, rawStatus) : null;
        return (
          <div key={String(c.id)} className="flex items-center gap-3 p-3">
            <Megaphone className="w-4 h-4 text-muted-foreground" />
            <div className="flex-1 min-w-0">
              <div className="text-base font-medium truncate">{String(c.name ?? "")}</div>
              <div className="text-xs text-muted-foreground">
                {statusKey ? t(statusKey) : rawStatus} ·{" "}
                {t("companyDetail.campaigns.metrics", {
                  sent: nf.format(Number(c.sent_count ?? 0)),
                  delivered: nf.format(Number(c.delivered_count ?? 0)),
                  read: nf.format(Number(c.read_count ?? 0)),
                })}
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
}

function AnalyticsTab({ companyId, currency }: { companyId: string; currency: string }) {
  const { t, i18n } = useTranslation("crm");
  const { data: contacts = [] } = useCompanyContacts(companyId);
  const { data: deals = [] } = useCompanyDeals(companyId);
  const { data: tasks = [] } = useCompanyTasks(companyId);
  const { data: convos = [] } = useCompanyConversations(companyId);
  const openDeals = deals.filter((d) => d.status !== "won" && d.status !== "lost");
  const wonDeals = deals.filter((d) => d.status === "won");
  const pipeline = openDeals.reduce((s, d) => s + Number(d.amount ?? 0), 0);
  const revenue = wonDeals.reduce((s, d) => s + Number(d.amount ?? 0), 0);
  const openTasks = tasks.filter(
    (tItem) => tItem.status !== "done" && tItem.status !== "completed",
  ).length;
  const nf = new Intl.NumberFormat(i18n.language || "en");

  const Stat = ({ label, value, sub }: { label: string; value: string; sub?: string }) => (
    <div className=" rounded-[12px] border border-[var(--hairline)] p-4">
      <div className="text-xs text-muted-foreground">{label}</div>
      <div className="text-xl font-display font-semibold mt-1">{value}</div>
      {sub && <div className="text-xs text-muted-foreground mt-0.5">{sub}</div>}
    </div>
  );

  return (
    <div className="p-4 grid grid-cols-2 md:grid-cols-4 gap-3">
      <Stat label={t("companyDetail.analytics.contacts")} value={nf.format(contacts.length)} />
      <Stat
        label={t("companyDetail.analytics.openDeals")}
        value={nf.format(openDeals.length)}
        sub={`${currency} ${nf.format(pipeline)}`}
      />
      <Stat
        label={t("companyDetail.analytics.wonRevenue")}
        value={`${currency} ${nf.format(revenue)}`}
        sub={t("companyDetail.analytics.wins", { count: wonDeals.length })}
      />
      <Stat label={t("companyDetail.analytics.openTasks")} value={nf.format(openTasks)} />
      <Stat label={t("companyDetail.analytics.totalDeals")} value={nf.format(deals.length)} />
      <Stat label={t("companyDetail.analytics.conversations")} value={nf.format(convos.length)} />
      <Stat
        label={t("companyDetail.analytics.winRate")}
        value={deals.length ? `${Math.round((wonDeals.length / deals.length) * 100)}%` : "—"}
      />
      <Stat
        label={t("companyDetail.analytics.avgDeal")}
        value={
          deals.length
            ? `${currency} ${nf.format(Math.round(deals.reduce((s, d) => s + Number(d.amount ?? 0), 0) / deals.length))}`
            : "—"
        }
      />
    </div>
  );
}

function TimelineTab({ companyId }: { companyId: string }) {
  const { t } = useTranslation("crm");
  const { data = [] } = useCompanyTimeline(companyId);
  const formatZonedDate = useZonedDateFormatter();
  if (!data.length)
    return (
      <EmptyRow
        icon={<Clock className="w-8 h-8 mx-auto text-muted-foreground/40" />}
        text={t("companyDetail.timeline.empty")}
      />
    );
  return (
    <ol className="p-4 space-y-3 relative before:absolute before:left-[22px] before:top-2 before:bottom-2 before:w-px before:bg-border">
      {data.map((e) => (
        <li key={e.id} className="flex items-start gap-3 relative">
          <div className="w-3 h-3 rounded-full bg-accent mt-1.5 ring-4 ring-surface z-10" />
          <div className="flex-1">
            <div className="text-base capitalize">{e.action.replace(/_/g, " ")}</div>
            <div className="text-xs text-muted-foreground">
              {formatZonedDate(e.created_at, { dateStyle: "short", timeStyle: "short" })}
            </div>
          </div>
        </li>
      ))}
    </ol>
  );
}
