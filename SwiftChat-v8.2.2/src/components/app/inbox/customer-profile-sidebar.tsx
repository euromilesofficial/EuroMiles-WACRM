import { useState } from "react";
import {
  AttachmentItem,
  AttachmentsErrorState,
  type AttachmentFileRef,
} from "@/components/app/files/attachment-item";
import { Trans, useTranslation } from "react-i18next";
import { useZonedDateFormatter } from "@/hooks/use-timezone";
import { headerSlotClass } from "@/lib/layout/header-height";

import {
  Mail,
  Phone,
  PhoneOutgoing,
  MessageCircle,
  Building2,
  Briefcase,
  MapPin,
  Clock,
  Tag,
  UserCircle,
  X,
  ExternalLink,
  Sparkles,
  FileText,
  Paperclip,
  Handshake,
  ListTodo,
  Megaphone,
  Activity,
  StickyNote,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Plus,
  Loader2,
  Pencil,
  Trash2,
  Check,
} from "lucide-react";
import { Link } from "@tanstack/react-router";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Separator } from "@/components/ui/separator";
import { Textarea } from "@/components/ui/textarea";
import {
  Accordion,
  AccordionItem,
  AccordionTrigger,
  AccordionContent,
} from "@/components/ui/accordion";
import { cn } from "@/lib/utils";
import {
  useCustomerBundle,
  customerDisplayName,
  customerLocation,
  type CustomerProfile,
  type ContactOpenTask,
} from "@/hooks/use-customer-profile";
import {
  formatPhoneNumber,
  phoneToTelHref,
  phoneToWhatsAppHref,
} from "@/lib/inbox/contact-display";
import { useCurrencyFormatter } from "@/hooks/use-currency";
import { useAuth } from "@/hooks/use-auth";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { sbAny } from "@/lib/supabase/untyped";
import { toast } from "sonner";

type Props = {
  contactId: string | null | undefined;
  onClose?: () => void;
};

export function CustomerProfileSidebar({ contactId, onClose }: Props) {
  const { t } = useTranslation(["inbox", "common"]);
  const { profile, stats, deals, tasks, notes, attachments, campaigns, activity } =
    useCustomerBundle(contactId ?? undefined);

  return (
    <aside className="w-full min-w-0 flex flex-col min-h-0 overflow-hidden md:border-l border-border">
      <div className="flex items-center shrink-0 h-12 border-b border-border px-4 justify-between">
        <div className="text-base font-semibold truncate">{t("customerSidebar.title")}</div>
        {onClose && (
          <Button
            variant="close"
            size="iconXS"
            onClick={onClose}
            aria-label={t("common:actions.close")}
          >
            <X className="h-4 w-4" />
          </Button>
        )}
      </div>

      <ScrollArea
        className="flex-1 min-h-0 min-w-0 max-h-full"
        viewportClassName="overflow-x-hidden [&>div]:!block [&>div]:!w-full [&>div]:!min-w-0"
      >
        <div className="p-4 min-w-0">
          {!contactId ? (
            <div className="text-base text-muted-foreground text-center py-8 space-y-1">
              <div className="font-medium text-foreground">
                {t("customerSidebar.noContactTitle")}
              </div>
              <div className="text-xs">{t("customerSidebar.noContactDescription")}</div>
            </div>
          ) : profile.isLoading ? (
            <ProfileSkeleton />
          ) : profile.error ? (
            <div className="text-base text-destructive text-center py-8">
              {t("customerSidebar.loadFailed")}
            </div>
          ) : !profile.data ? (
            <div className="text-base text-muted-foreground text-center py-8">
              {t("customerSidebar.notFound")}
            </div>
          ) : (
            <ProfileBody
              contact={profile.data}
              stats={stats.data}
              deals={deals.data ?? []}
              tasks={tasks.data ?? []}
              notes={notes.data ?? []}
              attachments={attachments.data ?? []}
              attachmentsError={attachments.error}
              onRetryAttachments={() => void attachments.refetch()}
              campaigns={campaigns.data ?? []}
              activity={activity.data ?? []}
            />
          )}
        </div>
      </ScrollArea>
    </aside>
  );
}

/**
 * Picks the conversation "Chat" should open for this contact:
 * the most recent live chat first, otherwise the most recent WhatsApp chat,
 * otherwise nothing (so the button says there is no chat yet).
 */
function useContactChatTarget(contactId: string) {
  const q = useQuery({
    queryKey: ["contact-chat-target", contactId],
    enabled: !!contactId,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("conversations")
        .select("id, channel, last_message_at")
        .eq("contact_id", contactId)
        .in("channel", ["webchat", "whatsapp"])
        .order("last_message_at", { ascending: false, nullsFirst: false })
        .limit(20);
      if (error) throw error;
      const rows = (data ?? []) as { id: string; channel: string }[];
      return (
        rows.find((r) => r.channel === "webchat") ??
        rows.find((r) => r.channel === "whatsapp") ??
        null
      );
    },
  });
  return q.data ?? null;
}

function formatCompactTimeAgo(
  dateStr: string | null | undefined,
  locale: string,
  justNowLabel: string,
): string {
  if (!dateStr) return "—";
  const date = new Date(dateStr);
  if (isNaN(date.getTime())) return "—";
  const diffSec = Math.floor((Date.now() - date.getTime()) / 1000);
  if (diffSec < 60) return justNowLabel;
  const rtf = new Intl.RelativeTimeFormat(locale || "en", {
    numeric: "auto",
    style: "narrow",
  });
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return rtf.format(-diffMin, "minute");
  const diffHours = Math.floor(diffMin / 60);
  if (diffHours < 24) return rtf.format(-diffHours, "hour");
  const diffDays = Math.floor(diffHours / 24);
  if (diffDays < 30) return rtf.format(-diffDays, "day");
  const diffMonths = Math.floor(diffDays / 30);
  if (diffMonths < 12) return rtf.format(-diffMonths, "month");
  return rtf.format(-Math.floor(diffMonths / 12), "year");
}

function formatRelativeTimestamp(iso: string, locale: string): string {
  const date = new Date(iso);
  const diffSeconds = Math.round((date.getTime() - Date.now()) / 1000);
  if (!Number.isFinite(diffSeconds)) return "";

  const absSeconds = Math.abs(diffSeconds);
  const rtf = new Intl.RelativeTimeFormat(locale || "en", { numeric: "auto" });

  if (absSeconds < 60) return rtf.format(diffSeconds, "second");
  const diffMinutes = Math.round(diffSeconds / 60);
  if (Math.abs(diffMinutes) < 60) return rtf.format(diffMinutes, "minute");
  const diffHours = Math.round(diffSeconds / 3600);
  if (Math.abs(diffHours) < 24) return rtf.format(diffHours, "hour");
  const diffDays = Math.round(diffSeconds / 86400);
  if (Math.abs(diffDays) < 30) return rtf.format(diffDays, "day");
  const diffMonths = Math.round(diffDays / 30);
  if (Math.abs(diffMonths) < 12) return rtf.format(diffMonths, "month");
  return rtf.format(Math.round(diffDays / 365), "year");
}

function CompactProfileStat({
  label,
  value,
  title,
}: {
  label: string;
  value: React.ReactNode;
  title?: string;
}) {
  const { t } = useTranslation("inbox");
  return (
    <div
      className="min-w-0 rounded-control border border-border/80 bg-card px-1.5 py-2.5 sm:px-2 sm:py-3 text-center flex flex-col items-center justify-center hover:border-border transition-colors group"
      title={
        title ??
        (typeof value === "string" ? t("customerSidebar.statTitle", { label, value }) : label)
      }
    >
      <span className="text-base sm:text-lg font-semibold text-foreground truncate w-full tabular-nums leading-tight">
        {value}
      </span>
      <span
        className="text-[10px] sm:text-xs font-medium text-muted-foreground truncate w-full mt-1 leading-none"
        title={label}
      >
        {label}
      </span>
    </div>
  );
}

function ProfileBody({
  contact,
  stats,
  deals,
  tasks,
  notes,
  attachments,
  attachmentsError,
  onRetryAttachments,
  campaigns,
  activity,
}: {
  contact: CustomerProfile;
  stats:
    { total: number; open: number; resolved: number; last_message_at: string | null } | undefined;
  deals: Array<{
    id: string;
    title: string;
    amount: number | null;
    currency: string | null;
    status: string;
    expected_close_date: string | null;
  }>;
  tasks: ContactOpenTask[];
  notes: Array<{
    id: string;
    body: string;
    is_pinned: boolean;
    created_at: string;
    source?: "contact" | "conversation";
  }>;
  attachments: Array<{
    id: string;
    file_name: string;
    file_size: number | null;
    mime_type: string | null;
    file: AttachmentFileRef;
    created_at: string;
  }>;
  attachmentsError?: unknown;
  onRetryAttachments?: () => void;
  campaigns: Array<{
    id: string;
    name: string;
    status: string;
    channel: string | null;
    sent_at: string | null;
  }>;
  activity: Array<{ id: string; verb: string; summary: string | null; created_at: string }>;
}) {
  const { t, i18n } = useTranslation("inbox");
  const locale = i18n.language || "en";
  const formatZoned = useZonedDateFormatter();
  const name = customerDisplayName(contact);
  const initials = name
    .split(" ")
    .map((w) => w[0])
    .filter(Boolean)
    .slice(0, 2)
    .join("")
    .toUpperCase();
  const location = customerLocation(contact);
  // Lifetime value is a tenant-level figure, so it follows the tenant currency;
  // a deal carries its own and keeps it.
  const money = useCurrencyFormatter();
  const chatTarget = useContactChatTarget(contact.id);

  const [dealsPage, setDealsPage] = useState(1);
  const [tasksPage, setTasksPage] = useState(1);
  const [notesPage, setNotesPage] = useState(1);
  const [attachmentsPage, setAttachmentsPage] = useState(1);
  const [campaignsPage, setCampaignsPage] = useState(1);
  const [activityPage, setActivityPage] = useState(1);

  const DEALS_PER_PAGE = 3;
  const TASKS_PER_PAGE = 4;
  const NOTES_PER_PAGE = 4;
  const ATTACHMENTS_PER_PAGE = 4;
  const CAMPAIGNS_PER_PAGE = 3;
  const ACTIVITY_PER_PAGE = 4;

  const visibleDeals = deals.slice((dealsPage - 1) * DEALS_PER_PAGE, dealsPage * DEALS_PER_PAGE);
  const visibleTasks = tasks.slice((tasksPage - 1) * TASKS_PER_PAGE, tasksPage * TASKS_PER_PAGE);
  const visibleNotes = notes.slice((notesPage - 1) * NOTES_PER_PAGE, notesPage * NOTES_PER_PAGE);
  const visibleAttachments = attachments.slice(
    (attachmentsPage - 1) * ATTACHMENTS_PER_PAGE,
    attachmentsPage * ATTACHMENTS_PER_PAGE,
  );
  const visibleCampaigns = campaigns.slice(
    (campaignsPage - 1) * CAMPAIGNS_PER_PAGE,
    campaignsPage * CAMPAIGNS_PER_PAGE,
  );
  const visibleActivity = activity.slice(
    (activityPage - 1) * ACTIVITY_PER_PAGE,
    activityPage * ACTIVITY_PER_PAGE,
  );

  return (
    <div className="space-y-5 min-w-0">
      {/* Header */}
      <div className="flex flex-col items-center text-center pt-2">
        <Avatar className="h-20 w-20 mb-3 ring-4 ring-background shadow-sm">
          <AvatarImage src={contact.avatar_url ?? undefined} />
          <AvatarFallback className="text-lg font-semibold">{initials}</AvatarFallback>
        </Avatar>
        <h3 className="text-md font-semibold truncate max-w-full">{name}</h3>
        {contact.job_title && (
          <div className="text-xs text-muted-foreground truncate max-w-full">
            {contact.job_title}
            {contact.company?.name ? ` · ${contact.company.name}` : ""}
          </div>
        )}
        <div className="flex flex-wrap justify-center gap-1.5 mt-3">
          <StatusPill label={contact.customer_status || contact.status} tone="primary" />
          {contact.lead_status && (
            <StatusPill
              label={t("customerSidebar.leadStatus", { status: contact.lead_status })}
              tone="muted"
            />
          )}
          <StatusPill label={contact.lifecycle_stage} tone="secondary" />
        </div>
      </div>

      {/* Quick actions — collapsed into a menu to keep the panel uncluttered */}
      <div className="flex justify-center">
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <button
              type="button"
              className="atlas-select-trigger control-focus inline-flex h-9 items-center gap-1.5 rounded-control px-3.5 text-[13px] font-medium"
            >
              {t("customerSidebar.quickActions")}
              <ChevronDown className="select-chevron h-3.5 w-3.5 opacity-60" />
            </button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="center" className="w-48">
            {chatTarget ? (
              <DropdownMenuItem asChild>
                <Link to="/inbox" search={{ conversationId: chatTarget.id }}>
                  <MessageCircle className="h-4 w-4 mr-2" />
                  {chatTarget.channel === "webchat"
                    ? t("customerSidebar.openLiveChat")
                    : t("customerSidebar.openWhatsAppChat")}
                </Link>
              </DropdownMenuItem>
            ) : (
              <DropdownMenuItem disabled>
                <MessageCircle className="h-4 w-4 mr-2" /> {t("customerSidebar.noChatYet")}
              </DropdownMenuItem>
            )}
            {/*
              Translated call runs on a conversation, not a phone number, so it
              is only offered when this contact has a chat to call from; it
              opens the inbox's call canvas, where the invite link is sent.
            */}
            {chatTarget ? (
              <DropdownMenuItem asChild>
                <Link
                  to="/inbox"
                  search={{ conversationId: chatTarget.id, startCall: chatTarget.id }}
                >
                  <Phone className="h-4 w-4 mr-2" /> {t("customerSidebar.translatedCall")}
                </Link>
              </DropdownMenuItem>
            ) : (
              <DropdownMenuItem disabled>
                <Phone className="h-4 w-4 mr-2" /> {t("customerSidebar.translatedCall")}
              </DropdownMenuItem>
            )}
            <DropdownMenuItem asChild disabled={!contact.phone}>
              <a href={phoneToTelHref(contact.phone) ?? undefined}>
                <PhoneOutgoing className="h-4 w-4 mr-2" /> {t("customerSidebar.dialPhone")}
              </a>
            </DropdownMenuItem>
            <DropdownMenuItem asChild disabled={!contact.email}>
              <a href={contact.email ? `mailto:${contact.email}` : undefined}>
                <Mail className="h-4 w-4 mr-2" /> {t("customerSidebar.email")}
              </a>
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem asChild>
              <Link to="/customers/$customerId" params={{ customerId: contact.id }}>
                <ExternalLink className="h-4 w-4 mr-2" /> {t("customerSidebar.openFullProfile")}
              </Link>
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-3 gap-2">
        <CompactProfileStat
          label={t("customerSidebar.stats.conversations")}
          value={stats?.total ?? "—"}
          title={
            stats?.total != null
              ? t("customerSidebar.stats.conversationsCount", { count: stats.total })
              : undefined
          }
        />
        <CompactProfileStat
          label={t("customerSidebar.stats.ltv")}
          value={
            contact.customer_lifetime_value != null ? money(contact.customer_lifetime_value) : "—"
          }
          title={t("customerSidebar.stats.ltvTitle", {
            value:
              contact.customer_lifetime_value != null
                ? money(contact.customer_lifetime_value)
                : "—",
          })}
        />
        <CompactProfileStat
          label={t("customerSidebar.stats.lastContact")}
          value={formatCompactTimeAgo(stats?.last_message_at, locale, t("customerSidebar.justNow"))}
          title={
            stats?.last_message_at
              ? t("customerSidebar.stats.lastContactTitle", {
                  date: new Date(stats.last_message_at).toLocaleString(locale),
                })
              : undefined
          }
        />
      </div>

      <Separator />

      {/* Contact details */}
      <section className="space-y-2">
        <SectionTitle
          icon={<UserCircle className="h-3.5 w-3.5" />}
          label={t("customerSidebar.sections.contact")}
        />
        <Field
          icon={<Phone className="h-3.5 w-3.5" />}
          label={t("customerSidebar.fields.phone")}
          value={formatPhoneNumber(contact.phone)}
          href={phoneToTelHref(contact.phone)}
        />
        <Field
          icon={<MessageCircle className="h-3.5 w-3.5" />}
          label="WhatsApp"
          value={formatPhoneNumber(contact.whatsapp ?? contact.phone)}
          href={phoneToWhatsAppHref(contact.whatsapp ?? contact.phone)}
        />
        <Field
          icon={<Mail className="h-3.5 w-3.5" />}
          label={t("customerSidebar.fields.email")}
          value={contact.email}
          href={contact.email ? `mailto:${contact.email}` : undefined}
        />
        <Field
          icon={<Building2 className="h-3.5 w-3.5" />}
          label={t("customerSidebar.fields.company")}
          value={contact.company?.name ?? null}
          to={contact.company ? "/companies/$companyId" : undefined}
          params={contact.company ? { companyId: contact.company.id } : undefined}
        />
        <Field
          icon={<Briefcase className="h-3.5 w-3.5" />}
          label={t("customerSidebar.fields.jobTitle")}
          value={contact.job_title}
        />
        <Field
          icon={<MapPin className="h-3.5 w-3.5" />}
          label={t("customerSidebar.fields.location")}
          value={location}
        />
        <Field
          icon={<Clock className="h-3.5 w-3.5" />}
          label={t("customerSidebar.fields.timezone")}
          value={contact.timezone}
        />
      </section>

      {/* Tags */}
      {contact.tags && contact.tags.length > 0 && (
        <section className="space-y-2">
          <SectionTitle
            icon={<Tag className="h-3.5 w-3.5" />}
            label={t("customerSidebar.sections.tags")}
          />
          <div className="flex flex-wrap gap-1.5">
            {contact.tags.map((tag) => (
              <Badge key={tag} variant="secondary" className="text-xs">
                {tag}
              </Badge>
            ))}
          </div>
        </section>
      )}

      {/* Ownership */}
      <section className="space-y-2">
        <SectionTitle
          icon={<UserCircle className="h-3.5 w-3.5" />}
          label={t("customerSidebar.sections.ownership")}
        />
        <PersonRow label={t("customerSidebar.fields.owner")} person={contact.owner} />
        <PersonRow label={t("customerSidebar.fields.assignedAgent")} person={contact.agent} />
      </section>

      <Separator />

      <Accordion type="single" collapsible defaultValue="tasks" className="space-y-0">
        {/* Tasks */}
        <AccordionItem
          value="tasks"
          className="rounded-control border border-border/70 bg-card/60 mb-2.5 overflow-hidden transition-all duration-150 data-[state=open]:bg-card data-[state=open]:border-border"
        >
          <AccordionTrigger className="px-3.5 py-2.5 hover:no-underline hover:bg-muted/40 transition-colors [&[data-state=open]>svg]:rotate-180">
            <div className="flex items-center gap-2.5 flex-1 min-w-0 text-left">
              <span className="grid h-6 w-6 place-items-center rounded-control bg-blue-500/10 text-blue-600 dark:text-blue-400 shrink-0">
                <ListTodo className="h-3.5 w-3.5" />
              </span>
              <span className="text-base font-semibold text-foreground">
                {t("customerSidebar.sections.openTasks")}
              </span>
              <span className="ml-auto mr-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-muted/80 text-muted-foreground tabular-nums">
                {tasks.length}
              </span>
            </div>
          </AccordionTrigger>
          <AccordionContent className="px-3.5 pb-3.5 pt-1">
            {tasks.length === 0 ? (
              <EmptyLine text={t("customerSidebar.empty.openTasks")} />
            ) : (
              <div className="space-y-1.5">
                {visibleTasks.map((task) =>
                  task.kind === "crm" ? (
                    <Link
                      key={`crm-${task.id}`}
                      to="/tasks"
                      search={{ taskId: undefined }}
                      className="block w-full min-w-0 rounded-control border border-border/70 bg-background/50 p-2.5 text-base hover:bg-muted/40 transition-colors"
                    >
                      <div className="flex min-w-0 items-center gap-1.5">
                        <Badge variant="secondary" className="text-[10px] h-4 shrink-0 font-medium">
                          {t("customerSidebar.tasks.crmBadge")}
                        </Badge>
                        <div className="min-w-0 truncate font-medium">{task.title}</div>
                      </div>
                      <div className="flex min-w-0 items-center gap-2 mt-1 text-xs text-muted-foreground">
                        {task.priority && (
                          <Badge variant="outline" className="text-xs capitalize shrink-0">
                            {task.priority}
                          </Badge>
                        )}
                        {task.due_at && (
                          <span>
                            {t("customerSidebar.tasks.due", {
                              date: formatZoned(new Date(task.due_at), {
                                month: "short",
                                day: "numeric",
                                hour: "2-digit",
                                minute: "2-digit",
                                hour12: false,
                              }),
                            })}
                          </span>
                        )}
                      </div>
                    </Link>
                  ) : (
                    <Link
                      key={`pm-${task.id}`}
                      to="/projects/$projectId"
                      params={{ projectId: task.projectId }}
                      search={{ taskId: undefined }}
                      className="block w-full min-w-0 rounded-control border border-border/70 bg-background/50 p-2.5 text-base hover:bg-muted/40 transition-colors"
                    >
                      <div className="flex min-w-0 items-center gap-1.5">
                        <Badge variant="secondary" className="text-[10px] h-4 shrink-0 font-medium">
                          {t("customerSidebar.tasks.projectBadge")}
                        </Badge>
                        <div className="min-w-0 truncate font-medium">{task.title}</div>
                      </div>
                      <div className="flex min-w-0 items-center gap-2 mt-1 text-xs text-muted-foreground">
                        <span className="min-w-0 truncate">{task.projectName}</span>
                        {task.priority && (
                          <Badge variant="outline" className="text-xs capitalize shrink-0">
                            {task.priority}
                          </Badge>
                        )}
                        {task.due_date && (
                          <span className="shrink-0">
                            {t("customerSidebar.tasks.due", {
                              date: formatZoned(new Date(task.due_date), {
                                month: "short",
                                day: "numeric",
                              }),
                            })}
                          </span>
                        )}
                      </div>
                    </Link>
                  ),
                )}
                <SidebarPagination
                  page={tasksPage}
                  pageSize={TASKS_PER_PAGE}
                  total={tasks.length}
                  onPageChange={setTasksPage}
                  itemKind="tasks"
                />
              </div>
            )}
          </AccordionContent>
        </AccordionItem>

        {/* Notes */}
        <AccordionItem
          value="notes"
          className="rounded-control border border-border/70 bg-card/60 mb-2.5 overflow-hidden transition-all duration-150 data-[state=open]:bg-card data-[state=open]:border-border"
        >
          <AccordionTrigger className="px-3.5 py-2.5 hover:no-underline hover:bg-muted/40 transition-colors [&[data-state=open]>svg]:rotate-180">
            <div className="flex items-center gap-2.5 flex-1 min-w-0 text-left">
              <span className="grid h-6 w-6 place-items-center rounded-control bg-amber-500/10 text-amber-600 dark:text-amber-400 shrink-0">
                <StickyNote className="h-3.5 w-3.5" />
              </span>
              <span className="text-base font-semibold text-foreground">
                {t("customerSidebar.sections.notes")}
              </span>
              <span className="ml-auto mr-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-muted/80 text-muted-foreground tabular-nums">
                {notes.length}
              </span>
            </div>
          </AccordionTrigger>
          <AccordionContent className="px-3.5 pb-3.5 pt-1">
            <AddNoteComposer contactId={contact.id} workspaceId={contact.workspace_id} />
            {notes.length === 0 ? (
              <EmptyLine text={t("customerSidebar.empty.notes")} />
            ) : (
              <div className="space-y-1.5">
                {visibleNotes.map((n) => (
                  <NoteRow key={n.id} note={n} contactId={contact.id} />
                ))}
                <SidebarPagination
                  page={notesPage}
                  pageSize={NOTES_PER_PAGE}
                  total={notes.length}
                  onPageChange={setNotesPage}
                  itemKind="notes"
                />
              </div>
            )}
          </AccordionContent>
        </AccordionItem>

        {/* Attachments */}
        <AccordionItem
          value="attachments"
          className="rounded-control border border-border/70 bg-card/60 mb-2.5 overflow-hidden transition-all duration-150 data-[state=open]:bg-card data-[state=open]:border-border"
        >
          <AccordionTrigger className="px-3.5 py-2.5 hover:no-underline hover:bg-muted/40 transition-colors [&[data-state=open]>svg]:rotate-180">
            <div className="flex items-center gap-2.5 flex-1 min-w-0 text-left">
              <span className="grid h-6 w-6 place-items-center rounded-control bg-violet-500/10 text-violet-600 dark:text-violet-400 shrink-0">
                <Paperclip className="h-3.5 w-3.5" />
              </span>
              <span className="text-base font-semibold text-foreground">
                {t("customerSidebar.sections.attachments")}
              </span>
              <span className="ml-auto mr-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-muted/80 text-muted-foreground tabular-nums">
                {attachments.length}
              </span>
            </div>
          </AccordionTrigger>
          <AccordionContent className="px-3.5 pb-3.5 pt-1">
            {attachmentsError ? (
              <AttachmentsErrorState
                error={attachmentsError}
                onRetry={onRetryAttachments}
                context={t("customerSidebar.attachmentsErrorContext")}
              />
            ) : attachments.length === 0 ? (
              <EmptyLine text={t("customerSidebar.empty.attachments")} />
            ) : (
              <div className="space-y-1">
                {visibleAttachments.map((a) => (
                  <AttachmentItem key={a.id} file={a.file} createdAt={a.created_at} />
                ))}
                <SidebarPagination
                  page={attachmentsPage}
                  pageSize={ATTACHMENTS_PER_PAGE}
                  total={attachments.length}
                  onPageChange={setAttachmentsPage}
                  itemKind="attachments"
                />
              </div>
            )}
          </AccordionContent>
        </AccordionItem>

        {/* Deals */}
        <AccordionItem
          value="deals"
          className="rounded-control border border-border/70 bg-card/60 mb-2.5 overflow-hidden transition-all duration-150 data-[state=open]:bg-card data-[state=open]:border-border"
        >
          <AccordionTrigger className="px-3.5 py-2.5 hover:no-underline hover:bg-muted/40 transition-colors [&[data-state=open]>svg]:rotate-180">
            <div className="flex items-center gap-2.5 flex-1 min-w-0 text-left">
              <span className="grid h-6 w-6 place-items-center rounded-control bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 shrink-0">
                <Handshake className="h-3.5 w-3.5" />
              </span>
              <span className="text-base font-semibold text-foreground">
                {t("customerSidebar.sections.relatedDeals")}
              </span>
              <span className="ml-auto mr-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-muted/80 text-muted-foreground tabular-nums">
                {deals.length}
              </span>
            </div>
          </AccordionTrigger>
          <AccordionContent className="px-3.5 pb-3.5 pt-1">
            {deals.length === 0 ? (
              <EmptyLine text={t("customerSidebar.empty.deals")} />
            ) : (
              <div className="space-y-1.5">
                {visibleDeals.map((d) => (
                  <div
                    key={d.id}
                    className="rounded-control border border-border/70 bg-background/50 p-2.5 text-base hover:bg-muted/40 transition-colors"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="truncate font-medium">{d.title}</div>
                      {d.amount != null && (
                        <div className="text-xs text-muted-foreground shrink-0 font-medium">
                          {money(d.amount, d.currency)}
                        </div>
                      )}
                    </div>
                    <div className="flex items-center gap-2 mt-1">
                      <Badge variant="outline" className="text-xs capitalize">
                        {d.status}
                      </Badge>
                      {d.expected_close_date && (
                        <span className="text-xs text-muted-foreground">
                          {t("customerSidebar.deals.closeDate", {
                            date: formatZoned(new Date(d.expected_close_date), {
                              month: "short",
                              day: "numeric",
                            }),
                          })}
                        </span>
                      )}
                    </div>
                  </div>
                ))}
                <SidebarPagination
                  page={dealsPage}
                  pageSize={DEALS_PER_PAGE}
                  total={deals.length}
                  onPageChange={setDealsPage}
                  itemKind="deals"
                />
              </div>
            )}
          </AccordionContent>
        </AccordionItem>

        {/* Campaigns */}
        <AccordionItem
          value="campaigns"
          className="rounded-control border border-border/70 bg-card/60 mb-2.5 overflow-hidden transition-all duration-150 data-[state=open]:bg-card data-[state=open]:border-border"
        >
          <AccordionTrigger className="px-3.5 py-2.5 hover:no-underline hover:bg-muted/40 transition-colors [&[data-state=open]>svg]:rotate-180">
            <div className="flex items-center gap-2.5 flex-1 min-w-0 text-left">
              <span className="grid h-6 w-6 place-items-center rounded-control bg-rose-500/10 text-rose-600 dark:text-rose-400 shrink-0">
                <Megaphone className="h-3.5 w-3.5" />
              </span>
              <span className="text-base font-semibold text-foreground">
                {t("customerSidebar.sections.campaignHistory")}
              </span>
              <span className="ml-auto mr-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-muted/80 text-muted-foreground tabular-nums">
                {campaigns.length}
              </span>
            </div>
          </AccordionTrigger>
          <AccordionContent className="px-3.5 pb-3.5 pt-1">
            {campaigns.length === 0 ? (
              <EmptyLine text={t("customerSidebar.empty.campaigns")} />
            ) : (
              <div className="space-y-1.5">
                {visibleCampaigns.map((c) => (
                  <div
                    key={c.id}
                    className="rounded-control border border-border/70 bg-background/50 p-2.5 text-base hover:bg-muted/40 transition-colors"
                  >
                    <div className="truncate font-medium">{c.name}</div>
                    <div className="flex items-center gap-2 mt-1 text-xs text-muted-foreground">
                      <Badge variant="outline" className="text-xs capitalize">
                        {c.status}
                      </Badge>
                      {c.channel && <span>{c.channel}</span>}
                      {c.sent_at && (
                        <span>
                          {formatZoned(new Date(c.sent_at), { month: "short", day: "numeric" })}
                        </span>
                      )}
                    </div>
                  </div>
                ))}
                <SidebarPagination
                  page={campaignsPage}
                  pageSize={CAMPAIGNS_PER_PAGE}
                  total={campaigns.length}
                  onPageChange={setCampaignsPage}
                  itemKind="campaigns"
                />
              </div>
            )}
          </AccordionContent>
        </AccordionItem>

        {/* Activity */}
        <AccordionItem
          value="activity"
          className="rounded-control border border-border/70 bg-card/60 mb-2.5 overflow-hidden transition-all duration-150 data-[state=open]:bg-card data-[state=open]:border-border"
        >
          <AccordionTrigger className="px-3.5 py-2.5 hover:no-underline hover:bg-muted/40 transition-colors [&[data-state=open]>svg]:rotate-180">
            <div className="flex items-center gap-2.5 flex-1 min-w-0 text-left">
              <span className="grid h-6 w-6 place-items-center rounded-control bg-primary/10 text-primary shrink-0">
                <Activity className="h-3.5 w-3.5" />
              </span>
              <span className="text-base font-semibold text-foreground">
                {t("customerSidebar.sections.recentActivity")}
              </span>
              <span className="ml-auto mr-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-muted/80 text-muted-foreground tabular-nums">
                {activity.length}
              </span>
            </div>
          </AccordionTrigger>
          <AccordionContent className="px-3.5 pb-3.5 pt-1">
            {activity.length === 0 ? (
              <EmptyLine text={t("customerSidebar.empty.activity")} />
            ) : (
              <div className="space-y-1.5">
                {visibleActivity.map((a) => (
                  <div
                    key={a.id}
                    className="rounded-control border border-border/70 bg-background/50 p-2.5 text-xs flex items-start gap-2.5 hover:bg-muted/40 transition-colors"
                  >
                    <div className="h-2 w-2 rounded-full bg-primary mt-1 shrink-0" />
                    <div className="min-w-0 flex-1">
                      <div className="truncate font-medium text-foreground">
                        {a.summary ?? a.verb.replace(/\./g, " ")}
                      </div>
                      <div className="text-xs text-muted-foreground mt-0.5">
                        {formatRelativeTimestamp(a.created_at, locale)}
                      </div>
                    </div>
                  </div>
                ))}
                <SidebarPagination
                  page={activityPage}
                  pageSize={ACTIVITY_PER_PAGE}
                  total={activity.length}
                  onPageChange={setActivityPage}
                  itemKind="activities"
                />
              </div>
            )}
          </AccordionContent>
        </AccordionItem>
      </Accordion>

      <div className="pt-2 text-xs text-muted-foreground flex items-center gap-1">
        <Sparkles className="h-3 w-3" />
        {t("customerSidebar.createdAt", {
          date: formatZoned(new Date(contact.created_at), {
            month: "short",
            day: "numeric",
            year: "numeric",
          }),
        })}
      </div>
    </div>
  );
}

const PAGINATION_SUMMARY_KEYS = {
  items: "customerSidebar.pagination.items",
  tasks: "customerSidebar.pagination.tasks",
  notes: "customerSidebar.pagination.notes",
  attachments: "customerSidebar.pagination.attachments",
  deals: "customerSidebar.pagination.deals",
  campaigns: "customerSidebar.pagination.campaigns",
  activities: "customerSidebar.pagination.activities",
} as const;

type PaginationKind = keyof typeof PAGINATION_SUMMARY_KEYS;

function SidebarPagination({
  page,
  pageSize,
  total,
  onPageChange,
  itemKind = "items",
}: {
  page: number;
  pageSize: number;
  total: number;
  onPageChange: (newPage: number) => void;
  itemKind?: PaginationKind;
}) {
  const { t } = useTranslation("inbox");
  if (total <= pageSize) return null;
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const from = (page - 1) * pageSize + 1;
  const to = Math.min(page * pageSize, total);

  return (
    <div className="flex items-center justify-between pt-2.5 mt-2 border-t border-border/50 text-xs text-muted-foreground select-none">
      <span className="tabular-nums">
        {t(PAGINATION_SUMMARY_KEYS[itemKind], { from, to, total, count: total })}
      </span>
      <div className="flex items-center gap-1">
        <Button
          type="button"
          size="icon"
          variant="ghost"
          className="h-6 w-6 text-muted-foreground hover:text-foreground"
          disabled={page <= 1}
          onClick={(e) => {
            e.stopPropagation();
            onPageChange(page - 1);
          }}
          aria-label={t("customerSidebar.pagination.previous")}
        >
          <ChevronLeft className="h-3 w-3" />
        </Button>
        <span className="px-1.5 font-medium text-foreground tabular-nums text-xs">
          {page}/{totalPages}
        </span>
        <Button
          type="button"
          size="icon"
          variant="ghost"
          className="h-6 w-6 text-muted-foreground hover:text-foreground"
          disabled={page >= totalPages}
          onClick={(e) => {
            e.stopPropagation();
            onPageChange(page + 1);
          }}
          aria-label={t("customerSidebar.pagination.next")}
        >
          <ChevronRight className="h-3 w-3" />
        </Button>
      </div>
    </div>
  );
}

function SectionTitle({ icon, label }: { icon: React.ReactNode; label: string }) {
  return (
    <div className="flex flex-1 items-center transition-all text-left font-semibold uppercase text-[11px] text-muted-foreground py-2">
      {label}
    </div>
  );
}

function Field({
  icon,
  label,
  value,
  href,
  to,
  params,
}: {
  icon: React.ReactNode;
  label: string;
  value: string | null | undefined;
  href?: string;
  to?: string;
  params?: Record<string, string>;
}) {
  if (!value) return null;
  const content = (
    <>
      <div className="text-muted-foreground shrink-0 mt-0.5">{icon}</div>
      <div className="min-w-0 flex-1">
        <div className="uppercase text-[11px] text-muted-foreground">{label}</div>
        <div className="text-base truncate">{value}</div>
      </div>
    </>
  );
  const cls =
    "flex items-start gap-2 rounded-control p-1.5 px-2.5 -mx-1.5 hover:bg-muted transition-colors";
  if (to && params) {
    return (
      <Link to={to as never} params={params as never} className={cls}>
        {content}
      </Link>
    );
  }
  if (href) {
    return (
      <a
        href={href}
        target={href.startsWith("http") ? "_blank" : undefined}
        rel="noreferrer"
        className={cls}
      >
        {content}
      </a>
    );
  }
  return <div className={cls}>{content}</div>;
}

function StatusPill({ label, tone }: { label: string; tone: "primary" | "secondary" | "muted" }) {
  return (
    <Badge
      variant={tone === "primary" ? "brand" : tone === "secondary" ? "info" : "neutral"}
      className="capitalize"
    >
      {label}
    </Badge>
  );
}

function PersonRow({
  label,
  person,
}: {
  label: string;
  person: { id: string; display_name: string | null; avatar_url: string | null } | null | undefined;
}) {
  const { t } = useTranslation("inbox");
  if (!person) {
    return (
      <div className="flex items-center gap-2 rounded-control p-1.5 px-2.5 -mx-1.5 hover:bg-muted/50 transition-colors text-base">
        <div className="h-6 w-6 rounded-full bg-muted shrink-0" />
        <div className="text-muted-foreground text-xs">
          <Trans
            t={t}
            i18nKey="customerSidebar.personUnassigned"
            values={{ label }}
            components={{ italic: <span className="italic" /> }}
          />
        </div>
      </div>
    );
  }
  const name = person.display_name ?? t("customerSidebar.teamMember");
  const initials = name
    .split(" ")
    .map((w) => w[0])
    .filter(Boolean)
    .slice(0, 2)
    .join("")
    .toUpperCase();
  return (
    <div className="flex items-center gap-2 rounded-control p-1.5 px-2.5 -mx-1.5 hover:bg-muted/50 transition-colors">
      <Avatar className="h-6 w-6 shrink-0">
        <AvatarImage src={person.avatar_url ?? undefined} />
        <AvatarFallback className="text-xs">{initials}</AvatarFallback>
      </Avatar>
      <div className="min-w-0 flex-1">
        <div className="uppercase text-[11px] text-muted-foreground">{label}</div>
        <div className="text-base truncate">{name}</div>
      </div>
    </div>
  );
}

function EmptyLine({ text }: { text: string }) {
  return <div className="text-xs text-muted-foreground italic">{text}</div>;
}

/** A single note. Only contact-scoped notes (source: "contact") are edited or
 * deleted here — conversation-sourced rows come from chat messages / the
 * collaboration panel and stay read-only in this list. */
export function NoteRow({
  note,
  contactId,
}: {
  note: {
    id: string;
    body: string;
    is_pinned: boolean;
    created_at: string;
    source?: "contact" | "conversation";
  };
  contactId: string;
}) {
  const { t } = useTranslation(["inbox", "common"]);
  const qc = useQueryClient();
  const formatZoned = useZonedDateFormatter();
  const [editing, setEditing] = useState(false);
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const [body, setBody] = useState(note.body);
  const editable = note.source !== "conversation";

  const update = useMutation({
    mutationFn: async (text: string) => {
      const { error } = await sbAny(supabase)
        .from("notes")
        .update({ body: text })
        .eq("id", note.id);
      if (error) throw error;
    },
    onSuccess: () => {
      setEditing(false);
      qc.invalidateQueries({ queryKey: ["contact-notes", contactId] });
      toast.success(t("customerSidebar.notes.updated"));
    },
    onError: (e) =>
      toast.error(e instanceof Error ? e.message : t("customerSidebar.notes.updateFailed")),
  });

  const remove = useMutation({
    mutationFn: async () => {
      const { error } = await sbAny(supabase)
        .from("notes")
        .update({ deleted_at: new Date().toISOString() })
        .eq("id", note.id);
      if (error) throw error;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["contact-notes", contactId] });
      toast.success(t("customerSidebar.notes.deleted"));
    },
    onError: (e) =>
      toast.error(e instanceof Error ? e.message : t("customerSidebar.notes.deleteFailed")),
  });

  if (editing) {
    return (
      <div className="rounded-control border border-border/70 bg-card p-2.5 text-base space-y-1.5">
        <Textarea
          value={body}
          onChange={(e) => setBody(e.target.value)}
          rows={3}
          className="text-base"
          autoFocus
        />
        <div className="flex justify-end gap-1.5">
          <Button
            size="sm"
            variant="ghost"
            className="text-xs"
            onClick={() => {
              setBody(note.body);
              setEditing(false);
            }}
          >
            <X className="w-3 h-3 " /> {t("common:actions.cancel")}
          </Button>
          <Button
            size="sm"
            className="text-xs"
            disabled={!body.trim() || update.isPending}
            onClick={() => update.mutate(body.trim())}
          >
            {update.isPending ? (
              <Loader2 className="w-3 h-3 mr-1 animate-spin" />
            ) : (
              <Check className="w-3 h-3 " />
            )}
            {t("common:actions.save")}
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div
      className={cn(
        "group rounded-control border border-border/70 bg-card p-2.5 text-base transition-colors",
        note.is_pinned && "border-primary/40 bg-primary/5",
      )}
    >
      <p className="line-clamp-3 text-base">{note.body}</p>
      <div className="flex items-center justify-between mt-1">
        <div className="text-xs text-muted-foreground">
          {formatZoned(new Date(note.created_at), {
            month: "short",
            day: "numeric",
            year: "numeric",
          })}
          {note.source === "conversation" && (
            <span className="ml-1.5 rounded-control bg-muted px-1.5 py-0.5 text-[10px]">
              {t("customerSidebar.notes.fromChat")}
            </span>
          )}
        </div>
        {editable && (
          <div className="flex items-center gap-0.5 opacity-0 group-hover:opacity-100 transition-opacity">
            {confirmingDelete ? (
              <>
                <span className="text-xs text-muted-foreground mr-0.5">
                  {t("customerSidebar.notes.confirmDelete")}
                </span>
                <Button
                  size="sm"
                  variant="ghost"
                  className="text-xs text-destructive hover:text-destructive"
                  disabled={remove.isPending}
                  onClick={() => remove.mutate()}
                >
                  {remove.isPending ? (
                    <Loader2 className="w-3 h-3 animate-spin" />
                  ) : (
                    t("customerSidebar.notes.confirmYes")
                  )}
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  className="text-xs"
                  onClick={() => setConfirmingDelete(false)}
                >
                  {t("customerSidebar.notes.confirmNo")}
                </Button>
              </>
            ) : (
              <>
                <Button
                  size="icon"
                  variant="outline"
                  aria-label={t("customerSidebar.notes.editAria")}
                  onClick={() => setEditing(true)}
                >
                  <Pencil className="h-3 w-3" />
                </Button>
                <Button
                  size="icon"
                  variant="outline"
                  className="text-destructive hover:text-destructive"
                  aria-label={t("customerSidebar.notes.deleteAria")}
                  onClick={() => setConfirmingDelete(true)}
                >
                  <Trash2 className="h-3 w-3" />
                </Button>
              </>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

function AddNoteComposer({ contactId, workspaceId }: { contactId: string; workspaceId: string }) {
  const { t } = useTranslation("inbox");
  const { user } = useAuth();
  const qc = useQueryClient();
  const [body, setBody] = useState("");

  const create = useMutation({
    mutationFn: async (text: string) => {
      if (!user?.id) throw new Error(t("customerSidebar.notes.notSignedIn"));
      const { error } = await sbAny(supabase).from("notes").insert({
        workspace_id: workspaceId,
        author_id: user.id,
        entity_type: "contact",
        entity_id: contactId,
        body: text,
      });
      if (error) throw error;
    },
    onSuccess: () => {
      setBody("");
      qc.invalidateQueries({ queryKey: ["contact-notes", contactId] });
      toast.success(t("customerSidebar.notes.added"));
    },
    onError: (e) =>
      toast.error(e instanceof Error ? e.message : t("customerSidebar.notes.addFailed")),
  });

  return (
    <div className="space-y-1.5 mb-2">
      <Textarea
        value={body}
        onChange={(e) => setBody(e.target.value)}
        placeholder={t("customerSidebar.notes.placeholder")}
        rows={2}
        className="text-base"
      />
      <div className="flex justify-end">
        <Button
          size="sm"
          onClick={() => body.trim() && create.mutate(body.trim())}
          disabled={!body.trim() || create.isPending}
        >
          {create.isPending ? (
            <Loader2 className="w-3 h-3 mr-1 animate-spin" />
          ) : (
            <Plus className="w-3 h-3 " />
          )}
          {t("customerSidebar.notes.addButton")}
        </Button>
      </div>
    </div>
  );
}

function ProfileSkeleton() {
  return (
    <div className="space-y-4">
      <div className="flex flex-col items-center">
        <Skeleton className="h-20 w-20 rounded-full" />
        <Skeleton className="h-4 w-32 mt-3" />
        <Skeleton className="h-3 w-24 mt-2" />
      </div>
      <div className="flex flex-wrap justify-center gap-2">
        <Skeleton className="h-14 flex-1 basis-24 min-w-24 rounded-control" />
        <Skeleton className="h-14 flex-1 basis-24 min-w-24 rounded-control" />
        <Skeleton className="h-14 flex-1 basis-24 min-w-24 rounded-control" />
      </div>
      <Skeleton className="h-40 rounded-control" />
    </div>
  );
}

function formatBytes(bytes: number) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}
