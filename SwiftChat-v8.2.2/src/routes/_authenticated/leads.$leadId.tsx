import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { AppTopbar } from "@/components/app/app-topbar";
import { ActionBar } from "@/components/app/action-bar";
import { Button } from "@/components/ui/button";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { DropdownMenuItem } from "@/components/ui/dropdown-menu";
import { Textarea } from "@/components/ui/textarea";
import { Input } from "@/components/ui/input";
import { Slider } from "@/components/ui/slider";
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
  Target,
  Mail,
  Phone,
  Building2,
  Star,
  Trash2,
  Pencil,
  UserPlus2,
  Save,
  Clock,
} from "lucide-react";
import { toast } from "sonner";
import {
  useLead,
  useUpdateLead,
  useDeleteLead,
  leadDisplayName,
  leadInitials,
  LEAD_STATUSES,
  LEAD_RATINGS,
  LEAD_SOURCES,
} from "@/hooks/use-leads";
import { LeadFormDialog } from "@/components/app/leads/lead-form-dialog";
import { ConvertLeadDialog } from "@/components/app/leads/convert-lead-dialog";
import { ActivityTimeline } from "@/components/app/timeline/activity-timeline";
import { LeadQualificationPanel } from "@/components/app/leads/lead-qualification-panel";
import { useTenantTimezone } from "@/hooks/use-timezone";
import { formatInTimezone } from "@/lib/datetime/timezone";
import { SelectMenu } from "@/components/ui/select-menu";

const LEAD_STATUS_KEYS = {
  new: "leadDetail.statuses.new",
  contacted: "leadDetail.statuses.contacted",
  working: "leadDetail.statuses.working",
  qualified: "leadDetail.statuses.qualified",
  unqualified: "leadDetail.statuses.unqualified",
  disqualified: "leadDetail.statuses.disqualified",
  nurturing: "leadDetail.statuses.nurturing",
  converted: "leadDetail.statuses.converted",
} as const satisfies Record<(typeof LEAD_STATUSES)[number], string>;

const LEAD_RATING_KEYS = {
  hot: "leadDetail.ratings.hot",
  warm: "leadDetail.ratings.warm",
  cold: "leadDetail.ratings.cold",
} as const satisfies Record<(typeof LEAD_RATINGS)[number], string>;

const LEAD_SOURCE_KEYS = {
  website: "leadDetail.sources.website",
  referral: "leadDetail.sources.referral",
  cold_outbound: "leadDetail.sources.coldOutbound",
  event: "leadDetail.sources.event",
  advertising: "leadDetail.sources.advertising",
  social: "leadDetail.sources.social",
  partner: "leadDetail.sources.partner",
  import: "leadDetail.sources.import",
  manual: "leadDetail.sources.manual",
  other: "leadDetail.sources.other",
} as const satisfies Record<(typeof LEAD_SOURCES)[number], string>;

function lookupKey<T extends Record<string, string>>(map: T, value: string): T[keyof T] | null {
  return Object.prototype.hasOwnProperty.call(map, value) ? map[value as keyof T] : null;
}

export const Route = createFileRoute("/_authenticated/leads/$leadId")({
  staticData: { breadcrumb: "Lead" },
  head: () => ({ meta: [{ title: "Lead" }] }),
  component: LeadDetailPage,
});

function LeadDetailPage() {
  const { t, i18n } = useTranslation(["crm", "common"]);
  const locale = i18n.language || "en";
  const { leadId } = Route.useParams();
  const navigate = useNavigate();
  const { data: lead, isLoading } = useLead(leadId);
  const tz = useTenantTimezone();
  const update = useUpdateLead();
  const del = useDeleteLead();
  const [edit, setEdit] = useState(false);
  const [convert, setConvert] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [notesDraft, setNotesDraft] = useState<string | null>(null);
  const [score, setScore] = useState<number | null>(null);

  if (isLoading)
    return (
      <>
        <AppTopbar title={t("common:actions.loading")} />
        <main className="p-6 text-base text-muted-foreground">{t("common:actions.loading")}</main>
      </>
    );
  if (!lead)
    return (
      <>
        <AppTopbar title={t("leadDetail.notFoundTitle")} />
        <main className="p-6 text-center">
          <Target className="w-10 h-10 mx-auto text-muted-foreground/50 mb-2" />
          <p className="text-base text-muted-foreground mb-3">
            {t("leadDetail.notFoundDescription")}
          </p>
          <Link to="/leads">
            <Button variant="outline" size="sm">
              <ArrowLeft className="w-4 h-4 mr-1.5" /> {t("leadDetail.backToLeads")}
            </Button>
          </Link>
        </main>
      </>
    );

  const currentScore = score ?? lead.score;
  const currentNotes = notesDraft ?? lead.notes ?? "";
  const statusKey = lookupKey(LEAD_STATUS_KEYS, lead.status);
  const ratingKey = lead.rating ? lookupKey(LEAD_RATING_KEYS, lead.rating) : null;
  const sourceKey = lead.source ? lookupKey(LEAD_SOURCE_KEYS, lead.source) : null;

  return (
    <>
      <AppTopbar
        title={leadDisplayName(lead)}
        subtitle={lead.company_name ?? t("leadDetail.subtitleFallback")}
        actions={
          <ActionBar
            primary={[
              !lead.converted_at && (
                <Button key="convert" size="sm" onClick={() => setConvert(true)}>
                  <UserPlus2 className="w-4 h-4 mr-1.5" /> {t("leadDetail.actions.convert")}
                </Button>
              ),
              <Button key="edit" size="sm" variant="outline" onClick={() => setEdit(true)}>
                <Pencil className="w-4 h-4 mr-1.5" /> {t("common:actions.edit")}
              </Button>,
            ]}
            overflow={[
              <DropdownMenuItem
                key="delete"
                className="text-destructive"
                onClick={() => setConfirmDelete(true)}
              >
                <Trash2 className="w-4 h-4 mr-2" /> {t("common:actions.delete")}
              </DropdownMenuItem>,
            ]}
          />
        }
      />
      <main className="p-6 space-y-6 max-w-7xl w-full mx-auto">
        <div className="flex flex-wrap items-start gap-4 layer-2 p-4">
          <Avatar className="w-14 h-14">
            <AvatarFallback className="text-lg bg-(--brand-soft) text-accent">
              {leadInitials(lead)}
            </AvatarFallback>
          </Avatar>
          <div className="flex-1 min-w-[200px]">
            <div className="flex items-center gap-2 flex-wrap">
              <h1 className="text-xl font-display font-semibold">{leadDisplayName(lead)}</h1>
              <Badge variant={lead.converted_at ? "default" : "secondary"}>
                {lead.converted_at
                  ? t("leadDetail.statuses.converted")
                  : statusKey
                    ? t(statusKey)
                    : lead.status}
              </Badge>
              {lead.rating && (
                <Badge variant="outline">{ratingKey ? t(ratingKey) : lead.rating}</Badge>
              )}
            </div>
            <div className="text-base text-muted-foreground">
              {lead.job_title ?? ""}
              {lead.company_name ? ` · ${lead.company_name}` : ""}
            </div>
            <div className="flex flex-wrap gap-3 mt-3 text-xs text-muted-foreground">
              {lead.email && (
                <a
                  href={`mailto:${lead.email}`}
                  className="inline-flex items-center gap-1 hover:text-foreground"
                >
                  <Mail className="w-3.5 h-3.5" /> {lead.email}
                </a>
              )}
              {lead.phone && (
                <a
                  href={`tel:${lead.phone}`}
                  className="inline-flex items-center gap-1 hover:text-foreground"
                >
                  <Phone className="w-3.5 h-3.5" /> {lead.phone}
                </a>
              )}
              {lead.company_name && (
                <span className="inline-flex items-center gap-1">
                  <Building2 className="w-3.5 h-3.5" /> {lead.company_name}
                </span>
              )}
              <span className="inline-flex items-center gap-1">
                <Clock className="w-3.5 h-3.5" />{" "}
                {t("leadDetail.createdAt", {
                  date: formatInTimezone(lead.created_at, tz, {}, locale),
                })}
              </span>
            </div>
            {(lead.tags?.length ?? 0) > 0 && (
              <div className="flex flex-wrap gap-1.5 mt-3">
                {lead.tags.map((tag) => (
                  <Badge key={tag} variant="outline" className="text-xs">
                    {tag}
                  </Badge>
                ))}
              </div>
            )}
          </div>
        </div>

        <div className="grid gap-4 lg:grid-cols-[280px_1fr]">
          <aside className="layer-2 p-4 space-y-3 text-base h-fit">
            <h3 className="font-medium text-muted-foreground uppercase text-[11px]">
              {t("leadDetail.qualification.title")}
            </h3>
            <div>
              <div className="flex items-center justify-between mb-1">
                <span className="text-xs text-muted-foreground">
                  {t("leadDetail.qualification.score")}
                </span>
                <span className="text-xs font-medium">
                  {t("leadDetail.qualification.scoreOutOf", { score: currentScore })}
                </span>
              </div>
              <Slider
                value={[currentScore]}
                min={0}
                max={100}
                step={1}
                onValueChange={([v]) => setScore(v)}
              />
              {score !== null && score !== lead.score && (
                <Button
                  size="sm"
                  className="mt-2 w-full"
                  onClick={async () => {
                    await update.mutateAsync({ id: lead.id, patch: { score } });
                    setScore(null);
                    toast.success(t("leadDetail.toasts.scoreUpdated"));
                  }}
                >
                  <Save className="w-3.5 h-3.5 mr-1.5" /> {t("leadDetail.actions.saveScore")}
                </Button>
              )}
            </div>
            <Row label={t("leadDetail.fields.status")}>
              <SelectMenu
                className="w-auto"
                value={lead.status}
                onChange={(e) => update.mutate({ id: lead.id, patch: { status: e.target.value } })}
              >
                {LEAD_STATUSES.map((s) => (
                  <option key={s} value={s}>
                    {t(LEAD_STATUS_KEYS[s])}
                  </option>
                ))}
              </SelectMenu>
            </Row>
            <Row label={t("leadDetail.fields.rating")}>
              <SelectMenu
                className="w-auto"
                value={lead.rating ?? ""}
                onChange={(e) =>
                  update.mutate({ id: lead.id, patch: { rating: e.target.value || null } })
                }
              >
                <option value="">—</option>
                {LEAD_RATINGS.map((r) => (
                  <option key={r} value={r}>
                    {t(LEAD_RATING_KEYS[r])}
                  </option>
                ))}
              </SelectMenu>
            </Row>
            <Row
              label={t("leadDetail.fields.source")}
              value={lead.source ? (sourceKey ? t(sourceKey) : lead.source) : null}
            />
            <Row label={t("leadDetail.fields.scoreReason")} value={lead.score_reason} />
            <Row
              label={t("leadDetail.fields.qualified")}
              value={lead.qualified_at ? formatInTimezone(lead.qualified_at, tz, {}, locale) : null}
            />
            <Row
              label={t("leadDetail.fields.disqualified")}
              value={
                lead.disqualified_at ? formatInTimezone(lead.disqualified_at, tz, {}, locale) : null
              }
            />
            <Row
              label={t("leadDetail.fields.nextFollowUp")}
              value={
                lead.next_follow_up_at
                  ? formatInTimezone(
                      lead.next_follow_up_at,
                      tz,
                      {
                        dateStyle: "short",
                        timeStyle: "short",
                      },
                      locale,
                    )
                  : null
              }
            />
            {lead.converted_at && (
              <>
                <div className="border-t border-border pt-2">
                  <h3 className="font-medium text-muted-foreground uppercase text-[11px]">
                    {t("leadDetail.converted.title")}
                  </h3>
                </div>
                <Row
                  label={t("leadDetail.converted.at")}
                  value={formatInTimezone(
                    lead.converted_at,
                    tz,
                    {
                      dateStyle: "short",
                      timeStyle: "short",
                    },
                    locale,
                  )}
                />
                {lead.converted_contact_id && (
                  <Link
                    to="/contacts/$contactId"
                    params={{ contactId: lead.converted_contact_id }}
                    className="text-xs text-accent hover:underline"
                  >
                    {t("leadDetail.converted.viewContact")}
                  </Link>
                )}
              </>
            )}
          </aside>

          <div className="space-y-4">
            <LeadQualificationPanel leadId={lead.id} />

            <div className="layer-2 p-4">
              <h3 className="text-md font-medium mb-2">{t("leadDetail.notes.title")}</h3>
              <Textarea
                rows={5}
                value={currentNotes}
                onChange={(e) => setNotesDraft(e.target.value)}
                placeholder={t("leadDetail.notes.placeholder")}
              />
              {notesDraft !== null && notesDraft !== (lead.notes ?? "") && (
                <div className="flex justify-end mt-2">
                  <Button
                    size="sm"
                    onClick={async () => {
                      await update.mutateAsync({ id: lead.id, patch: { notes: notesDraft } });
                      setNotesDraft(null);
                      toast.success(t("leadDetail.toasts.notesSaved"));
                    }}
                  >
                    <Save className="w-3.5 h-3.5 mr-1.5" /> {t("common:actions.save")}
                  </Button>
                </div>
              )}
            </div>

            {Object.keys(lead.custom_fields ?? {}).length > 0 && (
              <div className="layer-2 p-4">
                <h3 className="text-md font-medium mb-2">{t("leadDetail.customFields")}</h3>
                <div className="grid gap-1 text-base">
                  {Object.entries(lead.custom_fields).map(([k, v]) => (
                    <div key={k} className="flex justify-between gap-2">
                      <span className="text-xs text-muted-foreground">{k}</span>
                      <span className="text-xs">{String(v ?? "")}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>

        <div className="mt-6">
          <ActivityTimeline entityType="lead" entityId={lead.id} />
        </div>
      </main>

      <LeadFormDialog open={edit} onOpenChange={setEdit} initial={lead} />
      <ConvertLeadDialog open={convert} onOpenChange={setConvert} lead={lead} />
      <AlertDialog open={confirmDelete} onOpenChange={setConfirmDelete}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t("leadDetail.deleteDialog.title")}</AlertDialogTitle>
            <AlertDialogDescription>
              {t("leadDetail.deleteDialog.description")}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{t("common:actions.cancel")}</AlertDialogCancel>
            <AlertDialogAction
              onClick={async () => {
                await del.mutateAsync({ id: lead.id });
                toast.success(t("leadDetail.toasts.leadDeleted"));
                navigate({ to: "/leads" });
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

function Row({
  label,
  value,
  children,
}: {
  label: string;
  value?: string | null;
  children?: React.ReactNode;
}) {
  if (!children && (value == null || value === "")) return null;
  return (
    <div className="flex items-center justify-between gap-2">
      <span className="text-xs text-muted-foreground">{label}</span>
      {children ?? <span className="text-xs">{value}</span>}
    </div>
  );
}
