import { useState } from "react";
import { Trans, useTranslation } from "react-i18next";
import {
  Sparkles,
  AlertTriangle,
  TrendingUp,
  Target,
  Send,
  MessageCircle,
  FileText,
  GraduationCap,
  Loader2,
  RefreshCw,
  Copy,
  Check,
  ChevronRight,
  Clock,
  Zap,
  ThumbsUp,
  LineChart,
} from "lucide-react";
import { toast } from "sonner";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { RichTextarea } from "@/shared/components/rich-textarea";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Progress } from "@/components/ui/progress";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Skeleton } from "@/components/ui/skeleton";
import {
  useDealSummary,
  useDealRisk,
  useNextBestAction,
  useFollowUps,
  useProposalSuggestions,
  useCoaching,
  useDealProbability,
  useSalesRecommendations,
  useDraftMessage,
  useGenerateCrmNote,
  useRefreshDealAI,
} from "@/hooks/use-sales-assistant";
import { cn } from "@/lib/utils";

interface Props {
  dealId: string;
}

const RISK_VARIANT: Record<string, "success" | "warning" | "danger" | "neutral"> = {
  low: "success",
  medium: "warning",
  high: "warning",
  critical: "danger",
};

const RISK_LEVEL_KEYS = {
  low: "dealAi.risk.levels.low",
  medium: "dealAi.risk.levels.medium",
  high: "dealAi.risk.levels.high",
  critical: "dealAi.risk.levels.critical",
} as const;

const CONFIDENCE_KEYS = {
  low: "dealAi.probability.confidence.low",
  medium: "dealAi.probability.confidence.medium",
  high: "dealAi.probability.confidence.high",
} as const;

const IMPACT_KEYS = {
  low: "dealAi.recommendations.impacts.low",
  medium: "dealAi.recommendations.impacts.medium",
  high: "dealAi.recommendations.impacts.high",
} as const;

const ACTION_CHANNEL_KEYS = {
  email: "dealAi.nextBestAction.channels.email",
  whatsapp: "dealAi.nextBestAction.channels.whatsapp",
  call: "dealAi.nextBestAction.channels.call",
  meeting: "dealAi.nextBestAction.channels.meeting",
  internal: "dealAi.nextBestAction.channels.internal",
} as const;

const URGENCY_META = {
  now: { labelKey: "dealAi.urgency.now", icon: Zap, cls: "text-red-500" },
  today: { labelKey: "dealAi.urgency.today", icon: Clock, cls: "text-orange-500" },
  this_week: { labelKey: "dealAi.urgency.thisWeek", icon: Clock, cls: "text-blue-500" },
  later: { labelKey: "dealAi.urgency.later", icon: Clock, cls: "text-muted-foreground" },
} as const;

const TONE_KEYS = {
  professional: "dealAi.draft.tones.professional",
  friendly: "dealAi.draft.tones.friendly",
  urgent: "dealAi.draft.tones.urgent",
  casual: "dealAi.draft.tones.casual",
  formal: "dealAi.draft.tones.formal",
} as const;

export function AISalesAssistantPanel({ dealId }: Props) {
  const { t } = useTranslation("crm");
  const refresh = useRefreshDealAI();

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <div className="w-8 h-8 rounded-control bg-gradient-to-br from-violet-500 to-fuchsia-500 flex items-center justify-center shadow-sm">
            <Sparkles className="w-4 h-4 text-white" />
          </div>
          <div>
            <h3 className="text-md font-semibold">{t("dealAi.title")}</h3>
            <p className="text-xs text-muted-foreground">{t("dealAi.subtitle")}</p>
          </div>
        </div>
        <Button size="sm" variant="ghost" onClick={() => refresh(dealId)}>
          <RefreshCw className="w-3.5 h-3.5 mr-1.5" /> {t("dealAi.actions.refresh")}
        </Button>
      </div>

      <Tabs defaultValue="overview" className="w-full">
        <TabsList className="grid grid-cols-4 lg:grid-cols-7  ">
          <TabsTrigger value="overview" className="text-xs">
            {t("dealAi.tabs.overview")}
          </TabsTrigger>
          <TabsTrigger value="risk" className="text-xs">
            {t("dealAi.tabs.risk")}
          </TabsTrigger>
          <TabsTrigger value="actions" className="text-xs">
            {t("dealAi.tabs.actions")}
          </TabsTrigger>
          <TabsTrigger value="draft" className="text-xs">
            {t("dealAi.tabs.draft")}
          </TabsTrigger>
          <TabsTrigger value="proposal" className="text-xs">
            {t("dealAi.tabs.proposal")}
          </TabsTrigger>
          <TabsTrigger value="coach" className="text-xs">
            {t("dealAi.tabs.coach")}
          </TabsTrigger>
          <TabsTrigger value="note" className="text-xs">
            {t("dealAi.tabs.note")}
          </TabsTrigger>
        </TabsList>

        <TabsContent value="overview" className="mt-4 space-y-3">
          <SummaryCard dealId={dealId} />
          <ProbabilityCard dealId={dealId} />
          <RecommendationsCard dealId={dealId} />
        </TabsContent>
        <TabsContent value="risk" className="mt-4">
          <RiskCard dealId={dealId} />
        </TabsContent>
        <TabsContent value="actions" className="mt-4 space-y-3">
          <NextBestActionCard dealId={dealId} />
          <FollowUpsCard dealId={dealId} />
        </TabsContent>
        <TabsContent value="draft" className="mt-4">
          <DraftCard dealId={dealId} />
        </TabsContent>
        <TabsContent value="proposal" className="mt-4">
          <ProposalCard dealId={dealId} />
        </TabsContent>
        <TabsContent value="coach" className="mt-4">
          <CoachingCard dealId={dealId} />
        </TabsContent>
        <TabsContent value="note" className="mt-4">
          <CrmNoteCard dealId={dealId} />
        </TabsContent>
      </Tabs>
    </div>
  );
}

/* --------------------------------- Cards --------------------------------- */

function LoadingBlock({ lines = 3 }: { lines?: number }) {
  return (
    <div className="space-y-2">
      {Array.from({ length: lines }).map((_, i) => (
        <Skeleton key={i} className="h-3.5 w-full" />
      ))}
    </div>
  );
}

function ErrorBlock({ error, onRetry }: { error: unknown; onRetry?: () => void }) {
  const { t } = useTranslation(["crm", "common"]);
  const msg = error instanceof Error ? error.message : t("common:status.somethingWrong");
  return (
    <div className="rounded-control border border-destructive/30 bg-destructive/5 p-3 text-xs text-destructive flex items-start justify-between gap-2">
      <span className="flex-1">{msg}</span>
      {onRetry && (
        <Button size="sm" variant="ghost" onClick={onRetry}>
          {t("common:actions.retry")}
        </Button>
      )}
    </div>
  );
}

function SummaryCard({ dealId }: { dealId: string }) {
  const { t } = useTranslation("crm");
  const q = useDealSummary(dealId);
  return (
    <Card className="p-4">
      <div className="flex items-center gap-2 mb-3">
        <FileText className="w-4 h-4 text-violet-500" />
        <h4 className="text-md font-semibold">{t("dealAi.summary.title")}</h4>
      </div>
      {q.isLoading ? (
        <LoadingBlock />
      ) : q.isError ? (
        <ErrorBlock error={q.error} onRetry={() => q.refetch()} />
      ) : q.data ? (
        <div className="space-y-2">
          <p className="text-base font-medium leading-snug">{q.data.headline}</p>
          <p className="text-xs text-muted-foreground leading-relaxed">{q.data.summary}</p>
          {q.data.keyPoints?.length > 0 && (
            <ul className="space-y-1 pt-1">
              {q.data.keyPoints.map((k, i) => (
                <li key={i} className="flex items-start gap-1.5 text-xs">
                  <ChevronRight className="w-3 h-3 mt-0.5 text-violet-500 flex-shrink-0" />
                  <span>{k}</span>
                </li>
              ))}
            </ul>
          )}
          {q.data.stakeholders?.length > 0 && (
            <div className="flex flex-wrap gap-1 pt-1">
              {q.data.stakeholders.map((s, i) => (
                <Badge key={i} variant="secondary" className="text-xs">
                  {s}
                </Badge>
              ))}
            </div>
          )}
        </div>
      ) : null}
    </Card>
  );
}

function ProbabilityCard({ dealId }: { dealId: string }) {
  const { t, i18n } = useTranslation("crm");
  const locale = i18n.language || "en";
  const q = useDealProbability(dealId);
  return (
    <Card className="p-4">
      <div className="flex items-center gap-2 mb-3">
        <TrendingUp className="w-4 h-4 text-emerald-500" />
        <h4 className="text-md font-semibold">{t("dealAi.probability.title")}</h4>
      </div>
      {q.isLoading ? (
        <LoadingBlock />
      ) : q.isError ? (
        <ErrorBlock error={q.error} onRetry={() => q.refetch()} />
      ) : q.data ? (
        <div className="space-y-3">
          <div className="flex items-baseline gap-2">
            <span className="text-3xl font-bold ">
              {new Intl.NumberFormat(locale, {
                style: "percent",
                maximumFractionDigits: 0,
              }).format(q.data.probability / 100)}
            </span>
            <Badge variant="outline" className="text-xs">
              {t(CONFIDENCE_KEYS[q.data.confidence])}
            </Badge>
          </div>
          <Progress value={q.data.probability} className="h-2" />
          {q.data.predictedCloseDate && (
            <p className="text-xs text-muted-foreground">
              <Trans
                t={t}
                i18nKey="dealAi.probability.predictedClose"
                values={{ date: q.data.predictedCloseDate }}
                components={{ date: <span className="font-medium" /> }}
              />
            </p>
          )}
          <div className="space-y-1.5">
            {q.data.drivers?.map((d, i) => (
              <div key={i} className="flex items-center justify-between text-xs">
                <span className="flex items-center gap-1.5">
                  <span
                    className={cn(
                      "w-1.5 h-1.5 rounded-full",
                      d.impact === "positive" ? "bg-emerald-500" : "bg-red-500",
                    )}
                  />
                  {d.label}
                </span>
                <span className="text-muted-foreground">
                  {t("dealAi.probability.weight", { weight: d.weight })}
                </span>
              </div>
            ))}
          </div>
        </div>
      ) : null}
    </Card>
  );
}

function RecommendationsCard({ dealId }: { dealId: string }) {
  const { t } = useTranslation("crm");
  const q = useSalesRecommendations(dealId);
  return (
    <Card className="p-4">
      <div className="flex items-center gap-2 mb-3">
        <ThumbsUp className="w-4 h-4 text-blue-500" />
        <h4 className="text-md font-semibold">{t("dealAi.recommendations.title")}</h4>
      </div>
      {q.isLoading ? (
        <LoadingBlock />
      ) : q.isError ? (
        <ErrorBlock error={q.error} onRetry={() => q.refetch()} />
      ) : q.data ? (
        <ul className="space-y-2">
          {q.data.recommendations?.map((r, i) => (
            <li key={i} className="border rounded-control p-2.5">
              <div className="flex items-start justify-between gap-2 mb-1">
                <p className="text-base font-semibold">{r.title}</p>
                <Badge
                  variant={
                    r.impact === "high" ? "success" : r.impact === "medium" ? "info" : "neutral"
                  }
                  className="text-xs"
                >
                  {t(IMPACT_KEYS[r.impact])}
                </Badge>
              </div>
              <p className="text-xs text-muted-foreground leading-relaxed">{r.detail}</p>
            </li>
          ))}
        </ul>
      ) : null}
    </Card>
  );
}

function RiskCard({ dealId }: { dealId: string }) {
  const { t } = useTranslation("crm");
  const q = useDealRisk(dealId);
  return (
    <Card className="p-4">
      <div className="flex items-center gap-2 mb-3">
        <AlertTriangle className="w-4 h-4 text-orange-500" />
        <h4 className="text-md font-semibold">{t("dealAi.risk.title")}</h4>
      </div>
      {q.isLoading ? (
        <LoadingBlock lines={5} />
      ) : q.isError ? (
        <ErrorBlock error={q.error} onRetry={() => q.refetch()} />
      ) : q.data ? (
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <div>
              <div className="text-3xl font-bold ">{q.data.score}</div>
              <div className="text-xs text-muted-foreground">{t("dealAi.risk.scoreLabel")}</div>
            </div>
            <Badge variant={RISK_VARIANT[q.data.level] ?? "neutral"}>
              {t(RISK_LEVEL_KEYS[q.data.level])}
            </Badge>
          </div>
          <div className="space-y-2">
            {q.data.factors?.map((f, i) => (
              <div key={i} className="border rounded-control p-2.5">
                <div className="flex items-center justify-between mb-1">
                  <p className="text-base font-semibold">{f.title}</p>
                  <Badge variant={RISK_VARIANT[f.severity] ?? "neutral"} className="text-xs">
                    {t(RISK_LEVEL_KEYS[f.severity])}
                  </Badge>
                </div>
                <p className="text-xs text-muted-foreground">{f.detail}</p>
              </div>
            ))}
          </div>
          {q.data.mitigations?.length > 0 && (
            <div className="pt-2 border-t">
              <p className="text-xs font-semibold mb-1.5">{t("dealAi.risk.mitigations")}</p>
              <ul className="space-y-1">
                {q.data.mitigations.map((m, i) => (
                  <li key={i} className="flex items-start gap-1.5 text-xs">
                    <ChevronRight className="w-3 h-3 mt-0.5 text-emerald-500 flex-shrink-0" />
                    <span>{m}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      ) : null}
    </Card>
  );
}

function NextBestActionCard({ dealId }: { dealId: string }) {
  const { t } = useTranslation("crm");
  const q = useNextBestAction(dealId);
  return (
    <Card className="p-4">
      <div className="flex items-center gap-2 mb-3">
        <Target className="w-4 h-4 text-fuchsia-500" />
        <h4 className="text-md font-semibold">{t("dealAi.nextBestAction.title")}</h4>
      </div>
      {q.isLoading ? (
        <LoadingBlock />
      ) : q.isError ? (
        <ErrorBlock error={q.error} onRetry={() => q.refetch()} />
      ) : q.data ? (
        <ul className="space-y-2">
          {q.data.actions?.map((a, i) => {
            const meta = URGENCY_META[a.urgency] ?? URGENCY_META.later;
            const Icon = meta.icon;
            return (
              <li key={i} className="border rounded-control p-2.5">
                <div className="flex items-start justify-between gap-2 mb-1">
                  <p className="text-base font-medium flex-1">{a.title}</p>
                  <div className={cn("flex items-center gap-1 text-xs font-medium", meta.cls)}>
                    <Icon className="w-3 h-3" /> {t(meta.labelKey)}
                  </div>
                </div>
                <p className="text-xs text-muted-foreground mb-1.5">{a.reason}</p>
                <Badge variant="outline" className="text-xs">
                  {t(ACTION_CHANNEL_KEYS[a.channel])}
                </Badge>
              </li>
            );
          })}
        </ul>
      ) : null}
    </Card>
  );
}

function FollowUpsCard({ dealId }: { dealId: string }) {
  const { t } = useTranslation("crm");
  const q = useFollowUps(dealId);
  return (
    <Card className="p-4">
      <div className="flex items-center gap-2 mb-3">
        <Clock className="w-4 h-4 text-blue-500" />
        <h4 className="text-md font-semibold">{t("dealAi.followUps.title")}</h4>
      </div>
      {q.isLoading ? (
        <LoadingBlock />
      ) : q.isError ? (
        <ErrorBlock error={q.error} onRetry={() => q.refetch()} />
      ) : q.data ? (
        <ul className="space-y-2">
          {q.data.suggestions?.map((s, i) => (
            <li key={i} className="border rounded-control p-2.5">
              <div className="flex items-center justify-between gap-2 mb-1">
                <p className="text-base font-semibold">{s.subject}</p>
                <span className="text-xs text-muted-foreground">{s.whenLabel}</span>
              </div>
              <p className="text-xs text-muted-foreground">{s.preview}</p>
            </li>
          ))}
        </ul>
      ) : null}
    </Card>
  );
}

function DraftCard({ dealId }: { dealId: string }) {
  const { t } = useTranslation(["crm", "common"]);
  const [channel, setChannel] = useState<"email" | "whatsapp">("email");
  const [tone, setTone] = useState<"friendly" | "professional" | "urgent" | "casual" | "formal">(
    "professional",
  );
  const [intent, setIntent] = useState("");
  const [copied, setCopied] = useState(false);
  const m = useDraftMessage();

  const onGenerate = () => {
    if (!intent.trim()) {
      toast.error(t("dealAi.draft.errors.intentRequired"));
      return;
    }
    m.mutate({ dealId, channel, intent, tone });
  };

  const doCopy = async () => {
    const text = [
      m.data?.subject ? t("dealAi.draft.subjectPrefix", { subject: m.data.subject }) : "",
      m.data?.body ?? "",
    ]
      .filter(Boolean)
      .join("\n\n");
    await navigator.clipboard.writeText(text);
    setCopied(true);
    toast.success(t("dealAi.draft.toasts.copied"));
    setTimeout(() => setCopied(false), 1500);
  };

  return (
    <Card className="p-4 space-y-3">
      <div className="flex items-center gap-2">
        {channel === "email" ? (
          <Send className="w-4 h-4 text-blue-500" />
        ) : (
          <MessageCircle className="w-4 h-4 text-emerald-500" />
        )}
        <h4 className="text-md font-semibold">
          {channel === "email" ? t("dealAi.draft.titleEmail") : t("dealAi.draft.titleWhatsapp")}
        </h4>
      </div>
      <div className="grid grid-cols-2 gap-2">
        <Select value={channel} onValueChange={(v) => setChannel(v as "email" | "whatsapp")}>
          <SelectTrigger>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="email">{t("dealAi.draft.channels.email")}</SelectItem>
            <SelectItem value="whatsapp">WhatsApp</SelectItem>
          </SelectContent>
        </Select>
        <Select value={tone} onValueChange={(v) => setTone(v as typeof tone)}>
          <SelectTrigger>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="professional">{t(TONE_KEYS.professional)}</SelectItem>
            <SelectItem value="friendly">{t(TONE_KEYS.friendly)}</SelectItem>
            <SelectItem value="urgent">{t(TONE_KEYS.urgent)}</SelectItem>
            <SelectItem value="casual">{t(TONE_KEYS.casual)}</SelectItem>
            <SelectItem value="formal">{t(TONE_KEYS.formal)}</SelectItem>
          </SelectContent>
        </Select>
      </div>
      <Input
        placeholder={t("dealAi.draft.intentPlaceholder")}
        value={intent}
        onChange={(e) => setIntent(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter" && !e.shiftKey && !m.isPending) {
            e.preventDefault();
            onGenerate();
          }
        }}
      />
      <Button onClick={onGenerate} disabled={m.isPending} className="w-full">
        {m.isPending ? (
          <>
            <Loader2 className="w-3.5 h-3.5 mr-1.5 animate-spin" /> {t("dealAi.draft.drafting")}
          </>
        ) : (
          <>
            <Sparkles className="w-3.5 h-3.5 mr-1.5" /> {t("dealAi.draft.generate")}
          </>
        )}
      </Button>
      {m.isError && <ErrorBlock error={m.error} />}
      {m.data && (
        <div className="border rounded-control p-3 space-y-2 bg-muted/30">
          {m.data.subject && (
            <div>
              <div className="uppercase text-[11px] text-muted-foreground mb-0.5">
                {t("dealAi.draft.subject")}
              </div>
              <div className="text-base font-semibold">{m.data.subject}</div>
            </div>
          )}
          <div>
            <div className="uppercase text-[11px] text-muted-foreground mb-0.5">
              {t("dealAi.draft.message")}
            </div>
            <div className="text-base whitespace-pre-wrap leading-relaxed">{m.data.body}</div>
          </div>
          <div className="flex justify-end">
            <Button size="sm" variant="outline" onClick={doCopy}>
              {copied ? (
                <Check className="w-3.5 h-3.5 mr-1.5" />
              ) : (
                <Copy className="w-3.5 h-3.5 mr-1.5" />
              )}
              {copied ? t("common:actions.copied") : t("common:actions.copy")}
            </Button>
          </div>
        </div>
      )}
    </Card>
  );
}

function ProposalCard({ dealId }: { dealId: string }) {
  const { t } = useTranslation("crm");
  const q = useProposalSuggestions(dealId);
  return (
    <Card className="p-4">
      <div className="flex items-center gap-2 mb-3">
        <FileText className="w-4 h-4 text-purple-500" />
        <h4 className="text-md font-semibold">{t("dealAi.proposal.title")}</h4>
      </div>
      {q.isLoading ? (
        <LoadingBlock lines={5} />
      ) : q.isError ? (
        <ErrorBlock error={q.error} onRetry={() => q.refetch()} />
      ) : q.data ? (
        <ScrollArea className="max-h-96">
          <div className="space-y-3 pr-3">
            <div>
              <p className="uppercase text-[11px] text-muted-foreground mb-1">
                {t("dealAi.proposal.angle")}
              </p>
              <p className="text-base">{q.data.angle}</p>
            </div>
            <div>
              <p className="uppercase text-[11px] text-muted-foreground mb-1">
                {t("dealAi.proposal.valueProps")}
              </p>
              <ul className="space-y-1">
                {q.data.valueProps?.map((v, i) => (
                  <li key={i} className="text-xs flex items-start gap-1.5">
                    <ChevronRight className="w-3 h-3 mt-0.5 text-purple-500" /> {v}
                  </li>
                ))}
              </ul>
            </div>
            <div>
              <p className="uppercase text-[11px] text-muted-foreground mb-1">
                {t("dealAi.proposal.pricingApproach")}
              </p>
              <p className="text-base">{q.data.pricingApproach}</p>
            </div>
            <div>
              <p className="uppercase text-[11px] text-muted-foreground mb-1">
                {t("dealAi.proposal.objections")}
              </p>
              <ul className="space-y-1">
                {q.data.objectionsToPrepareFor?.map((v, i) => (
                  <li key={i} className="text-xs flex items-start gap-1.5">
                    <AlertTriangle className="w-3 h-3 mt-0.5 text-orange-500" /> {v}
                  </li>
                ))}
              </ul>
            </div>
            <div>
              <p className="uppercase text-[11px] text-muted-foreground mb-1">
                {t("dealAi.proposal.bundleIdeas")}
              </p>
              <ul className="space-y-1">
                {q.data.bundleIdeas?.map((v, i) => (
                  <li key={i} className="text-xs flex items-start gap-1.5">
                    <Sparkles className="w-3 h-3 mt-0.5 text-fuchsia-500" /> {v}
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </ScrollArea>
      ) : null}
    </Card>
  );
}

function CoachingCard({ dealId }: { dealId: string }) {
  const { t } = useTranslation("crm");
  const q = useCoaching(dealId);
  return (
    <Card className="p-4">
      <div className="flex items-center gap-2 mb-3">
        <GraduationCap className="w-4 h-4 text-indigo-500" />
        <h4 className="text-md font-semibold">{t("dealAi.coaching.title")}</h4>
      </div>
      {q.isLoading ? (
        <LoadingBlock lines={5} />
      ) : q.isError ? (
        <ErrorBlock error={q.error} onRetry={() => q.refetch()} />
      ) : q.data ? (
        <div className="space-y-3">
          <CoachSection
            title={t("dealAi.coaching.strengths")}
            items={q.data.strengths}
            tint="emerald"
          />
          <CoachSection
            title={t("dealAi.coaching.improvements")}
            items={q.data.improvements}
            tint="amber"
          />
          <div>
            <p className="uppercase text-[11px] text-muted-foreground mb-1">
              {t("dealAi.coaching.scriptTip")}
            </p>
            <p className="text-base leading-relaxed italic border-l-2 border-indigo-500 pl-3">
              {q.data.scriptTip}
            </p>
          </div>
          <CoachSection
            title={t("dealAi.coaching.metricsToWatch")}
            items={q.data.metricsToWatch}
            tint="blue"
          />
        </div>
      ) : null}
    </Card>
  );
}

function CoachSection({
  title,
  items,
  tint,
}: {
  title: string;
  items?: string[];
  tint: "emerald" | "amber" | "blue";
}) {
  if (!items?.length) return null;
  const dot = { emerald: "bg-emerald-500", amber: "bg-amber-500", blue: "bg-blue-500" }[tint];
  return (
    <div>
      <p className="uppercase text-[11px] text-muted-foreground mb-1">{title}</p>
      <ul className="space-y-1">
        {items.map((v, i) => (
          <li key={i} className="text-xs flex items-start gap-1.5">
            <span className={cn("w-1.5 h-1.5 rounded-full mt-1.5", dot)} /> {v}
          </li>
        ))}
      </ul>
    </div>
  );
}

function CrmNoteCard({ dealId }: { dealId: string }) {
  const { t } = useTranslation(["crm", "common"]);
  const [event, setEvent] = useState("");
  const [note, setNote] = useState("");
  const m = useGenerateCrmNote();
  const [copied, setCopied] = useState(false);

  const onGenerate = () => {
    if (!event.trim()) {
      toast.error(t("dealAi.note.errors.eventRequired"));
      return;
    }
    m.mutate(
      { dealId, event },
      {
        onSuccess: (r) => setNote(r.note),
        onError: (e) =>
          toast.error(e instanceof Error ? e.message : t("dealAi.note.errors.generateFailed")),
      },
    );
  };

  const doCopy = async () => {
    await navigator.clipboard.writeText(note);
    setCopied(true);
    toast.success(t("dealAi.note.toasts.copied"));
    setTimeout(() => setCopied(false), 1500);
  };

  return (
    <Card className="p-4 space-y-3">
      <div className="flex items-center gap-2">
        <LineChart className="w-4 h-4 text-cyan-500" />
        <h4 className="text-md font-semibold">{t("dealAi.note.title")}</h4>
      </div>
      <Input
        placeholder={t("dealAi.note.eventPlaceholder")}
        value={event}
        onChange={(e) => setEvent(e.target.value)}
      />
      <Button onClick={onGenerate} disabled={m.isPending} className="w-full">
        {m.isPending ? (
          <>
            <Loader2 className="w-3.5 h-3.5 mr-1.5 animate-spin" /> {t("dealAi.note.generating")}
          </>
        ) : (
          <>
            <Sparkles className="w-3.5 h-3.5 mr-1.5" /> {t("dealAi.note.generate")}
          </>
        )}
      </Button>
      {note && (
        <>
          <Textarea value={note} onChange={(e) => setNote(e.target.value)} rows={6} />
          <div className="flex justify-end">
            <Button size="sm" variant="outline" onClick={doCopy}>
              {copied ? (
                <Check className="w-3.5 h-3.5 mr-1.5" />
              ) : (
                <Copy className="w-3.5 h-3.5 mr-1.5" />
              )}
              {copied ? t("common:actions.copied") : t("common:actions.copy")}
            </Button>
          </div>
        </>
      )}
    </Card>
  );
}
