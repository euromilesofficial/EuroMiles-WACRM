import { useTemplates } from "@/hooks/use-wa-templates";
import {
  extractTemplateVariables,
  validateTemplateVariables,
} from "@/lib/marketing/variable-validation";
import { useEffect, useMemo, useRef, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import {
  Sparkles,
  Target,
  Users,
  FileText,
  Eye,
  CalendarClock,
  Send,
  Check,
  ChevronRight,
  ChevronLeft,
  Upload,
  Repeat,
  ShieldCheck,
  Image as ImageIcon,
  Rocket,
  Loader2,
  AlertTriangle,
  CheckCircle2,
  ExternalLink,
  Phone,
  Reply,
  Megaphone,
  MessageCircle,
  ShoppingCart,
  HeartHandshake,
  Package,
  X,
} from "lucide-react";
import { Dialog, DialogContent, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import { supabase } from "@/integrations/supabase/client";
import { useCurrentWorkspace } from "@/hooks/use-workspace";
import { useUpsertCampaign, useSegments, type CampaignRow } from "@/hooks/use-marketing";
import { useContactLists } from "@/hooks/use-marketing-extras";
import { enqueueCampaign } from "@/lib/marketing/marketing.functions";
import { cn } from "@/lib/utils";
import { useQuery } from "@tanstack/react-query";
import {
  evaluateCampaignReadiness,
  SECTION_LABEL,
  type ReadinessSection,
} from "@/lib/marketing/readiness";
import { createSingleFlight } from "@/lib/utils/single-flight";
import { useAudiencePreview } from "@/hooks/use-audience-preview";
import { INELIGIBILITY_REASON } from "@/lib/marketing/recipient-eligibility";
import { useZonedDateFormatter } from "@/hooks/use-timezone";
import {
  DateTimePicker,
  fromLocalDateTimeString,
  toLocalDateTimeString,
} from "@/shared/components";
import { SelectMenu } from "@/components/ui/select-menu";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Button } from "@/components/ui/button";
import { useTranslation } from "react-i18next";

/* eslint-disable @typescript-eslint/no-explicit-any */

const STEPS = [
  { id: "basics", label: "Basics", subtitle: "Name & campaign goal", icon: Sparkles },
  { id: "audience", label: "Audience", subtitle: "Recipients & targeting", icon: Users },
  { id: "message", label: "Message", subtitle: "Template & variables", icon: FileText },
  { id: "preview", label: "Preview", subtitle: "Live render check", icon: Eye },
  { id: "schedule", label: "Schedule", subtitle: "Timing & send rate", icon: CalendarClock },
  { id: "review", label: "Review", subtitle: "Readiness & launch", icon: Rocket },
] as const;

const GOALS = [
  {
    id: "awareness",
    label: "Awareness",
    desc: "Announce news or product updates",
    icon: Megaphone,
    tint: "bg-amber-500/12 text-amber-600 dark:text-amber-400",
  },
  {
    id: "engagement",
    label: "Engagement",
    desc: "Drive replies and conversations",
    icon: MessageCircle,
    tint: "bg-blue-500/12 text-blue-600 dark:text-blue-400",
  },
  {
    id: "conversion",
    label: "Conversion",
    desc: "Turn contacts into customers",
    icon: ShoppingCart,
    tint: "bg-emerald-500/12 text-emerald-600 dark:text-emerald-400",
  },
  {
    id: "retention",
    label: "Retention",
    desc: "Re-engage inactive customers",
    icon: HeartHandshake,
    tint: "bg-rose-500/12 text-rose-600 dark:text-rose-400",
  },
  {
    id: "transactional",
    label: "Transactional",
    desc: "Order, delivery, or booking updates",
    icon: Package,
    tint: "bg-violet-500/12 text-violet-600 dark:text-violet-400",
  },
] as const;

type FormState = {
  name: string;
  description: string;
  goal: string;
  segment_id: string;
  contact_list_id: string;
  template_id: string;
  message_body: string;
  media_url: string;
  variables: Record<string, string>;
  send_mode: "now" | "schedule";
  scheduled_at: string;
  is_recurring: boolean;
  recurrence_freq: "daily" | "weekly" | "monthly";
  recurrence_interval: number;
  throttle_per_minute: number;
  requires_approval: boolean;
  respect_opt_out: boolean;
};

const EMPTY: FormState = {
  name: "",
  description: "",
  goal: "",
  segment_id: "",
  contact_list_id: "",
  template_id: "",
  message_body: "",
  media_url: "",
  variables: {},
  send_mode: "now",
  scheduled_at: "",
  is_recurring: false,
  recurrence_freq: "weekly",
  recurrence_interval: 1,
  throttle_per_minute: 60,
  requires_approval: false,
  respect_opt_out: true,
};

/**
 * "Broadcast" is not a second data model — it is a Campaign of type
 * `broadcast` that never repeats. The wizard is the only editor for both, so
 * the distinction is carried as a mode rather than as a separate screen:
 * broadcast mode preselects the one-time type and removes the recurrence
 * choice, so "New Broadcast" cannot land the operator in a campaign that
 * quietly repeats.
 */
export type CampaignWizardMode = "campaign" | "broadcast";

export function CampaignWizard({
  open,
  onOpenChange,
  initial,
  mode = "campaign",
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  initial?: Partial<CampaignRow>;
  mode?: CampaignWizardMode;
}) {
  const { t: tx } = useTranslation("campaigns");
  const isBroadcast = mode === "broadcast";
  const formatZoned = useZonedDateFormatter();
  const { active } = useCurrentWorkspace();
  const upsert = useUpsertCampaign();
  const enqueue = useServerFn(enqueueCampaign);
  const { data: segments } = useSegments();
  const { data: lists } = useContactLists();
  const { data: templateList } = useTemplates(active?.id);
  // `listTemplates` resolves to `{ templates: [...] }`, not an array. Calling
  // `.filter` on the wrapper threw a TypeError while rendering the wizard, which
  // is why approved templates could never be picked for a campaign.
  const templates = useMemo(
    () =>
      (templateList?.templates ?? []).filter((t) => (t.status ?? "").toUpperCase() === "APPROVED"),
    [templateList],
  );

  const [step, setStep] = useState(0);
  const [saving, setSaving] = useState<"draft" | "launch" | null>(null);
  // Synchronous guard. `saving` only disables the buttons at the next render,
  // which is one tick too late to stop a double-click from enqueueing twice.
  const submitGuard = useRef(createSingleFlight());
  const [uploading, setUploading] = useState(false);
  const [form, setForm] = useState<FormState>(EMPTY);

  useEffect(() => {
    if (open) {
      setStep(0);
      setForm({
        ...EMPTY,
        name: initial?.name ?? "",
        description: (initial as any)?.description ?? "",
        goal: (initial as any)?.goal ?? "",
        segment_id: (initial as any)?.segment_id ?? "",
        contact_list_id: (initial as any)?.contact_list_id ?? "",
        template_id: (initial as any)?.template_id ?? "",
        message_body: initial?.message_body ?? "",
        media_url: (initial as any)?.media_url ?? "",
        variables: ((initial as any)?.template_variables as Record<string, string>) ?? {},
        throttle_per_minute: (initial as any)?.throttle_per_minute ?? 60,
        respect_opt_out: (initial as any)?.respect_opt_out ?? true,
        // A broadcast is one-time by definition; never inherit recurrence into it.
        is_recurring: isBroadcast ? false : ((initial as any)?.is_recurring ?? false),
      });
    }
  }, [open, initial, isBroadcast]);

  const patch = (p: Partial<FormState>) => setForm((f) => ({ ...f, ...p }));

  const selectedTemplate = templates?.find((t) => t.id === form.template_id);
  const detectedVars = extractTemplateVariables(selectedTemplate?.components).map((v) => v.token);
  const variableIssues = validateTemplateVariables(
    selectedTemplate?.components,
    form.variables,
  ).issues;

  const audienceLabel = useMemo(() => {
    if (form.contact_list_id) {
      const l = lists?.find((x) => x.id === form.contact_list_id);
      return l ? `List · ${l.name} (${l.member_count})` : "List";
    }
    if (form.segment_id) {
      const s = segments?.find((x) => x.id === form.segment_id);
      return s ? `Segment · ${s.name} (${s.member_count})` : "Segment";
    }
    return "All contacts in workspace";
  }, [form.contact_list_id, form.segment_id, lists, segments]);

  // The sender is whichever WhatsApp account issued the chosen template — the
  // operator never picks it separately, so readiness has to resolve it.
  const { data: senderAccounts } = useQuery({
    queryKey: ["campaign-wizard-senders", active?.id],
    enabled: !!active?.id && open,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("channel_accounts")
        .select("id, status, display_name, workspace_id")
        .eq("workspace_id", active!.id);
      if (error) throw error;
      return (data ?? []) as Array<{
        id: string;
        status: string | null;
        display_name: string | null;
        workspace_id: string;
      }>;
    },
  });

  const sender = useMemo(() => {
    const accountId = (selectedTemplate as any)?.channel_account_id as string | undefined;
    if (!accountId) return null;
    const row = senderAccounts?.find((a) => a.id === accountId);
    return row
      ? {
          id: row.id,
          status: row.status,
          workspaceId: row.workspace_id,
          displayName: row.display_name,
        }
      : null;
  }, [selectedTemplate, senderAccounts]);

  // Counted against the same partition rule the enqueue path uses, so the
  // number the operator approves is the number that gets queued.
  const { data: audience, isLoading: audienceLoading } = useAudiencePreview(
    {
      workspaceId: active?.id,
      segmentId: form.segment_id || null,
      contactListId: form.contact_list_id || null,
      respectOptOut: form.respect_opt_out,
    },
    open,
  );

  /**
   * One canonical verdict, shared with the server. The Review step renders it,
   * Schedule and Launch are gated on it, and `enqueueCampaign` re-derives the
   * same thing from the database so a bypassed UI changes nothing.
   */
  const readiness = useMemo(
    () =>
      evaluateCampaignReadiness({
        channel: "whatsapp",
        workspaceId: active?.id ?? null,
        template: selectedTemplate
          ? {
              id: selectedTemplate.id,
              name: selectedTemplate.name,
              language: (selectedTemplate as any).language ?? null,
              status: selectedTemplate.status ?? null,
              components: (selectedTemplate as any).components,
              channel_account_id: (selectedTemplate as any).channel_account_id ?? null,
            }
          : null,
        sender,
        variables: form.variables,
        mediaUrl: form.media_url,
        audienceSelected: true,
        // Undefined while the count is still loading: an uncounted audience
        // must not be reported as an empty one.
        eligibleRecipients: audience ? audience.eligible : null,
        scheduleMode: form.send_mode,
        scheduledAt: form.scheduled_at ? new Date(form.scheduled_at).toISOString() : null,
      }),
    [
      active?.id,
      selectedTemplate,
      sender,
      form.variables,
      form.media_url,
      form.send_mode,
      form.scheduled_at,
      audience,
    ],
  );

  const issuesFor = (section: ReadinessSection) =>
    readiness.issues.filter((i) => i.section === section);

  const canNext = (() => {
    if (step === 0) return form.name.trim().length > 1 && !!form.goal;
    if (step === 2) return !!selectedTemplate && variableIssues.length === 0;
    if (step === 4) return issuesFor("schedule").length === 0;
    return true;
  })();

  const buildPayload = (status: "draft" | "scheduled" | "running"): Partial<CampaignRow> => {
    const scheduled_at =
      form.send_mode === "schedule" && form.scheduled_at
        ? new Date(form.scheduled_at).toISOString()
        : null;
    return {
      name: form.name.trim(),
      description: form.description.trim() || null,
      message_body: form.message_body,
      segment_id: form.segment_id || null,
      template_id: form.template_id || null,
      template_variables: form.variables as any,
      media_url: form.media_url || null,
      scheduled_at,
      throttle_per_minute: form.throttle_per_minute,
      respect_opt_out: form.respect_opt_out,
      status,
      type: isBroadcast ? "broadcast" : "campaign",
      channel: "whatsapp",
      // custom fields
      goal: form.goal,
      contact_list_id: form.contact_list_id || null,
      is_recurring: isBroadcast ? false : form.is_recurring,
      recurrence_rule:
        !isBroadcast && form.is_recurring
          ? { freq: form.recurrence_freq, interval: form.recurrence_interval }
          : null,
      approval_status: form.requires_approval ? "pending" : "not_required",
    } as any;
  };

  async function handleUpload(file: File) {
    if (!active) return;
    setUploading(true);
    try {
      const key = `${active.id}/${crypto.randomUUID()}-${file.name}`;
      const { error } = await supabase.storage.from("campaign-media").upload(key, file, {
        cacheControl: "3600",
        upsert: false,
      });
      if (error) throw error;
      const { data: signed, error: signedError } = await supabase.storage
        .from("campaign-media")
        .createSignedUrl(key, 60 * 60 * 24 * 7);
      if (signedError) throw signedError;
      if (!signed?.signedUrl) throw new Error("Could not create a media preview URL.");
      patch({ media_url: signed.signedUrl });
      toast.success(tx("campaignWizard.toastMediaUploaded"));
    } catch (e: any) {
      toast.error(e.message ?? "Upload failed");
    } finally {
      setUploading(false);
    }
  }

  async function saveDraft() {
    // A draft is always allowed to save — readiness gates launching, not
    // keeping your work — but it must still not save twice.
    await submitGuard.current.run(async () => {
      setSaving("draft");
      try {
        await upsert.mutateAsync({ id: (initial as any)?.id, ...buildPayload("draft") });
        toast.success(tx("campaignWizard.toastSavedAsDraft"));
        onOpenChange(false);
      } catch (e: any) {
        toast.error(e.message ?? "Failed to save");
      } finally {
        // Released in `finally` so a failed save can be retried at once.
        setSaving(null);
      }
    });
  }

  async function launch() {
    if (!readiness.ready) {
      toast.error(
        isBroadcast
          ? tx("campaignWizard.toastThisBroadcastIsNotReady", {
              defaultValue: "This broadcast is not ready to send",
            })
          : tx("campaignWizard.toastThisCampaignIsNotReady"),
        {
          description: readiness.summary,
        },
      );
      return;
    }
    await submitGuard.current.run(async () => {
      setSaving("launch");
      try {
        const saved = await upsert.mutateAsync({
          id: (initial as any)?.id,
          ...buildPayload("draft"),
        });
        if (form.requires_approval) {
          toast.success(tx("campaignWizard.toastSubmittedForApproval"));
        } else {
          // The server re-runs readiness inside `enqueueCampaign`, so this is
          // the request that actually decides whether the campaign launches.
          await enqueue({ data: { campaignId: saved.id } });
          toast.success(
            form.send_mode === "schedule"
              ? isBroadcast
                ? "Broadcast scheduled"
                : "Campaign scheduled"
              : isBroadcast
                ? "Broadcast launched — dispatching now"
                : "Campaign launched — dispatching now",
          );
        }
        onOpenChange(false);
      } catch (e: any) {
        toast.error(e.message ?? "Failed to launch");
      } finally {
        setSaving(null);
      }
    });
  }

  const rendered = useMemo(() => {
    let out = form.message_body;
    for (const [k, v] of Object.entries(form.variables))
      out = out.replaceAll(`{{${k}}}`, v || `{{${k}}}`);
    return out || "Your message will appear here";
  }, [form.message_body, form.variables]);

  // The selected template's footer and buttons so the preview shows the whole
  // message, not just the body. (Static buttons render from the approved
  // template at send time; they are display-only here.)
  const templateExtras = useMemo(() => {
    const components = (selectedTemplate as { components?: unknown })?.components;
    if (!Array.isArray(components))
      return { footer: "", buttons: [] as Array<{ kind: string; label: string }> };
    const footer = String(
      (components.find((c) => String(c?.type).toUpperCase() === "FOOTER") as { text?: string })
        ?.text ?? "",
    );
    const btnComp = components.find((c) => String(c?.type).toUpperCase() === "BUTTONS") as
      | {
          buttons?: Array<{ type?: string; text?: string; url?: string }>;
        }
      | undefined;
    const buttons = Array.isArray(btnComp?.buttons)
      ? btnComp.buttons
          .map((b) => {
            const kind = String(b?.type ?? "").toUpperCase();
            return { kind, label: String(b?.text ?? (kind === "URL" ? b?.url : "") ?? "") };
          })
          .filter((b) => b.label)
      : [];
    return { footer, buttons };
  }, [selectedTemplate]);

  const isEditing = Boolean((initial as any)?.id);
  const steps = useMemo(
    () =>
      STEPS.map((s) =>
        s.id === "basics"
          ? { ...s, subtitle: isBroadcast ? "Name & broadcast goal" : "Name & campaign goal" }
          : s,
      ),
    [isBroadcast],
  );
  const ActiveStepIcon = steps[step].icon;
  const progressPct = Math.round(((step + 1) / steps.length) * 100);

  const stepSubtitle = (id: (typeof STEPS)[number]["id"], fallback: string, isDone: boolean) => {
    if (!isDone) {
      if (id === "review" && readiness.ready) return "Ready to launch";
      return fallback;
    }
    if (id === "basics") {
      const g = GOALS.find((x) => x.id === form.goal)?.label;
      return g || form.name.trim() || fallback;
    }
    if (id === "audience") {
      return audience ? `${audience.eligible.toLocaleString()} eligible` : audienceLabel;
    }
    if (id === "message") return selectedTemplate?.name || fallback;
    if (id === "preview") return "Preview verified";
    if (id === "schedule")
      return form.send_mode === "schedule" ? "Scheduled send" : "Send immediately";
    return fallback;
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-5xl max-h-[calc(100dvh-2rem)] !p-0 sm:!p-0 gap-0 overflow-hidden">
        <DialogTitle className="sr-only">
          {isEditing
            ? isBroadcast
              ? "Edit broadcast"
              : "Edit campaign"
            : isBroadcast
              ? "Create a broadcast"
              : "Create a campaign"}
        </DialogTitle>
        <DialogDescription className="sr-only">
          {tx("campaignWizard.chooseTheAudienceTemplatePreview")}
        </DialogDescription>
        <div className="grid md:grid-cols-[268px_1fr] h-[min(700px,calc(100dvh-2rem))] min-h-0">
          {/* Rail */}
          <aside className="hidden md:flex flex-col p-5 overflow-y-auto border-r border-[var(--hairline)] bg-[var(--bg-layer-2)]">
            <div className="flex items-center gap-3 mb-5">
              <div className="w-9 h-9 rounded-full bg-[var(--brand-soft)] text-primary ring-1 ring-[var(--brand-border)] grid place-items-center shrink-0">
                <Sparkles className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <div className="text-base font-semibold leading-tight truncate">
                  {isEditing
                    ? isBroadcast
                      ? "Edit Broadcast"
                      : "Edit Campaign"
                    : isBroadcast
                      ? "New Broadcast"
                      : "New Campaign"}
                </div>
                <div className="text-xs text-muted-foreground mt-0.5 truncate">
                  {isBroadcast ? "One-time WhatsApp broadcast" : "Campaign wizard"}
                </div>
              </div>
            </div>

            <div className="mb-4 px-1">
              <div className="flex items-center justify-between text-[11.5px] font-medium text-muted-foreground mb-1.5">
                <span>
                  {tx("campaignWizard.step")} {step + 1}{" "}
                  {tx("campaignWizard.of", { length: steps.length })}
                </span>
                <span className="tabular-nums text-foreground font-semibold">{progressPct}%</span>
              </div>
              <div className="h-1.5 w-full rounded-full bg-[var(--bg-recessed)] bg-card border overflow-hidden">
                <div
                  className="h-full rounded-full bg-primary transition-all duration-300 ease-[cubic-bezier(0.22,1,0.36,1)]"
                  style={{ width: `${progressPct}%` }}
                />
              </div>
            </div>

            <nav
              aria-label={isBroadcast ? "Broadcast steps" : "Campaign steps"}
              className="flex flex-col gap-1"
            >
              {steps.map((s, i) => {
                const done = i < step;
                const active = i === step;
                const reachable = i <= step;
                const sub = stepSubtitle(s.id, s.subtitle, done);
                return (
                  <button
                    key={s.id}
                    type="button"
                    aria-current={active ? "step" : undefined}
                    onClick={() => (reachable ? setStep(i) : null)}
                    disabled={!reachable}
                    className={cn(
                      "group relative w-full flex items-start gap-3 rounded-control border-2 px-3 py-2.5 text-left transition-colors duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/35",
                      active
                        ? "border-primary bg-[var(--bg-layer-1)] text-foreground dark:bg-[var(--sidebar-accent)]"
                        : "border-transparent",
                      !active &&
                        done &&
                        "text-foreground hover:bg-[var(--bg-row-hover)] cursor-pointer",
                      !active && !done && "text-muted-foreground/80 cursor-not-allowed",
                    )}
                  >
                    {i < steps.length - 1 && (
                      <span
                        aria-hidden
                        className={cn(
                          "pointer-events-none absolute left-[27px] top-[42px] -bottom-[14px] w-[1.5px] rounded-full transition-colors",
                          done ? "bg-primary/40" : "bg-border/80",
                        )}
                      />
                    )}
                    <div
                      className={cn(
                        "relative z-10 w-7 h-7 rounded-full grid place-items-center text-xs font-semibold transition-colors shrink-0",
                        active && "bg-primary text-primary-foreground",
                        !active &&
                          done &&
                          "bg-[var(--brand-soft)] text-primary ring-1 ring-[var(--brand-border)]",
                        !active &&
                          !done &&
                          "bg-[var(--bg-layer-1)] text-muted-foreground border border-[var(--control-border)]",
                      )}
                    >
                      {done ? (
                        <Check className="w-3.5 h-3.5 stroke-[2.5]" />
                      ) : (
                        <span className="tabular-nums">{i + 1}</span>
                      )}
                    </div>
                    <div className="min-w-0 flex-1 pt-0.5">
                      <div
                        className={cn(
                          "text-[13.5px] leading-tight truncate",
                          active || done ? "font-semibold text-foreground" : "font-medium",
                        )}
                      >
                        {s.label}
                      </div>
                      <div
                        className={cn(
                          "text-[11.5px] leading-tight mt-0.5 truncate",
                          active ? "text-primary font-medium" : "text-muted-foreground",
                        )}
                      >
                        {sub}
                      </div>
                    </div>
                    {active && (
                      <ChevronRight className="w-3.5 h-3.5 text-primary shrink-0 self-center" />
                    )}
                  </button>
                );
              })}
            </nav>

            <div className="mt-auto pt-5 text-xs text-muted-foreground leading-relaxed">
              {tx("campaignWizard.useSaveDraftToKeep")}
            </div>
          </aside>

          {/* Body */}
          <div className="flex flex-col min-h-0 min-w-0">
            <header className="shrink-0 flex flex-col gap-3 px-6 py-4 pr-14 border-b border-[var(--hairline)]">
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 rounded-full bg-[var(--brand-soft)] text-primary ring-1 ring-[var(--brand-border)] grid place-items-center shrink-0">
                  <ActiveStepIcon className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <div className="text-xs text-muted-foreground">
                    {tx("campaignWizard.step")} {step + 1}{" "}
                    {tx("campaignWizard.of", { length: steps.length })}
                  </div>
                  <div className="flex items-baseline gap-2 min-w-0">
                    <div className="text-lg font-semibold leading-tight truncate">
                      {steps[step].label}
                    </div>
                    <span className="hidden sm:inline text-xs text-muted-foreground truncate">
                      — {steps[step].subtitle}
                    </span>
                  </div>
                </div>
              </div>
              <div className="flex md:hidden items-center gap-1.5 overflow-x-auto pb-0.5">
                {steps.map((s, i) => {
                  const done = i < step;
                  const active = i === step;
                  return (
                    <button
                      key={s.id}
                      type="button"
                      onClick={() => (i <= step ? setStep(i) : null)}
                      disabled={i > step}
                      className={cn(
                        "inline-flex items-center gap-1.5 h-7 px-2.5 rounded-full text-xs font-medium shrink-0 transition-colors",
                        active && "bg-primary text-primary-foreground",
                        !active && done && "bg-[var(--brand-soft)] text-primary",
                        !active && !done && "bg-[var(--bg-layer-2)] text-muted-foreground",
                      )}
                    >
                      {done ? (
                        <Check className="w-3 h-3 stroke-[2.5]" />
                      ) : (
                        <span className="tabular-nums">{i + 1}</span>
                      )}
                      <span>{s.label}</span>
                    </button>
                  );
                })}
              </div>
            </header>

            <div
              className="flex-1 min-h-0 overflow-y-auto p-6 animate-in fade-in slide-in-from-bottom-2 duration-300"
              key={step}
            >
              {step === 0 && (
                <div className="space-y-5 max-w-2xl">
                  <Field
                    label={
                      isBroadcast
                        ? tx("campaignWizard.broadcastName", { defaultValue: "Broadcast name" })
                        : tx("campaignWizard.campaignName")
                    }
                    required
                  >
                    <Input
                      className="w-full"
                      placeholder={tx("campaignWizard.eGBlackFridayEarly")}
                      value={form.name}
                      onChange={(e) => patch({ name: e.target.value })}
                      autoFocus
                    />
                  </Field>
                  <Field
                    label={tx("campaignWizard.description")}
                    hint={tx("campaignWizard.optionalVisibleOnlyToYour")}
                  >
                    <Textarea
                      className="w-full min-h-[80px]"
                      placeholder={
                        isBroadcast
                          ? tx("campaignWizard.whatIsThisBroadcastAbout", {
                              defaultValue: "What is this broadcast about?",
                            })
                          : tx("campaignWizard.whatIsThisCampaignAbout")
                      }
                      value={form.description}
                      onChange={(e) => patch({ description: e.target.value })}
                    />
                  </Field>
                  <Field
                    label={
                      isBroadcast
                        ? tx("campaignWizard.broadcastGoal", { defaultValue: "Broadcast goal" })
                        : tx("campaignWizard.campaignGoal")
                    }
                    required
                  >
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      {GOALS.map((g) => {
                        const GoalIcon = g.icon;
                        const isSelected = form.goal === g.id;
                        return (
                          <button
                            key={g.id}
                            type="button"
                            onClick={() => patch({ goal: g.id })}
                            className={cn(
                              "text-left p-3.5 rounded-control border-2 transition-colors flex items-start gap-3 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/35",
                              isSelected
                                ? "border-primary bg-primary/5"
                                : "border-border hover:border-primary/40 hover:bg-muted/40",
                            )}
                          >
                            <div
                              className={cn(
                                "h-9 w-9 rounded-full grid place-items-center shrink-0",
                                g.tint,
                              )}
                            >
                              <GoalIcon className="w-4 h-4" />
                            </div>
                            <div className="min-w-0">
                              <div className="text-base font-semibold flex items-center gap-1.5">
                                {g.label}
                                {isSelected && <Check className="w-3.5 h-3.5 text-primary" />}
                              </div>
                              <div className="text-xs text-muted-foreground mt-0.5 leading-snug">
                                {g.desc}
                              </div>
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </Field>
                </div>
              )}

              {step === 1 && (
                <div className="space-y-4 max-w-2xl">
                  <div className="rounded-control border border-[var(--hairline)] bg-[var(--bg-layer-2)] p-4 flex items-start gap-3">
                    <Target className="w-4 h-4 text-primary mt-0.5" />
                    <div className="text-base">
                      <div className="font-medium">{tx("campaignWizard.reach")}</div>
                      <div className="text-muted-foreground">
                        {tx("campaignWizard.contactsWhoOptedOutWill", { audienceLabel })}
                      </div>
                    </div>
                  </div>

                  <Field label={tx("campaignWizard.contactList")}>
                    <SelectMenu
                      className="w-full text-base"
                      value={form.contact_list_id}
                      onChange={(e) => patch({ contact_list_id: e.target.value, segment_id: "" })}
                    >
                      <option value="">{tx("campaignWizard.none")}</option>
                      {(lists ?? []).map((l) => (
                        <option key={l.id} value={l.id}>
                          {l.name} · {l.member_count.toLocaleString()}{" "}
                          {tx("campaignWizard.members")}
                        </option>
                      ))}
                    </SelectMenu>
                  </Field>

                  <Field
                    label={tx("campaignWizard.segment")}
                    hint={tx("campaignWizard.dynamicAudienceByTagStatus")}
                  >
                    <SelectMenu
                      className="w-full text-base"
                      value={form.segment_id}
                      onChange={(e) => patch({ segment_id: e.target.value, contact_list_id: "" })}
                    >
                      <option value="">{tx("campaignWizard.none")}</option>
                      {(segments ?? []).map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.name} · {s.member_count.toLocaleString()}{" "}
                          {tx("campaignWizard.members")}
                        </option>
                      ))}
                    </SelectMenu>
                  </Field>

                  <div className="flex items-center gap-2 text-base text-muted-foreground">
                    <Checkbox
                      id="respect-opt-out"
                      checked={form.respect_opt_out}
                      onCheckedChange={(v) => patch({ respect_opt_out: v === true })}
                    />
                    <Label htmlFor="respect-opt-out" className="font-normal text-muted-foreground">
                      {tx("campaignWizard.respectOptOutsRecommended")}
                    </Label>
                  </div>
                </div>
              )}

              {step === 2 && (
                <div className="space-y-4 max-w-2xl">
                  <Field
                    label={tx("campaignWizard.startFromTemplate")}
                    hint={tx("campaignWizard.optionalPreFillMessageAnd")}
                  >
                    <SelectMenu
                      className="w-full text-base"
                      value={form.template_id}
                      onChange={(e) => {
                        const t = templates?.find((x) => x.id === e.target.value);
                        patch({
                          template_id: e.target.value,
                          message_body: String(
                            t?.components.find((c) => c.type === "BODY")?.text ?? "",
                          ),
                          variables: {},
                        });
                      }}
                    >
                      <option value="">{tx("campaignWizard.blank")}</option>
                      {(templates ?? []).map((t) => (
                        <option key={t.id} value={t.id}>
                          {t.name} {t.category ? `· ${t.category}` : ""}
                        </option>
                      ))}
                    </SelectMenu>
                  </Field>

                  <Field
                    label={tx("campaignWizard.messageBody")}
                    required
                    hint="Use {{first_name}}, {{company}},  for personalization"
                  >
                    <Textarea
                      className="w-full min-h-[160px] font-mono"
                      placeholder="Hi {{first_name}}, we thought you'd love our new collection"
                      value={form.message_body}
                      readOnly
                    />
                    <div className="flex items-center justify-between mt-1">
                      <div className="text-xs text-muted-foreground">
                        {tx("campaignWizard.chars", { length: form.message_body.length })}
                      </div>
                    </div>
                  </Field>

                  {detectedVars.length > 0 && (
                    <Field
                      label={tx("campaignWizard.templateVariables")}
                      hint={
                        isBroadcast
                          ? tx("campaignWizard.requiredValuesForThisBroadcast", {
                              defaultValue: "Required values for this broadcast",
                            })
                          : tx("campaignWizard.requiredValuesForThisCampaign")
                      }
                    >
                      <div className="grid grid-cols-2 gap-2">
                        {detectedVars.map((v) => (
                          <div key={v} className="flex items-center gap-2">
                            <code className="text-xs px-2 py-1 rounded bg-muted whitespace-nowrap">
                              {`{{${v}}}`}
                            </code>
                            <Input
                              className="flex-1"
                              placeholder={tx("campaignWizard.defaultValue")}
                              value={form.variables[v] ?? ""}
                              onChange={(e) =>
                                patch({
                                  variables: { ...form.variables, [v]: e.target.value },
                                })
                              }
                            />
                          </div>
                        ))}
                      </div>
                    </Field>
                  )}

                  <Field
                    label={tx("campaignWizard.media")}
                    hint={tx("campaignWizard.optionalImageVideoOrDocument")}
                  >
                    <div className="flex gap-2 items-center">
                      <Button
                        asChild
                        variant="light"
                        className="h-10 rounded-full px-4 shrink-0 text-[13px] font-medium"
                      >
                        <label className="cursor-pointer">
                          {uploading ? (
                            <Loader2 className="w-4 h-4 animate-spin" />
                          ) : (
                            <Upload className="w-4 h-4" />
                          )}
                          {tx("campaignWizard.upload")}
                          <input
                            type="file"
                            className="hidden"
                            accept="image/*,video/*,application/pdf"
                            onChange={(e) => {
                              const f = e.target.files?.[0];
                              e.target.value = "";
                              if (f) handleUpload(f);
                            }}
                          />
                        </label>
                      </Button>
                      <Input
                        className="flex-1 h-10"
                        placeholder={tx("campaignWizard.orPasteAUrl")}
                        value={form.media_url}
                        onChange={(e) => patch({ media_url: e.target.value })}
                      />
                      {form.media_url && (
                        <Button
                          type="button"
                          size="iconSM"
                          variant="ghost"
                          aria-label="Clear media URL"
                          onClick={() => patch({ media_url: "" })}
                          className="text-muted-foreground shrink-0 rounded-full"
                        >
                          <X className="w-4 h-4" />
                        </Button>
                      )}
                    </div>
                  </Field>
                </div>
              )}

              {step === 3 && (
                <div className="grid md:grid-cols-2 gap-6 max-w-3xl">
                  <div>
                    <div className="text-base font-medium mb-3">
                      {tx("campaignWizard.livePreview")}
                    </div>
                    <div className="rounded-control bg-[#e5ddd5] dark:bg-muted p-4 shadow-inner min-h-[320px] relative overflow-hidden">
                      <div className="absolute inset-0 opacity-30 pointer-events-none bg-[radial-gradient(circle_at_1px_1px,rgba(0,0,0,0.15)_1px,transparent_0)] [background-size:14px_14px]" />
                      <div className="relative max-w-[85%] ml-auto animate-in slide-in-from-bottom-2 duration-300">
                        <div className="bg-[#d9fdd3] dark:bg-primary/20 rounded-control rounded-tr-sm px-3 py-2 shadow-sm">
                          {form.media_url && (
                            <div className="mb-2 rounded-control overflow-hidden bg-black/5">
                              {/\.(mp4|mov|webm)(\?|#|$)/i.test(form.media_url) ? (
                                <video src={form.media_url} className="w-full h-40 object-cover" />
                              ) : (
                                <img
                                  src={form.media_url}
                                  alt={tx("campaignWizard.preview")}
                                  className="w-full h-40 object-cover"
                                  onError={(e) =>
                                    ((e.target as HTMLImageElement).style.display = "none")
                                  }
                                />
                              )}
                            </div>
                          )}
                          <div className="text-base whitespace-pre-wrap break-words text-foreground">
                            {rendered}
                          </div>
                          {templateExtras.footer && (
                            <div className="text-xs text-muted-foreground mt-1 break-words">
                              {templateExtras.footer}
                            </div>
                          )}
                          <div className="text-xs text-muted-foreground text-right mt-1">
                            {formatZoned(new Date(), {
                              hour: "2-digit",
                              minute: "2-digit",
                            })}{" "}
                            ✓✓
                          </div>
                        </div>
                        {templateExtras.buttons.length > 0 && (
                          <div className="mt-1 space-y-1">
                            {templateExtras.buttons.map((b, i) => (
                              <div
                                key={`${b.label}-${i}`}
                                className="bg-[#d9fdd3] dark:bg-primary/20 rounded-control px-3 py-2 shadow-sm flex items-center justify-center gap-1.5 text-base font-medium text-sky-700 dark:text-primary"
                              >
                                {b.kind === "URL" ? (
                                  <ExternalLink className="w-3.5 h-3.5 shrink-0" />
                                ) : b.kind === "PHONE_NUMBER" ? (
                                  <Phone className="w-3.5 h-3.5 shrink-0" />
                                ) : (
                                  <Reply className="w-3.5 h-3.5 shrink-0" />
                                )}
                                <span className="truncate">{b.label}</span>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                  <div className="space-y-3">
                    <div className="text-base font-semibold">{tx("campaignWizard.summary")}</div>
                    <SummaryRow
                      icon={<Target className="w-4 h-4" />}
                      label={tx("campaignWizard.goal")}
                      value={GOALS.find((g) => g.id === form.goal)?.label ?? "—"}
                    />
                    <SummaryRow
                      icon={<Users className="w-4 h-4" />}
                      label={tx("campaignWizard.audience")}
                      value={audienceLabel}
                    />
                    <SummaryRow
                      icon={<ImageIcon className="w-4 h-4" />}
                      label={tx("campaignWizard.media")}
                      value={form.media_url ? "Attached" : "None"}
                    />
                    <SummaryRow
                      icon={<FileText className="w-4 h-4" />}
                      label={tx("campaignWizard.variables")}
                      value={detectedVars.length ? detectedVars.join(", ") : "None"}
                    />
                  </div>
                </div>
              )}

              {step === 4 && (
                <div className="space-y-5 max-w-2xl">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <ChoiceCard
                      icon={<Send className="w-4 h-4" />}
                      active={form.send_mode === "now"}
                      onClick={() => patch({ send_mode: "now" })}
                      title={tx("campaignWizard.sendImmediately")}
                      desc="Dispatch as soon as you launch"
                    />
                    <ChoiceCard
                      icon={<CalendarClock className="w-4 h-4" />}
                      active={form.send_mode === "schedule"}
                      onClick={() => patch({ send_mode: "schedule" })}
                      title={tx("campaignWizard.scheduleForLater")}
                      desc="Pick a date and time"
                    />
                  </div>

                  {form.send_mode === "schedule" && (
                    <Field label={tx("campaignWizard.sendAt")} required>
                      <DateTimePicker
                        value={fromLocalDateTimeString(form.scheduled_at)}
                        onChange={(d) => patch({ scheduled_at: toLocalDateTimeString(d) })}
                      />
                    </Field>
                  )}

                  {isBroadcast ? (
                    <div className="rounded-control border border-border p-4 flex items-center gap-2 text-base text-muted-foreground">
                      <Repeat className="w-4 h-4" />
                      {tx("campaignWizard.aBroadcastSendsOnceUse")}
                    </div>
                  ) : (
                    <div className="rounded-control border border-border p-4 space-y-3">
                      <div className="flex items-center justify-between gap-3">
                        <div className="flex items-center gap-2">
                          <Repeat className="w-4 h-4 text-primary" />
                          <div>
                            <div className="text-base font-semibold">
                              {tx("campaignWizard.recurringCampaign")}
                            </div>
                            <div className="text-xs text-muted-foreground">
                              {tx("campaignWizard.automaticallyReRunOnA")}
                            </div>
                          </div>
                        </div>
                        <Checkbox
                          checked={form.is_recurring}
                          onCheckedChange={(v) => patch({ is_recurring: v === true })}
                        />
                      </div>
                      {form.is_recurring && (
                        <div className="flex items-center gap-2 pt-1">
                          <span className="text-base text-muted-foreground">
                            {tx("campaignWizard.every")}
                          </span>
                          <Input
                            type="number"
                            min={1}
                            className="w-20 h-9 px-3"
                            value={form.recurrence_interval}
                            onChange={(e) => patch({ recurrence_interval: Number(e.target.value) })}
                          />
                          <SelectMenu
                            className="text-base"
                            value={form.recurrence_freq}
                            onChange={(e) => patch({ recurrence_freq: e.target.value as any })}
                          >
                            <option value="daily">{tx("campaignWizard.dayS")}</option>
                            <option value="weekly">{tx("campaignWizard.weekS")}</option>
                            <option value="monthly">{tx("campaignWizard.monthS")}</option>
                          </SelectMenu>
                        </div>
                      )}
                    </div>
                  )}

                  <Field
                    label={tx("campaignWizard.throttle")}
                    hint={tx("campaignWizard.messagesPerMinuteKeepsDeliverability")}
                  >
                    <Input
                      type="number"
                      min={1}
                      max={600}
                      className="w-full"
                      value={form.throttle_per_minute}
                      onChange={(e) => patch({ throttle_per_minute: Number(e.target.value) })}
                    />
                  </Field>

                  <div className="flex items-center gap-3 rounded-control border border-border p-4">
                    <ShieldCheck className="w-4 h-4 text-primary" />
                    <div className="flex-1">
                      <div className="text-base font-semibold">
                        {tx("campaignWizard.requireApprovalBeforeSending")}
                      </div>
                      <div className="text-xs text-muted-foreground">
                        {isBroadcast
                          ? tx("campaignWizard.aTeammateMustApproveThisBroadcast", {
                              defaultValue:
                                "A teammate must approve this broadcast before dispatch",
                            })
                          : tx("campaignWizard.aTeammateMustApproveThis")}
                      </div>
                    </div>
                    <Checkbox
                      checked={form.requires_approval}
                      onCheckedChange={(v) => patch({ requires_approval: v === true })}
                    />
                  </div>
                </div>
              )}

              {step === 5 && (
                <div className="max-w-2xl space-y-4">
                  <div className="rounded-control border border-border overflow-hidden">
                    <div
                      className={cn(
                        "p-5",
                        readiness.ready
                          ? "bg-gradient-to-br from-primary/10 to-accent/5"
                          : "bg-destructive/5",
                      )}
                    >
                      <div className="text-xs text-muted-foreground flex items-center gap-1.5">
                        {readiness.ready ? (
                          <>
                            <CheckCircle2 className="w-3.5 h-3.5 text-success" />
                            {tx("campaignWizard.readyTo")}{" "}
                            {form.send_mode === "schedule" ? "schedule" : "launch"}
                          </>
                        ) : (
                          <>
                            <AlertTriangle className="w-3.5 h-3.5 text-destructive" />
                            {tx("campaignWizard.notReadyItem", { length: readiness.issues.length })}
                            {readiness.issues.length === 1 ? "" : "s"} {tx("campaignWizard.toFix")}
                          </>
                        )}
                      </div>
                      <div className="text-xl font-semibold mt-1">
                        {form.name || (isBroadcast ? "Untitled broadcast" : "Untitled campaign")}
                      </div>
                      {form.description && (
                        <div className="text-base text-muted-foreground mt-1">{form.description}</div>
                      )}
                    </div>
                    <div className="p-5 grid grid-cols-2 gap-x-6 gap-y-3 text-base">
                      <ReviewRow k="Type" v={isBroadcast ? "Broadcast (one-time)" : "Campaign"} />
                      <ReviewRow k="Channel" v="WhatsApp" />
                      <ReviewRow
                        k="Sender"
                        v={
                          sender
                            ? `${sender.displayName ?? "WhatsApp account"} · ${sender.status ?? "unknown"}`
                            : "Not resolved"
                        }
                        bad={issuesFor("sender").length > 0}
                      />
                      <ReviewRow
                        k="Template"
                        v={
                          selectedTemplate
                            ? `${selectedTemplate.name} · ${selectedTemplate.status ?? "—"}`
                            : "None selected"
                        }
                        bad={issuesFor("template").length > 0}
                      />
                      <ReviewRow
                        k="Template language"
                        v={(selectedTemplate as any)?.language || "—"}
                        bad={issuesFor("template").length > 0}
                      />
                      <ReviewRow
                        k="Variables"
                        v={
                          detectedVars.length === 0
                            ? "None required"
                            : issuesFor("variables").length === 0
                              ? `${detectedVars.length} mapped`
                              : `${issuesFor("variables").length} of ${detectedVars.length} unmapped`
                        }
                        bad={issuesFor("variables").length > 0}
                      />
                      <ReviewRow k="Goal" v={GOALS.find((g) => g.id === form.goal)?.label ?? "—"} />
                      <ReviewRow
                        k="Audience"
                        v={audienceLabel}
                        bad={issuesFor("audience").length > 0}
                      />
                      <ReviewRow
                        k="Eligible recipients"
                        v={
                          audienceLoading
                            ? "Counting"
                            : `${(audience?.eligible ?? 0).toLocaleString()}${audience?.partial ? "+" : ""}`
                        }
                        bad={!audienceLoading && (audience?.eligible ?? 0) === 0}
                      />
                      <ReviewRow
                        k="Skipped recipients"
                        v={
                          audienceLoading
                            ? "Counting"
                            : audience && audience.skipped > 0
                              ? `${audience.skipped.toLocaleString()} · ${audience.reasons
                                  .map(
                                    (r) =>
                                      `${r.count} ${INELIGIBILITY_REASON[r.reason].toLowerCase()}`,
                                  )
                                  .join(", ")}`
                              : "0"
                        }
                      />
                      <ReviewRow
                        k="Schedule"
                        v={
                          form.send_mode === "now"
                            ? "Immediately"
                            : form.scheduled_at
                              ? formatZoned(new Date(form.scheduled_at), {
                                  dateStyle: "medium",
                                  timeStyle: "short",
                                })
                              : "Not set"
                        }
                        bad={issuesFor("schedule").length > 0}
                      />
                      {!isBroadcast && (
                        <ReviewRow
                          k="Recurring"
                          v={
                            form.is_recurring
                              ? `Every ${form.recurrence_interval} ${form.recurrence_freq}`
                              : "No"
                          }
                        />
                      )}
                      <ReviewRow k="Throttle" v={`${form.throttle_per_minute}/min`} />
                      <ReviewRow
                        k="Approval"
                        v={form.requires_approval ? "Required" : "Not required"}
                      />
                    </div>
                  </div>

                  {!readiness.ready && (
                    <div
                      role="alert"
                      className="rounded-control border border-destructive/40 bg-destructive/5 p-4 space-y-2"
                    >
                      <div className="text-base font-medium text-destructive flex items-center gap-1.5">
                        <AlertTriangle className="w-4 h-4" />
                        {tx("campaignWizard.fixTheseBeforeSchedulingOr")}
                      </div>
                      <ul className="space-y-1.5">
                        {readiness.issues.map((issue, i) => (
                          <li
                            key={`${issue.section}-${i}`}
                            className="text-xs text-muted-foreground"
                          >
                            <span className="font-medium text-foreground">
                              {SECTION_LABEL[issue.section]}
                            </span>
                            {" — "}
                            {issue.message}
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Footer */}
            <footer className="shrink-0 flex flex-wrap gap-2 items-center justify-between px-6 py-4 border-t border-border bg-muted/20">
              <Button
                type="button"
                size="sm"
                variant="ghost"
                className="h-9 rounded-full px-3.5 text-muted-foreground"
                onClick={() => (step === 0 ? onOpenChange(false) : setStep(step - 1))}
              >
                <ChevronLeft className="w-4 h-4" />
                {step === 0 ? "Cancel" : "Back"}
              </Button>
              <div className="flex items-center gap-2">
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  className="h-9 rounded-full px-4"
                  onClick={saveDraft}
                  disabled={!form.name || saving !== null}
                >
                  {saving === "draft" ? "Saving" : "Save draft"}
                </Button>
                {step < steps.length - 1 ? (
                  <Button
                    type="button"
                    size="sm"
                    className="h-9 rounded-full px-4"
                    onClick={() => setStep(step + 1)}
                    disabled={!canNext}
                  >
                    {tx("campaignWizard.continue")} <ChevronRight className="w-4 h-4" />
                  </Button>
                ) : (
                  <Button
                    type="button"
                    size="sm"
                    className="h-9 rounded-full px-4"
                    onClick={launch}
                    // Readiness blocks both Schedule and Send Now; the same
                    // verdict is re-derived server-side, so this is a hint
                    // rather than the enforcement.
                    disabled={saving !== null || !readiness.ready}
                    title={readiness.ready ? undefined : readiness.summary}
                  >
                    {saving === "launch" ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <Rocket className="w-4 h-4" />
                    )}
                    {form.requires_approval
                      ? "Submit for approval"
                      : form.send_mode === "now"
                        ? isBroadcast
                          ? "Send broadcast now"
                          : "Launch now"
                        : isBroadcast
                          ? "Schedule broadcast"
                          : "Schedule campaign"}
                  </Button>
                )}
              </div>
            </footer>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}

function Field({
  label,
  hint,
  required,
  children,
}: {
  label: string;
  hint?: string;
  required?: boolean;
  children: React.ReactNode;
}) {
  return (
    <div className="space-y-1.5">
      <div className="flex items-baseline justify-between">
        <label className="text-base font-medium">
          {label} {required && <span className="text-destructive">*</span>}
        </label>
        {hint && <span className="text-xs text-muted-foreground">{hint}</span>}
      </div>
      {children}
    </div>
  );
}

function SummaryRow({
  icon,
  label,
  value,
}: {
  icon: React.ReactNode;
  label: string;
  value: string;
}) {
  return (
    <div className="rounded-control border border-[var(--hairline)] bg-[var(--bg-layer-2)] flex items-center gap-3 p-3">
      <div className="w-8 h-8 rounded-full bg-primary/10 text-primary grid place-items-center shrink-0">
        {icon}
      </div>
      <div className="min-w-0 flex-1">
        <div className="text-xs  text-muted-foreground">{label}</div>
        <div className="text-base truncate">{value}</div>
      </div>
    </div>
  );
}

function ChoiceCard({
  active,
  onClick,
  icon,
  title,
  desc,
}: {
  active: boolean;
  onClick: () => void;
  icon: React.ReactNode;
  title: string;
  desc: string;
}) {
  return (
    <button
      onClick={onClick}
      className={cn(
        "p-4 rounded-control border-2 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/35",
        active
          ? "border-primary bg-primary/5"
          : "border-border hover:border-primary/40 hover:bg-muted/40",
      )}
    >
      <div className="flex items-center gap-2 text-base font-medium">
        <span className="w-7 h-7 rounded-full bg-primary/10 text-primary grid place-items-center">
          {icon}
        </span>
        {title}
      </div>
      <div className="text-xs text-muted-foreground mt-2">{desc}</div>
    </button>
  );
}

function ReviewRow({ k, v, bad }: { k: string; v: string; bad?: boolean }) {
  return (
    <div>
      <div className="text-xs  text-muted-foreground">{k}</div>
      <div className={cn("text-base font-medium mt-0.5", bad && "text-destructive")}>{v}</div>
    </div>
  );
}
