import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useMemo, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import {
  Send,
  ChevronLeft,
  ChevronRight,
  Check,
  Search,
  Calendar,
  Users,
  MessageSquare,
  Sparkles,
} from "lucide-react";
import { AppTopbar } from "@/components/app/app-topbar";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  DateTimePicker,
  fromLocalDateTimeString,
  toLocalDateTimeString,
} from "@/shared/components";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Switch } from "@/components/ui/switch";
import { supabase } from "@/integrations/supabase/client";
import { useCurrentWorkspace } from "@/hooks/use-workspace";
import { useUpsertCampaign, useSegments } from "@/hooks/use-marketing";
import { enqueueCampaign } from "@/lib/marketing/marketing.functions";
import { sendTestTemplate } from "@/lib/marketing/test-send.functions";
import {
  validateTemplateVariables,
  formatLabel,
  type TemplateVarSpec,
} from "@/lib/marketing/variable-validation";
import { AlertCircle } from "lucide-react";
import { cn } from "@/lib/utils";
import { evaluateCampaignReadiness } from "@/lib/marketing/readiness";
import { createSingleFlight } from "@/lib/utils/single-flight";
import { useCanAct } from "@/hooks/use-permissions";
import { useAudiencePreview } from "@/hooks/use-audience-preview";
import { useTranslation } from "react-i18next";

export const Route = createFileRoute("/_authenticated/campaigns/send")({
  component: SendCampaignPage,
});

type WaTemplate = {
  id: string;
  name: string;
  category: string | null;
  language: string | null;
  status: string | null;
  components: unknown;
  variables: unknown;
};

function extractBody(components: unknown): string {
  if (!Array.isArray(components)) return "";
  for (const c of components as Array<Record<string, unknown>>) {
    if ((c?.type as string)?.toUpperCase() === "BODY") {
      return (c.text as string) ?? "";
    }
  }
  return "";
}

const STEPS = [
  { id: 1, label: "Select Template", icon: MessageSquare },
  { id: 2, label: "Configure & Send", icon: Send },
];

function SendCampaignPage() {
  const { t: tx } = useTranslation("campaigns");
  const navigate = useNavigate();
  const { active } = useCurrentWorkspace();
  const upsert = useUpsertCampaign();
  const enqueue = useServerFn(enqueueCampaign);
  const testSend = useServerFn(sendTestTemplate);
  const { data: segments } = useSegments();
  const canSend = useCanAct("campaigns.send");

  const [step, setStep] = useState(1);
  const [search, setSearch] = useState("");
  const [templateId, setTemplateId] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [audience, setAudience] = useState<"all" | "segment">("all");
  const [segmentId, setSegmentId] = useState<string>("");
  const [scheduleType, setScheduleType] = useState<"now" | "later">("now");
  const [scheduledAt, setScheduledAt] = useState<string>("");
  const [throttle, setThrottle] = useState(60);
  const [respectOptOut, setRespectOptOut] = useState(true);
  const [variables, setVariables] = useState<Record<string, string>>({});
  const [submitting, setSubmitting] = useState(false);
  const [testPhone, setTestPhone] = useState("");
  const [testing, setTesting] = useState(false);
  // `submitting` only disables the button at the next render, which is too
  // late to stop two clicks in the same tick from both enqueueing.
  const submitGuard = useRef(createSingleFlight());

  const { data: templates, isLoading: tplLoading } = useQuery({
    queryKey: ["wa-templates-approved", active?.id],
    enabled: !!active?.id,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("wa_templates")
        .select("id,name,category,language,status,components,variables")
        .eq("workspace_id", active!.id)
        .order("created_at", { ascending: false });
      if (error) throw error;
      return (data ?? []) as WaTemplate[];
    },
  });

  const selectedTemplate = useMemo(
    () => templates?.find((t) => t.id === templateId) ?? null,
    [templates, templateId],
  );

  const varSpecs = useMemo<TemplateVarSpec[]>(() => {
    const res = validateTemplateVariables(selectedTemplate?.components, variables);
    return res.specs;
  }, [selectedTemplate, variables]);

  const varIssues = useMemo(() => {
    return validateTemplateVariables(selectedTemplate?.components, variables).issues;
  }, [selectedTemplate, variables]);

  const varTokens = useMemo(() => varSpecs.map((s) => s.token), [varSpecs]);

  const { data: senderAccounts } = useQuery({
    queryKey: ["send-page-senders", active?.id],
    enabled: !!active?.id,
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

  const { data: audiencePreview } = useAudiencePreview({
    workspaceId: active?.id,
    segmentId: audience === "segment" ? segmentId || null : null,
    contactListId: null,
    respectOptOut,
  });

  /**
   * The same verdict the wizard's Review step and the server both use, so this
   * page cannot green-light a campaign the enqueue path will reject.
   */
  const readiness = useMemo(() => {
    const accountId = (selectedTemplate as unknown as { channel_account_id?: string })
      ?.channel_account_id;
    const account = accountId ? senderAccounts?.find((a) => a.id === accountId) : undefined;
    return evaluateCampaignReadiness({
      channel: "whatsapp",
      workspaceId: active?.id ?? null,
      template: selectedTemplate
        ? {
            id: selectedTemplate.id,
            name: selectedTemplate.name,
            language: selectedTemplate.language,
            status: selectedTemplate.status,
            components: selectedTemplate.components,
            channel_account_id: accountId ?? null,
          }
        : null,
      sender: account
        ? {
            id: account.id,
            status: account.status,
            workspaceId: account.workspace_id,
            displayName: account.display_name,
          }
        : null,
      variables,
      mediaUrl: null,
      audienceSelected: audience === "all" || !!segmentId,
      eligibleRecipients: audiencePreview ? audiencePreview.eligible : null,
      scheduleMode: scheduleType === "later" ? "schedule" : "now",
      scheduledAt: scheduledAt ? new Date(scheduledAt).toISOString() : null,
    });
  }, [
    active?.id,
    selectedTemplate,
    senderAccounts,
    variables,
    audience,
    segmentId,
    audiencePreview,
    scheduleType,
    scheduledAt,
  ]);

  useEffect(() => {
    if (selectedTemplate && !name) setName(`${selectedTemplate.name} campaign`);
  }, [selectedTemplate, name]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = templates ?? [];
    if (!q) return list;
    return list.filter(
      (t) =>
        t.name.toLowerCase().includes(q) || extractBody(t.components).toLowerCase().includes(q),
    );
  }, [templates, search]);

  const renderedPreview = useMemo(() => {
    let body = extractBody(selectedTemplate?.components);
    for (const [k, v] of Object.entries(variables)) {
      body = body.replaceAll(`{{${k}}}`, v || `{{${k}}}`);
    }
    return body;
  }, [selectedTemplate, variables]);

  async function handleSubmit() {
    if (!selectedTemplate || !active) return;
    if (!canSend) {
      toast.error(tx("sendCampaignPage.toastYouDonTHavePermission"));
      return;
    }
    if (!name.trim()) {
      toast.error(tx("sendCampaignPage.toastGiveTheCampaignAName"));
      return;
    }
    if (!readiness.ready) {
      toast.error(tx("sendCampaignPage.toastThisCampaignIsNotReady"), {
        description: readiness.summary,
      });
      return;
    }
    await submitGuard.current.run(async () => {
      setSubmitting(true);
      try {
        const campaign = await upsert.mutateAsync({
          workspace_id: active.id,
          name: name.trim(),
          channel: "whatsapp",
          type: "broadcast",
          // Always created as a draft. `enqueueCampaign` is what moves it to
          // scheduled or running, and only after it has re-run readiness —
          // writing "scheduled" here would let an unready campaign sit in a
          // live state if the enqueue then failed.
          status: "draft",
          template_id: selectedTemplate.id,
          template_variables: variables,
          message_body: extractBody(selectedTemplate.components),
          segment_id: audience === "segment" ? segmentId : null,
          throttle_per_minute: throttle,
          respect_opt_out: respectOptOut,
          scheduled_at: scheduleType === "later" ? new Date(scheduledAt).toISOString() : null,
        });
        const res = await enqueue({
          data: {
            campaignId: campaign.id,
            runAt: scheduleType === "later" ? new Date(scheduledAt).toISOString() : undefined,
          },
        });
        toast.success(
          scheduleType === "later"
            ? `Scheduled — ${res.enqueued ?? 0} recipients queued`
            : `Sending — ${res.enqueued ?? 0} recipients queued`,
        );
        navigate({ to: "/campaigns/$campaignId", params: { campaignId: campaign.id } });
      } catch (e) {
        const msg = e instanceof Error ? e.message : "Failed to send";
        if (msg.toLowerCase().includes("oauth") || msg.toLowerCase().includes("access token")) {
          toast.error(tx("sendCampaignPage.toastInvalidMetaAccessToken"), {
            description: tx("sendCampaignPage.toastReconnectTheWhatsappBusinessAcc"),
          });
        } else {
          toast.error(msg);
        }
      } finally {
        // Released on failure so the operator can fix and retry immediately.
        setSubmitting(false);
      }
    });
  }

  async function handleTestSend() {
    if (!selectedTemplate) return;
    if (!canSend) {
      toast.error(tx("sendCampaignPage.toastYouDonTHavePermission"));
      return;
    }
    const phone = testPhone.trim();
    if (!/^\+?[1-9]\d{6,14}$/.test(phone)) {
      toast.error(tx("sendCampaignPage.toastEnterAValidPhoneIn"));
      return;
    }
    if ((selectedTemplate.status ?? "").toLowerCase() !== "approved") {
      toast.error(tx("sendCampaignPage.toastOnlyApprovedTemplatesCanBe"));
      return;
    }
    if (varIssues.length > 0) {
      toast.error(tx("sendCampaignPage.toastFixTemplateVariablesBeforeSendi"), {
        description: varIssues[0]?.message,
      });
      return;
    }
    setTesting(true);
    try {
      const res = await testSend({
        data: {
          templateId: selectedTemplate.id,
          phoneNumber: phone,
          variables,
        },
      });
      if (res.ok) {
        toast.success(tx("sendCampaignPage.toastTestMessageSent"), {
          description: `Meta id: ${res.externalMessageId ?? "—"}`,
        });
      } else {
        const err = res.error ?? "Send failed";
        if (err.toLowerCase().includes("oauth") || err.toLowerCase().includes("access token")) {
          toast.error(tx("sendCampaignPage.toastInvalidMetaAccessToken"), {
            description: tx("sendCampaignPage.toastReconnectTheWhatsappBusinessAcc2"),
          });
        } else {
          toast.error(tx("sendCampaignPage.toastTestSendFailed"), { description: err });
        }
      }
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Test send failed");
    } finally {
      setTesting(false);
    }
  }

  return (
    <div className="flex h-full flex-col">
      <AppTopbar
        title={tx("sendCampaignPage.sendCampaign")}
        subtitle={tx("sendCampaignPage.sendBulkMessagesOnWhatsapp")}
      />

      <div className="flex-1 overflow-y-auto">
        <div className="mx-auto w-full max-w-7xl p-6 space-y-6">
          <div className="flex items-center gap-2">
            {STEPS.map((s, i) => {
              const active = step === s.id;
              const done = step > s.id;
              const Icon = s.icon;
              return (
                <div key={s.id} className="flex items-center gap-2 flex-1">
                  <div
                    className={cn(
                      "flex items-center gap-2 rounded-full border border-[var(--control-border)] px-3 py-2 flex-1",
                      active && "border-[var(--brand-border)] bg-[var(--brand-soft)]",
                      done && "border-success/40 bg-success/5",
                    )}
                  >
                    <div
                      className={cn(
                        "flex h-7 w-7 items-center justify-center rounded-full border border-[var(--control-border)] text-xs font-medium",
                        active && "border-transparent bg-brand text-white",
                        done && "border-success bg-success text-success-foreground",
                      )}
                    >
                      {done ? <Check className="h-4 w-4" /> : <Icon className="h-4 w-4" />}
                    </div>
                    <div className="text-base font-semibold">{s.label}</div>
                  </div>
                  {i < STEPS.length - 1 && (
                    <ChevronRight className="h-4 w-4 text-muted-foreground" />
                  )}
                </div>
              );
            })}
          </div>

          {step === 1 && (
            <Card className="p-4 space-y-4">
              <div className="flex items-center justify-between gap-4">
                <div>
                  <h2 className="text-md font-semibold">{tx("sendCampaignPage.selectTemplate")}</h2>
                  <p className="text-base text-muted-foreground">
                    {tx("sendCampaignPage.pickAnApprovedWhatsappTemplate")}
                  </p>
                </div>
                <div className="relative w-72">
                  <Search className="pointer-events-none absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
                  <Input
                    placeholder={tx("sendCampaignPage.searchTemplates")}
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    className="pl-8"
                  />
                </div>
              </div>

              {tplLoading ? (
                <div className="text-base text-muted-foreground">
                  {tx("sendCampaignPage.loadingTemplates")}
                </div>
              ) : filtered.length === 0 ? (
                <div className="rounded-[12px] bg-[var(--bg-recessed)] bg-card border p-8 text-center">
                  <Sparkles className="mx-auto h-6 w-6 text-muted-foreground" />
                  <p className="mt-2 text-base font-medium">
                    {tx("sendCampaignPage.noTemplatesFound")}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {tx("sendCampaignPage.createAndSubmitAMeta")}
                  </p>
                  <Button
                    size="sm"
                    variant="outline"
                    className="mt-3"
                    onClick={() => navigate({ to: "/whatsapp-templates/create" })}
                  >
                    {tx("sendCampaignPage.createMetaTemplate")}
                  </Button>
                </div>
              ) : (
                <div className="grid gap-2 sm:grid-cols-2">
                  {filtered.map((t) => {
                    const selected = templateId === t.id;
                    return (
                      <button
                        key={t.id}
                        type="button"
                        onClick={() => setTemplateId(t.id)}
                        className={cn(
                          " rounded-[12px] border border-[var(--control-border)] p-3 text-left pro-control hover:border-[var(--control-border-hover)]",
                          selected && "border-[var(--brand-border)] bg-[var(--brand-soft)]",
                        )}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div className="truncate text-base font-medium">{t.name}</div>
                          <Badge variant="outline" className="uppercase text-[11px]">
                            {t.status ?? "draft"}
                          </Badge>
                        </div>
                        <div className="mt-1 flex flex-wrap items-center gap-1">
                          {t.category && (
                            <Badge variant="secondary" className="text-xs">
                              {t.category}
                            </Badge>
                          )}
                          {t.language && (
                            <Badge variant="secondary" className="text-xs">
                              {t.language}
                            </Badge>
                          )}
                        </div>
                        <p className="mt-2 line-clamp-3 text-xs text-muted-foreground whitespace-pre-wrap">
                          {extractBody(t.components) || "—"}
                        </p>
                      </button>
                    );
                  })}
                </div>
              )}
            </Card>
          )}

          {step === 2 && selectedTemplate && (
            <div className="grid gap-4 lg:grid-cols-[1fr_360px]">
              <Card className="p-4 space-y-5">
                <div>
                  <h2 className="text-md font-semibold">{tx("sendCampaignPage.configureSend")}</h2>
                  <p className="text-base text-muted-foreground">
                    {tx("sendCampaignPage.setYourAudienceScheduleAnd")}
                  </p>
                </div>

                <div className="space-y-2">
                  <Label htmlFor="camp-name">{tx("sendCampaignPage.campaignName")}</Label>
                  <Input
                    id="camp-name"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder={tx("sendCampaignPage.eGOctoberPromoBlast")}
                  />
                </div>

                <div className="space-y-2">
                  <Label className="flex items-center gap-2">
                    <Users className="h-3.5 w-3.5" /> {tx("sendCampaignPage.audience")}
                  </Label>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => setAudience("all")}
                      className={cn(
                        " rounded-[12px] border border-[var(--control-border)] p-3 text-left text-base pro-control hover:border-[var(--control-border-hover)]",
                        audience === "all" && "border-[var(--brand-border)] bg-[var(--brand-soft)]",
                      )}
                    >
                      <div className="font-medium">{tx("sendCampaignPage.allContacts")}</div>
                      <div className="text-xs text-muted-foreground">
                        {tx("sendCampaignPage.everyEligibleContact")}
                      </div>
                    </button>
                    <button
                      type="button"
                      onClick={() => setAudience("segment")}
                      className={cn(
                        " rounded-[12px] border border-[var(--control-border)] p-3 text-left text-base pro-control hover:border-[var(--control-border-hover)]",
                        audience === "segment" &&
                          "border-[var(--brand-border)] bg-[var(--brand-soft)]",
                      )}
                    >
                      <div className="font-medium">{tx("sendCampaignPage.segment")}</div>
                      <div className="text-xs text-muted-foreground">
                        {tx("sendCampaignPage.targetASavedSegment")}
                      </div>
                    </button>
                  </div>
                  {audience === "segment" && (
                    <Select value={segmentId} onValueChange={setSegmentId}>
                      <SelectTrigger>
                        <SelectValue placeholder={tx("sendCampaignPage.chooseASegment")} />
                      </SelectTrigger>
                      <SelectContent>
                        {(segments ?? []).map((s) => (
                          <SelectItem key={s.id} value={s.id}>
                            {s.name} · {s.member_count ?? 0}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  )}
                </div>

                {varSpecs.length > 0 && (
                  <div className="space-y-2">
                    <Label>{tx("sendCampaignPage.templateVariables")}</Label>
                    <div className="grid gap-2 sm:grid-cols-2">
                      {varSpecs.map((spec) => {
                        const issue = varIssues.find((i) => i.token === spec.token);
                        return (
                          <div key={spec.token} className="space-y-1">
                            <Label className="text-xs flex items-center justify-between gap-2">
                              <span>{`{{${spec.token}}}`}</span>
                              <span className="uppercase text-[11px]">
                                {spec.location} · {formatLabel(spec.format)}
                              </span>
                            </Label>
                            <Input
                              value={variables[spec.token] ?? ""}
                              onChange={(e) =>
                                setVariables((v) => ({ ...v, [spec.token]: e.target.value }))
                              }
                              placeholder={formatLabel(spec.format)}
                              aria-invalid={!!issue}
                              className={cn(
                                issue && "border-destructive focus-visible:ring-destructive/40",
                              )}
                            />
                            {issue && (
                              <div className="text-xs text-destructive flex items-center gap-1">
                                <AlertCircle className="h-3 w-3" />
                                {issue.message}
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                    {varIssues.length > 0 && (
                      <div className="rounded-control border border-destructive/40 bg-destructive/5 p-2 text-xs text-destructive flex items-center gap-2">
                        <AlertCircle className="h-3.5 w-3.5" />
                        {tx("sendCampaignPage.variable", { length: varIssues.length })}
                        {varIssues.length === 1 ? "" : "s"}{" "}
                        {tx("sendCampaignPage.needAttentionBeforeThisCampaign")}
                      </div>
                    )}
                  </div>
                )}

                <div className="space-y-2">
                  <Label className="flex items-center gap-2">
                    <Calendar className="h-3.5 w-3.5" /> {tx("sendCampaignPage.schedule")}
                  </Label>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => setScheduleType("now")}
                      className={cn(
                        " rounded-[12px] border border-[var(--control-border)] p-3 text-left text-base pro-control hover:border-[var(--control-border-hover)]",
                        scheduleType === "now" &&
                          "border-[var(--brand-border)] bg-[var(--brand-soft)]",
                      )}
                    >
                      <div className="font-medium">{tx("sendCampaignPage.sendNow")}</div>
                      <div className="text-xs text-muted-foreground">
                        {tx("sendCampaignPage.startImmediately")}
                      </div>
                    </button>
                    <button
                      type="button"
                      onClick={() => setScheduleType("later")}
                      className={cn(
                        " rounded-[12px] border border-[var(--control-border)] p-3 text-left text-base pro-control hover:border-[var(--control-border-hover)]",
                        scheduleType === "later" &&
                          "border-[var(--brand-border)] bg-[var(--brand-soft)]",
                      )}
                    >
                      <div className="font-medium">{tx("sendCampaignPage.schedule")}</div>
                      <div className="text-xs text-muted-foreground">
                        {tx("sendCampaignPage.sendAtALaterTime")}
                      </div>
                    </button>
                  </div>
                  {scheduleType === "later" && (
                    <DateTimePicker
                      value={fromLocalDateTimeString(scheduledAt)}
                      onChange={(d) => setScheduledAt(toLocalDateTimeString(d))}
                    />
                  )}
                </div>

                <div className="grid gap-4 sm:grid-cols-2">
                  <div className="space-y-2">
                    <Label htmlFor="throttle">{tx("sendCampaignPage.throttleMsgsMin")}</Label>
                    <Input
                      id="throttle"
                      type="number"
                      min={1}
                      max={1000}
                      value={throttle}
                      onChange={(e) => setThrottle(Math.max(1, Number(e.target.value) || 1))}
                    />
                  </div>
                  <div className="flex items-center justify-between  rounded-[12px] border border-[var(--control-border)] p-3">
                    <div>
                      <div className="text-base font-semibold">
                        {tx("sendCampaignPage.respectOptOut")}
                      </div>
                      <div className="text-xs text-muted-foreground">
                        {tx("sendCampaignPage.skipUnsubscribedContacts")}
                      </div>
                    </div>
                    <Switch checked={respectOptOut} onCheckedChange={setRespectOptOut} />
                  </div>
                </div>
              </Card>

              <Card className="p-4 space-y-3 h-fit sticky top-4">
                <div className="font-medium uppercase text-[11px] text-muted-foreground">
                  {tx("sendCampaignPage.preview")}
                </div>
                <div className="rounded-control border bg-[#e5ddd5] p-3">
                  <div className="max-w-xs rounded-control rounded-tl-none bg-white px-3 py-2 text-base shadow-sm whitespace-pre-wrap">
                    {renderedPreview || extractBody(selectedTemplate.components) || "—"}
                  </div>
                </div>
                <div className="space-y-1 text-xs text-muted-foreground">
                  <div>
                    Template: <span className="text-foreground">{selectedTemplate.name}</span>
                  </div>
                  <div>Language: {selectedTemplate.language ?? "—"}</div>
                  <div>Category: {selectedTemplate.category ?? "—"}</div>
                  <div>
                    {tx("sendCampaignPage.eligibleRecipients")}{" "}
                    <span className="text-foreground">
                      {audiencePreview ? audiencePreview.eligible.toLocaleString() : "—"}
                    </span>
                    {audiencePreview && audiencePreview.skipped > 0 && (
                      <>
                        {" "}
                        · {audiencePreview.skipped.toLocaleString()}{" "}
                        {tx("sendCampaignPage.skipped")}
                      </>
                    )}
                  </div>
                </div>

                {!readiness.ready && (
                  <div
                    role="alert"
                    className="rounded-control border border-destructive/40 bg-destructive/5 p-2 space-y-1"
                  >
                    <div className="text-xs font-medium text-destructive flex items-center gap-1">
                      <AlertCircle className="h-3 w-3" />
                      {tx("sendCampaignPage.notReadyToSend")}
                    </div>
                    <ul className="space-y-0.5">
                      {readiness.issues.map((issue, i) => (
                        <li key={`${issue.section}-${i}`} className="text-xs text-muted-foreground">
                          {issue.message}
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

                <div className="space-y-2 border-t pt-3">
                  <Label
                    htmlFor="test-phone"
                    className="flex items-center gap-2 font-medium uppercase text-[11px] text-muted-foreground"
                  >
                    <Send className="h-3 w-3" /> {tx("sendCampaignPage.testSend")}
                  </Label>
                  <p className="text-xs text-muted-foreground">
                    {tx("sendCampaignPage.sendThisTemplateToA")}
                  </p>
                  <Input
                    id="test-phone"
                    type="tel"
                    inputMode="tel"
                    placeholder="+15551234567"
                    value={testPhone}
                    onChange={(e) => setTestPhone(e.target.value)}
                  />
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="w-full"
                    onClick={handleTestSend}
                    disabled={!canSend || testing || !testPhone.trim() || varIssues.length > 0}
                    title={canSend ? undefined : "You don't have permission to send campaigns"}
                  >
                    <Send className="h-3.5 w-3.5" />
                    {testing ? "Sending test" : "Send test message"}
                  </Button>
                </div>
              </Card>
            </div>
          )}

          <div className="flex items-center justify-between">
            <Button
              variant="outline"
              onClick={() => (step === 1 ? navigate({ to: "/campaigns" }) : setStep(1))}
            >
              <ChevronLeft className="h-4 w-4" /> {tx("sendCampaignPage.back")}
            </Button>
            {step === 1 ? (
              <Button disabled={!templateId} onClick={() => setStep(2)}>
                {tx("sendCampaignPage.continue")} <ChevronRight className="h-4 w-4" />
              </Button>
            ) : (
              <Button
                onClick={handleSubmit}
                disabled={!canSend || submitting || !readiness.ready || !name.trim()}
                title={
                  !canSend
                    ? "You don't have permission to send campaigns"
                    : readiness.ready
                      ? undefined
                      : readiness.summary
                }
              >
                <Send className="h-4 w-4" />
                {submitting
                  ? "Sending"
                  : scheduleType === "later"
                    ? "Schedule campaign"
                    : "Send now"}
              </Button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
