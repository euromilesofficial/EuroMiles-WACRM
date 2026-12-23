import { useMutation } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useNavigate } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { toast } from "sonner";
import {
  analyzeOmnichannel,
  aiSearchTimeline,
  summarizeTimeline,
  translateText,
  saveCrmNote,
  type OmnichannelInsight,
} from "@/lib/ai/omnichannel.functions";
import { supabase } from "@/integrations/supabase/client";
import { COMMON_LANGUAGES, WORLD_LANGUAGES } from "@/lib/i18n/locale-data";
import { useZonedDateFormatter } from "@/hooks/use-timezone";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { Progress } from "@/components/ui/progress";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Sparkles,
  TrendingUp,
  AlertTriangle,
  Search,
  Languages,
  StickyNote,
  MessageSquareText,
  Target,
  Activity,
  Clock,
  Send,
  Copy,
  Save,
} from "lucide-react";
import { useTranslation } from "react-i18next";
import { cn } from "@/lib/utils";

interface Props {
  workspaceId: string;
  contactId: string;
  contactName?: string;
}

type PeriodOption = "week" | "month" | "quarter" | "all";

const COMMON_LANG_SET = new Set<string>(COMMON_LANGUAGES);

const priorityBadgeVariant: Record<string, "neutral" | "info" | "warning" | "danger"> = {
  low: "neutral",
  medium: "info",
  high: "warning",
  urgent: "danger",
};

const sentimentColor: Record<string, string> = {
  positive: "text-emerald-600 dark:text-emerald-400",
  neutral: "text-muted-foreground",
  mixed: "text-amber-600 dark:text-amber-400",
  negative: "text-destructive",
};

const healthColor: Record<string, string> = {
  excellent: "text-emerald-600 dark:text-emerald-400",
  good: "text-primary",
  at_risk: "text-amber-600 dark:text-amber-400",
  critical: "text-destructive",
};

export function AIOmnichannelPanel({ workspaceId, contactId, contactName }: Props) {
  const { t: tx } = useTranslation("channels");
  const navigate = useNavigate();
  const fmtZoned = useZonedDateFormatter();
  const analyzeFn = useServerFn(analyzeOmnichannel);
  const searchFn = useServerFn(aiSearchTimeline);
  const summaryFn = useServerFn(summarizeTimeline);
  const translateFn = useServerFn(translateText);
  const saveNoteFn = useServerFn(saveCrmNote);

  const [insight, setInsight] = useState<OmnichannelInsight | null>(null);
  const [searchQ, setSearchQ] = useState("");
  const [searchResult, setSearchResult] = useState<{
    answer: string;
    matches: { at: string; channel: string; excerpt: string }[];
  } | null>(null);
  const [period, setPeriod] = useState<PeriodOption>("month");
  const [rollup, setRollup] = useState<{
    summary: string;
    highlights: string[];
    channels: string[];
    events: number;
  } | null>(null);
  const [translateSrc, setTranslateSrc] = useState("");
  const [translateTarget, setTranslateTarget] = useState("en");
  const [translateOut, setTranslateOut] = useState("");
  const [openingInbox, setOpeningInbox] = useState(false);

  const { commonLangs, otherLangs } = useMemo(() => {
    const byCode = new Map(WORLD_LANGUAGES.map((l) => [l.code, l]));
    const common = COMMON_LANGUAGES.map((c) => byCode.get(c)).filter(
      (x): x is (typeof WORLD_LANGUAGES)[number] => Boolean(x),
    );
    const other = WORLD_LANGUAGES.filter((l) => !COMMON_LANG_SET.has(l.code));
    return { commonLangs: common, otherLangs: other };
  }, []);

  const analyze = useMutation({
    mutationFn: () => analyzeFn({ data: { workspaceId, contactId, limit: 200 } }),
    onSuccess: (r) => setInsight(r),
    onError: (e: Error) => toast.error(e.message),
  });
  const search = useMutation({
    mutationFn: () => searchFn({ data: { workspaceId, contactId, query: searchQ, limit: 200 } }),
    onSuccess: (r) => setSearchResult(r),
    onError: (e: Error) => toast.error(e.message),
  });
  const rollupM = useMutation({
    mutationFn: () => summaryFn({ data: { workspaceId, contactId, period, limit: 300 } }),
    onSuccess: (r) => setRollup(r),
    onError: (e: Error) => toast.error(e.message),
  });
  const translate = useMutation({
    mutationFn: () =>
      translateFn({ data: { workspaceId, text: translateSrc, targetLanguage: translateTarget } }),
    onSuccess: (r) => setTranslateOut(r.text),
    onError: (e: Error) => toast.error(e.message),
  });
  const saveNote = useMutation({
    mutationFn: (body: string) => saveNoteFn({ data: { workspaceId, contactId, body } }),
    onSuccess: () => toast.success(tx("aIOmnichannelPanel.toastCrmNoteSaved")),
    onError: (e: Error) => toast.error(e.message),
  });

  const copy = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      toast.success(tx("aIOmnichannelPanel.toastCopied"));
    } catch {
      toast.error("Unable to copy to clipboard");
    }
  };

  const sendReplyToInbox = async (text: string, preferredChannel: string) => {
    setOpeningInbox(true);
    try {
      try {
        await navigator.clipboard.writeText(text);
      } catch {
        /* ignore clipboard restrictions */
      }
      const { data: convos } = await supabase
        .from("conversations")
        .select("id, channel")
        .eq("workspace_id", workspaceId)
        .eq("contact_id", contactId)
        .order("updated_at", { ascending: false })
        .limit(10);

      const list = (convos ?? []) as Array<{ id: string; channel: string | null }>;
      const match =
        list.find((c) => c.channel?.toLowerCase() === preferredChannel.toLowerCase()) ?? list[0];

      toast.success(tx("aIOmnichannelPanel.toastReplyReadyInInbox"));
      navigate({
        to: "/inbox",
        search: match?.id ? { conversationId: match.id } : contactName ? { q: contactName } : {},
      });
    } finally {
      setOpeningInbox(false);
    }
  };

  return (
    <Card className="flex h-full min-h-[460px] lg:min-h-0 flex-col overflow-hidden">
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--hairline)] px-5 py-3.5 shrink-0">
        <div className="flex items-center gap-3 min-w-0">
          <span className="flex size-9 shrink-0 items-center justify-center rounded-[12px] badge-soft-brand">
            <Sparkles className="size-4" />
          </span>
          <div className="min-w-0">
            <div className="text-base font-semibold truncate">
              {tx("aIOmnichannelPanel.omnichannelAi")}
            </div>
            <div className="text-xs text-muted-foreground truncate">
              {contactName
                ? `Understanding ${contactName} across every channel`
                : "Unified customer intelligence"}
            </div>
          </div>
        </div>
        <Button size="sm" onClick={() => analyze.mutate()} disabled={analyze.isPending}>
          <Sparkles className="size-3.5" />
          {analyze.isPending ? "Analyzing..." : insight ? "Re-analyze" : "Analyze"}
        </Button>
      </header>

      <Tabs defaultValue="insight" className="flex flex-1 min-h-0 flex-col">
        <div className="px-5 pt-3.5 pb-1 shrink-0">
          <TabsList className="grid w-full grid-cols-5">
            <TabsTrigger value="insight">
              <Activity className="size-3.5" />
              {tx("aIOmnichannelPanel.insight")}
            </TabsTrigger>
            <TabsTrigger value="replies">
              <MessageSquareText className="size-3.5" />
              {tx("aIOmnichannelPanel.replies")}
            </TabsTrigger>
            <TabsTrigger value="search">
              <Search className="size-3.5" />
              {tx("aIOmnichannelPanel.search")}
            </TabsTrigger>
            <TabsTrigger value="rollup">
              <Clock className="size-3.5" />
              {tx("aIOmnichannelPanel.rollup")}
            </TabsTrigger>
            <TabsTrigger value="translate">
              <Languages className="size-3.5" />
              {tx("aIOmnichannelPanel.translate")}
            </TabsTrigger>
          </TabsList>
        </div>

        <ScrollArea className="flex-1 min-h-0">
          <TabsContent value="insight" className="m-0 p-5 space-y-4">
            {analyze.isPending && !insight ? (
              <div className="space-y-3">
                <Skeleton className="h-24 w-full rounded-[14px]" />
                <Skeleton className="h-16 w-full rounded-[14px]" />
                <Skeleton className="h-28 w-full rounded-[14px]" />
              </div>
            ) : !insight ? (
              <div className="rounded-[14px] border border-dashed border-[var(--control-border)] bg-[var(--bg-layer-1)]/60 px-6 py-12 text-center">
                <span className="mx-auto mb-3 flex size-10 items-center justify-center rounded-[12px] badge-soft-brand">
                  <Sparkles className="size-5" />
                </span>
                <p className="mx-auto max-w-md text-xs leading-relaxed text-muted-foreground">
                  {tx("aIOmnichannelPanel.runAnalysisToSeeSummary")}
                </p>
              </div>
            ) : (
              <>
                <section className="rounded-[14px] border border-[var(--hairline)] bg-[var(--bg-layer-1)]/70 p-4 space-y-3">
                  <div className="flex flex-wrap gap-1.5">
                    <Badge variant={priorityBadgeVariant[insight.priority] ?? "neutral"}>
                      {insight.priority}
                    </Badge>
                    <Badge variant="outline" className={sentimentColor[insight.sentiment]}>
                      {insight.sentiment}
                    </Badge>
                    <Badge variant="outline">
                      {tx("aIOmnichannelPanel.intentTag", { intent: insight.intent })}
                    </Badge>
                    <Badge variant="outline">
                      {tx("aIOmnichannelPanel.languageTag", { language: insight.language })}
                    </Badge>
                    <Badge variant="outline">
                      {tx("aIOmnichannelPanel.events", { eventsAnalyzed: insight.eventsAnalyzed })}
                    </Badge>
                    {insight.channelsUsed.map((c) => (
                      <Badge key={c} variant="secondary">
                        {c}
                      </Badge>
                    ))}
                  </div>
                  <p className="text-[13.5px] leading-relaxed text-foreground">{insight.summary}</p>
                </section>

                <section className="rounded-[14px] border border-[var(--hairline)] bg-[var(--bg-layer-1)]/70 p-4 space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="micro-label text-muted-foreground">
                      {tx("aIOmnichannelPanel.customerHealth")}
                    </span>
                    <span
                      className={cn(
                        "text-base font-semibold tabular-nums",
                        healthColor[insight.healthLabel],
                      )}
                    >
                      {insight.health}/100 · {insight.healthLabel.replace("_", " ")}
                    </span>
                  </div>
                  <Progress value={insight.health} className="h-2" />
                </section>

                <section className="rounded-[14px] border border-[var(--brand-border)] bg-[var(--brand-soft)]/50 p-4 space-y-1.5">
                  <div className="flex items-center gap-1.5 micro-label text-foreground">
                    <Target className="size-3.5 text-primary" />
                    {tx("aIOmnichannelPanel.nextBestAction")}
                  </div>
                  <div className="text-[15px] font-semibold leading-snug text-foreground">
                    {insight.nextAction.action}
                  </div>
                  <div className="text-xs font-medium text-muted-foreground">
                    {tx("aIOmnichannelPanel.via", {
                      channel: insight.nextAction.channel,
                      when: insight.nextAction.when,
                    })}
                  </div>
                  <p className="text-xs leading-relaxed text-muted-foreground pt-0.5">
                    {insight.nextAction.reason}
                  </p>
                </section>

                {(insight.risks.length > 0 || insight.opportunities.length > 0) && (
                  <div
                    className={cn(
                      "grid gap-3.5",
                      insight.risks.length > 0 && insight.opportunities.length > 0
                        ? "xl:grid-cols-2"
                        : "grid-cols-1",
                    )}
                  >
                    {insight.risks.length > 0 && (
                      <section className="rounded-[14px] border border-[var(--hairline)] bg-[var(--bg-layer-1)]/70 p-4 space-y-2.5">
                        <div className="flex items-center gap-1.5 micro-label text-muted-foreground">
                          <AlertTriangle className="size-3.5 text-destructive" />
                          {tx("aIOmnichannelPanel.risks")}
                        </div>
                        <ul className="space-y-2">
                          {insight.risks.map((r, i) => (
                            <li
                              key={i}
                              className="rounded-[12px] border border-[var(--hairline)] bg-background/85 p-3 text-base"
                            >
                              <div className="flex items-center justify-between gap-2">
                                <span className="font-medium leading-snug">{r.label}</span>
                                <Badge
                                  variant={r.severity === "high" ? "danger" : "outline"}
                                  size="xs"
                                >
                                  {r.severity}
                                </Badge>
                              </div>
                              <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
                                {r.reason}
                              </p>
                            </li>
                          ))}
                        </ul>
                      </section>
                    )}

                    {insight.opportunities.length > 0 && (
                      <section className="rounded-[14px] border border-[var(--hairline)] bg-[var(--bg-layer-1)]/70 p-4 space-y-2.5">
                        <div className="flex items-center gap-1.5 micro-label text-muted-foreground">
                          <TrendingUp className="size-3.5 text-emerald-600" />
                          {tx("aIOmnichannelPanel.opportunities")}
                        </div>
                        <ul className="space-y-2">
                          {insight.opportunities.map((o, i) => (
                            <li
                              key={i}
                              className="rounded-[12px] border border-[var(--hairline)] bg-background/85 p-3 text-base"
                            >
                              <div className="flex items-center justify-between gap-2">
                                <span className="font-medium leading-snug">{o.label}</span>
                                <Badge variant="success" size="xs">
                                  {o.value}
                                </Badge>
                              </div>
                              <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
                                {o.reason}
                              </p>
                            </li>
                          ))}
                        </ul>
                      </section>
                    )}
                  </div>
                )}

                <section className="rounded-[14px] border border-[var(--hairline)] bg-[var(--bg-layer-1)]/70 p-4 space-y-1.5">
                  <div className="micro-label text-muted-foreground">
                    {tx("aIOmnichannelPanel.customerJourney")}
                  </div>
                  <p className="text-[13.5px] leading-relaxed text-muted-foreground">
                    {insight.journey}
                  </p>
                </section>

                <section className="rounded-[14px] border border-[var(--hairline)] bg-[var(--bg-layer-1)]/70 p-4 space-y-3">
                  <div className="micro-label text-muted-foreground">
                    {tx("aIOmnichannelPanel.leadQualification")}
                  </div>
                  <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 text-xs">
                    <div className="rounded-[10px] border border-[var(--hairline)] bg-background/85 px-3 py-2">
                      <span className="block text-[11px] text-muted-foreground">
                        {tx("aIOmnichannelPanel.bantStage")}
                      </span>
                      <span className="font-semibold capitalize">
                        {insight.qualification.stage}
                      </span>
                    </div>
                    <div className="rounded-[10px] border border-[var(--hairline)] bg-background/85 px-3 py-2">
                      <span className="block text-[11px] text-muted-foreground">
                        {tx("aIOmnichannelPanel.bantScore")}
                      </span>
                      <span className="font-semibold tabular-nums">
                        {insight.qualification.score}/100
                      </span>
                    </div>
                    <div className="rounded-[10px] border border-[var(--hairline)] bg-background/85 px-3 py-2">
                      <span className="block text-[11px] text-muted-foreground">
                        {tx("aIOmnichannelPanel.bantBudget")}
                      </span>
                      <span className="font-semibold">{insight.qualification.budget}</span>
                    </div>
                    <div className="rounded-[10px] border border-[var(--hairline)] bg-background/85 px-3 py-2">
                      <span className="block text-[11px] text-muted-foreground">
                        {tx("aIOmnichannelPanel.bantAuthority")}
                      </span>
                      <span className="font-semibold">{insight.qualification.authority}</span>
                    </div>
                    <div className="rounded-[10px] border border-[var(--hairline)] bg-background/85 px-3 py-2">
                      <span className="block text-[11px] text-muted-foreground">
                        {tx("aIOmnichannelPanel.bantNeed")}
                      </span>
                      <span className="font-semibold">{insight.qualification.need}</span>
                    </div>
                    <div className="rounded-[10px] border border-[var(--hairline)] bg-background/85 px-3 py-2">
                      <span className="block text-[11px] text-muted-foreground">
                        {tx("aIOmnichannelPanel.bantTimeline")}
                      </span>
                      <span className="font-semibold">{insight.qualification.timeline}</span>
                    </div>
                  </div>
                  <p className="text-xs leading-relaxed text-muted-foreground">
                    {insight.qualification.reasoning}
                  </p>
                </section>

                {insight.crmNote && (
                  <section className="rounded-[14px] border border-[var(--hairline)] bg-[var(--bg-layer-1)]/70 p-4 space-y-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5 micro-label text-muted-foreground">
                        <StickyNote className="size-3.5" />
                        {tx("aIOmnichannelPanel.aiGeneratedCrmNote")}
                      </div>
                      <div className="flex items-center gap-2">
                        <Button
                          size="xs"
                          variant="outline"
                          className="h-8 gap-1.5 rounded-[8px] px-2.5"
                          onClick={() => copy(insight.crmNote)}
                        >
                          <Copy className="size-3.5" />
                          <span>{tx("aIOmnichannelPanel.copy")}</span>
                        </Button>
                        <Button
                          size="xs"
                          variant="brand"
                          className="h-8 gap-1.5 rounded-[8px] px-2.5"
                          onClick={() => saveNote.mutate(insight.crmNote)}
                          disabled={saveNote.isPending}
                        >
                          <Save className="size-3.5" />
                          <span>{tx("aIOmnichannelPanel.save")}</span>
                        </Button>
                      </div>
                    </div>
                    <p className="text-base leading-relaxed whitespace-pre-wrap">{insight.crmNote}</p>
                  </section>
                )}
              </>
            )}
          </TabsContent>

          <TabsContent value="replies" className="m-0 p-5 space-y-3">
            {!insight ? (
              <div className="rounded-[14px] border border-dashed border-[var(--control-border)] bg-[var(--bg-layer-1)]/60 px-6 py-12 text-center text-xs text-muted-foreground">
                {tx("aIOmnichannelPanel.runAnalysisToSeeSuggested")}
              </div>
            ) : insight.suggestedReplies.length === 0 ? (
              <div className="rounded-[14px] border border-dashed border-[var(--control-border)] bg-[var(--bg-layer-1)]/60 px-6 py-12 text-center text-xs text-muted-foreground">
                {tx("aIOmnichannelPanel.noReplySuggestionsAvailable")}
              </div>
            ) : (
              insight.suggestedReplies.map((r, i) => (
                <div
                  key={i}
                  className="rounded-[14px] border border-[var(--hairline)] bg-[var(--bg-layer-1)]/70 p-4 space-y-2.5"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5">
                      <Badge variant="secondary">{r.channel}</Badge>
                      <Badge variant="outline">{r.tone}</Badge>
                    </div>
                    <div className="flex items-center gap-2">
                      <Button
                        size="xs"
                        variant="outline"
                        className="h-8 gap-1.5 rounded-[8px] px-2.5"
                        onClick={() => copy(r.text)}
                      >
                        <Copy className="size-3.5" />
                        <span>{tx("aIOmnichannelPanel.copy")}</span>
                      </Button>
                      <Button
                        size="xs"
                        variant="brand"
                        className="h-8 gap-1.5 rounded-[8px] px-2.5"
                        onClick={() => sendReplyToInbox(r.text, r.channel)}
                        disabled={openingInbox}
                      >
                        <Send className="size-3.5" />
                        <span>{tx("aIOmnichannelPanel.openInInbox")}</span>
                      </Button>
                    </div>
                  </div>
                  <p className="text-base leading-relaxed whitespace-pre-wrap">{r.text}</p>
                </div>
              ))
            )}
          </TabsContent>

          <TabsContent value="search" className="m-0 p-5 space-y-4">
            <div className="flex items-center gap-2">
              <Input
                className="h-10"
                placeholder={tx("aIOmnichannelPanel.askAnythingAboutThisCustomer")}
                value={searchQ}
                onChange={(e) => setSearchQ(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && searchQ.trim().length > 1 && search.mutate()}
              />
              <Button
                className="h-10 shrink-0 px-4"
                onClick={() => search.mutate()}
                disabled={search.isPending || searchQ.trim().length < 2}
              >
                <Search className="size-4" />
                <span>{tx("aIOmnichannelPanel.search")}</span>
              </Button>
            </div>
            {!searchResult ? (
              <div className="rounded-[14px] border border-dashed border-[var(--control-border)] bg-[var(--bg-layer-1)]/60 px-6 py-10 text-center text-xs text-muted-foreground">
                {tx("aIOmnichannelPanel.searchTimelineHint")}
              </div>
            ) : (
              <div className="space-y-3">
                <div className="rounded-[14px] border border-[var(--brand-border)] bg-[var(--brand-soft)]/45 p-4">
                  <p className="text-base leading-relaxed">{searchResult.answer}</p>
                </div>
                {searchResult.matches.map((m, i) => (
                  <div
                    key={i}
                    className="rounded-[14px] border border-[var(--hairline)] bg-[var(--bg-layer-1)]/70 p-3.5 text-xs space-y-1.5"
                  >
                    <div className="flex items-center justify-between gap-2 text-muted-foreground">
                      <Badge variant="secondary" size="xs">
                        {m.channel}
                      </Badge>
                      <span className="tabular-nums">
                        {fmtZoned(new Date(m.at), { dateStyle: "medium", timeStyle: "short" })}
                      </span>
                    </div>
                    <p className="text-base leading-relaxed text-foreground">{m.excerpt}</p>
                  </div>
                ))}
              </div>
            )}
          </TabsContent>

          <TabsContent value="rollup" className="m-0 p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-[14px] border border-[var(--hairline)] bg-[var(--bg-layer-1)]/70 p-3">
              <div className="flex items-center gap-2.5">
                <Label className="text-xs font-medium text-muted-foreground whitespace-nowrap">
                  {tx("aIOmnichannelPanel.selectPeriod")}
                </Label>
                <Select value={period} onValueChange={(v) => setPeriod(v as PeriodOption)}>
                  <SelectTrigger className="h-9 w-[210px]">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="week">{tx("aIOmnichannelPanel.periodWeek")}</SelectItem>
                    <SelectItem value="month">{tx("aIOmnichannelPanel.periodMonth")}</SelectItem>
                    <SelectItem value="quarter">
                      {tx("aIOmnichannelPanel.periodQuarter")}
                    </SelectItem>
                    <SelectItem value="all">{tx("aIOmnichannelPanel.periodAll")}</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <Button size="sm" onClick={() => rollupM.mutate()} disabled={rollupM.isPending}>
                <Sparkles className="size-3.5" />
                {rollupM.isPending
                  ? tx("aIOmnichannelPanel.summarizing")
                  : tx("aIOmnichannelPanel.summarize")}
              </Button>
            </div>

            {!rollup ? (
              <div className="rounded-[14px] border border-dashed border-[var(--control-border)] bg-[var(--bg-layer-1)]/60 px-6 py-10 text-center text-xs text-muted-foreground">
                {tx("aIOmnichannelPanel.runRollupToSeeSummary")}
              </div>
            ) : (
              <div className="rounded-[14px] border border-[var(--hairline)] bg-[var(--bg-layer-1)]/70 p-4 space-y-3">
                <div className="flex flex-wrap gap-1.5">
                  <Badge variant="outline">
                    {tx("aIOmnichannelPanel.events2", { events: rollup.events })}
                  </Badge>
                  {rollup.channels.map((c) => (
                    <Badge key={c} variant="secondary">
                      {c}
                    </Badge>
                  ))}
                </div>
                <p className="text-base leading-relaxed">{rollup.summary}</p>
                {rollup.highlights.length > 0 && (
                  <ul className="space-y-1.5 list-disc pl-5 text-base text-muted-foreground">
                    {rollup.highlights.map((h, i) => (
                      <li key={i}>{h}</li>
                    ))}
                  </ul>
                )}
              </div>
            )}
          </TabsContent>

          <TabsContent value="translate" className="m-0 p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-[14px] border border-[var(--hairline)] bg-[var(--bg-layer-1)]/70 p-3">
              <div className="flex items-center gap-2.5">
                <Label className="text-xs font-medium text-muted-foreground whitespace-nowrap">
                  {tx("aIOmnichannelPanel.targetLanguage")}
                </Label>
                <Select value={translateTarget} onValueChange={setTranslateTarget}>
                  <SelectTrigger className="h-9 w-[220px]">
                    <SelectValue placeholder={tx("aIOmnichannelPanel.selectTargetLanguage")} />
                  </SelectTrigger>
                  <SelectContent className="max-h-72">
                    <SelectGroup>
                      <SelectLabel>{tx("aIOmnichannelPanel.popularLanguages")}</SelectLabel>
                      {commonLangs.map((lang) => (
                        <SelectItem key={`common-${lang.code}`} value={lang.code}>
                          {lang.label} ({lang.code})
                        </SelectItem>
                      ))}
                    </SelectGroup>
                    <SelectGroup>
                      <SelectLabel>{tx("aIOmnichannelPanel.allLanguages")}</SelectLabel>
                      {otherLangs.map((lang) => (
                        <SelectItem key={lang.code} value={lang.code}>
                          {lang.label} ({lang.code})
                        </SelectItem>
                      ))}
                    </SelectGroup>
                  </SelectContent>
                </Select>
              </div>
              <Button
                size="sm"
                onClick={() => translate.mutate()}
                disabled={translate.isPending || !translateSrc.trim()}
              >
                <Languages className="size-3.5" />
                {translate.isPending
                  ? tx("aIOmnichannelPanel.translating")
                  : tx("aIOmnichannelPanel.translateAction")}
              </Button>
            </div>
            <Textarea
              rows={5}
              placeholder={tx("aIOmnichannelPanel.pasteAnyMessageToTranslate")}
              value={translateSrc}
              onChange={(e) => setTranslateSrc(e.target.value)}
            />
            {translateOut && (
              <div className="rounded-[14px] border border-[var(--hairline)] bg-[var(--bg-layer-1)]/70 p-4 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="micro-label text-muted-foreground">
                    {tx("aIOmnichannelPanel.translation")}
                  </span>
                  <Button
                    size="xs"
                    variant="outline"
                    className="h-8 gap-1.5 rounded-[8px] px-2.5"
                    onClick={() => copy(translateOut)}
                  >
                    <Copy className="size-3.5" />
                    <span>{tx("aIOmnichannelPanel.copy")}</span>
                  </Button>
                </div>
                <p className="text-base leading-relaxed whitespace-pre-wrap">{translateOut}</p>
              </div>
            )}
          </TabsContent>
        </ScrollArea>
      </Tabs>
    </Card>
  );
}
