import { useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import {
  Sparkles,
  Wand2,
  ShieldAlert,
  Users,
  Clock,
  LineChart,
  Repeat2,
  Loader2,
  Copy as CopyIcon,
  Check,
  ChevronRight,
} from "lucide-react";
import {
  generateCampaignCopy,
  rewriteMessage,
  scoreContent,
  recommendAudience,
  suggestSendTime,
  analyzeCampaignPerformance,
  generateFollowUp,
  type CopyVariant,
  type ContentScore,
} from "@/lib/marketing/ai-assistant.functions";
import { useCampaign } from "@/hooks/use-marketing";
import { SelectMenu } from "@/components/ui/select-menu";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useTranslation } from "react-i18next";

/* eslint-disable @typescript-eslint/no-explicit-any */

type Tab = "copy" | "rewrite" | "score" | "audience" | "timing" | "analyze" | "followup";

const TABS: Array<{ id: Tab; label: string; icon: typeof Sparkles }> = [
  { id: "copy", label: "Copy generator", icon: Sparkles },
  { id: "rewrite", label: "Rewrite", icon: Wand2 },
  { id: "score", label: "Score & spam", icon: ShieldAlert },
  { id: "audience", label: "Audience", icon: Users },
  { id: "timing", label: "Best time", icon: Clock },
  { id: "analyze", label: "Performance", icon: LineChart },
  { id: "followup", label: "Follow-up", icon: Repeat2 },
];

export function AiMarketingAssistant({ campaignId }: { campaignId?: string }) {
  const { t: tx } = useTranslation("campaigns");
  const [tab, setTab] = useState<Tab>(campaignId ? "analyze" : "copy");
  return (
    <div className="rounded-control border border-[var(--hairline)] bg-[var(--bg-layer-2)] overflow-hidden">
      <div className="px-4 py-3 border-b border-[var(--hairline)] flex flex-wrap items-center gap-2 bg-gradient-to-r from-primary/10 via-transparent to-transparent">
        <div className="w-7 h-7 rounded-full bg-[var(--brand-soft)] text-primary grid place-items-center shrink-0">
          <Sparkles className="w-3.5 h-3.5" />
        </div>
        <div className="font-medium">{tx("aiMarketingAssistant.aiMarketingAssistant")}</div>
        <div className="ml-auto text-xs text-muted-foreground">
          {tx("aiMarketingAssistant.continuouslyOptimizesCampaigns")}
        </div>
      </div>
      <Tabs value={tab} onValueChange={(v) => setTab(v as Tab)}>
        <div className="px-4 pt-3">
          <TabsList>
            {TABS.map((t) => {
              const Icon = t.icon;
              return (
                <TabsTrigger key={t.id} value={t.id} className="gap-1.5">
                  <Icon className="w-3.5 h-3.5" /> {t.label}
                </TabsTrigger>
              );
            })}
          </TabsList>
        </div>
        <div className="p-4">
          {tab === "copy" && <CopyGenerator campaignId={campaignId} />}
          {tab === "rewrite" && <RewritePanel campaignId={campaignId} />}
          {tab === "score" && <ScorePanel campaignId={campaignId} />}
          {tab === "audience" && <AudiencePanel />}
          {tab === "timing" && <TimingPanel campaignId={campaignId} />}
          {tab === "analyze" && <AnalyzePanel campaignId={campaignId} />}
          {tab === "followup" && <FollowUpPanel campaignId={campaignId} />}
        </div>
      </Tabs>
    </div>
  );
}

/* -------- Shared helpers -------- */

function useCopyToClipboard() {
  const [copied, setCopied] = useState<string | null>(null);
  const copy = async (text: string, key: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(key);
      setTimeout(() => setCopied(null), 1500);
    } catch {
      /* ignore */
    }
  };
  return { copied, copy };
}

function RunButton({
  onClick,
  loading,
  children,
}: {
  onClick: () => void;
  loading: boolean;
  children: React.ReactNode;
}) {
  return (
    <Button size="sm" className="h-9 rounded-full px-4" onClick={onClick} disabled={loading}>
      {loading ? (
        <Loader2 className="w-3.5 h-3.5 animate-spin" />
      ) : (
        <Sparkles className="w-3.5 h-3.5" />
      )}
      {children}
    </Button>
  );
}

function ErrorBanner({ error }: { error: string | null }) {
  if (!error) return null;
  return (
    <div className="mt-3 rounded-control border border-destructive/40 bg-destructive/10 px-3 py-2 text-xs text-destructive">
      {error}
    </div>
  );
}

function Bar({ value, tone = "primary" }: { value: number; tone?: "primary" | "warn" | "danger" }) {
  const clamped = Math.max(0, Math.min(100, value));
  const color =
    tone === "danger" ? "bg-destructive" : tone === "warn" ? "bg-warning" : "bg-primary";
  return (
    <div className="h-1.5 bg-muted rounded-full overflow-hidden">
      <div className={`h-full ${color} transition-all`} style={{ width: `${clamped}%` }} />
    </div>
  );
}

/* -------- Copy generator -------- */

function CopyGenerator({ campaignId }: { campaignId?: string }) {
  const { t: tx } = useTranslation("campaigns");
  const { data: campaign } = useCampaign(campaignId ?? "");
  const gen = useServerFn(generateCampaignCopy);
  const [goal, setGoal] = useState<string>(((campaign as any)?.goal as string) ?? "");
  const [tone, setTone] = useState<
    "friendly" | "professional" | "urgent" | "playful" | "luxury" | "neutral"
  >("friendly");
  const [product, setProduct] = useState("");
  const [count, setCount] = useState(3);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [variants, setVariants] = useState<CopyVariant[]>([]);
  const { copied, copy } = useCopyToClipboard();

  async function run() {
    setLoading(true);
    setError(null);
    try {
      const res = await gen({
        data: { campaignId, goal, tone, productContext: product, count },
      });
      setVariants(res.variants ?? []);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setLoading(false);
    }
  }

  return (
    <div>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        <Field label={tx("copyGenerator.goal")}>
          <Input
            value={goal}
            onChange={(e) => setGoal(e.target.value)}
            placeholder={tx("copyGenerator.eGDriveBlackFriday")}
            className="w-full"
          />
        </Field>
        <Field label={tx("copyGenerator.tone")}>
          <SelectMenu
            value={tone}
            onChange={(e) => setTone(e.target.value as typeof tone)}
            className="w-full text-base"
          >
            {["friendly", "professional", "urgent", "playful", "luxury", "neutral"].map((t) => (
              <option key={t} value={t}>
                {t}
              </option>
            ))}
          </SelectMenu>
        </Field>
        <Field label={tx("copyGenerator.productOfferContext")} className="md:col-span-2">
          <Textarea
            value={product}
            onChange={(e) => setProduct(e.target.value)}
            rows={2}
            placeholder={tx("copyGenerator.whatAreYouPromotingAny")}
            className="w-full"
          />
        </Field>
        <Field label={tx("copyGenerator.variants")}>
          <Input
            type="number"
            min={1}
            max={6}
            value={count}
            onChange={(e) => setCount(Number(e.target.value) || 1)}
            className="w-24"
          />
        </Field>
      </div>
      <div className="mt-3">
        <RunButton onClick={run} loading={loading}>
          {tx("copyGenerator.generateCopy")}
        </RunButton>
      </div>
      <ErrorBanner error={error} />
      <div className="mt-4 space-y-3">
        {variants.map((v, i) => (
          <div key={i} className="rounded-control border border-border p-3 bg-background/60">
            <div className="flex items-center justify-between">
              <div className="text-xs  text-muted-foreground">
                {tx("copyGenerator.variant")} {i + 1}
              </div>
              <button
                onClick={() => copy(`${v.headline}\n\n${v.body}\n\nCTA: ${v.cta}`, `v-${i}`)}
                className="text-xs inline-flex items-center gap-1 text-muted-foreground hover:text-foreground"
              >
                {copied === `v-${i}` ? (
                  <>
                    <Check className="w-3 h-3" /> {tx("copyGenerator.copied")}
                  </>
                ) : (
                  <>
                    <CopyIcon className="w-3 h-3" /> {tx("copyGenerator.copy")}
                  </>
                )}
              </button>
            </div>
            <div className="mt-1 font-medium text-base">{v.headline}</div>
            {v.hook && <div className="mt-1 text-xs text-muted-foreground italic">{v.hook}</div>}
            <div className="mt-2 whitespace-pre-wrap text-base">{v.body}</div>
            <div className="mt-2 inline-flex items-center gap-1 text-xs px-2 py-0.5 rounded-control bg-primary/10 text-primary">
              <ChevronRight className="w-3 h-3" /> {v.cta}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

/* -------- Rewrite -------- */

function RewritePanel({ campaignId }: { campaignId?: string }) {
  const { t: tx } = useTranslation("campaigns");
  const { data: campaign } = useCampaign(campaignId ?? "");
  const fn = useServerFn(rewriteMessage);
  const [msg, setMsg] = useState(campaign?.message_body ?? "");
  const [instruction, setInstruction] = useState("Make it shorter and more compelling.");
  const [length, setLength] = useState<"shorter" | "same" | "longer">("shorter");
  const [tone, setTone] = useState("friendly");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<{
    rewritten: string;
    changes: string[];
    reasoning: string;
  } | null>(null);

  async function run() {
    setLoading(true);
    setError(null);
    try {
      const res = await fn({
        data: { message: msg, instruction, targetLength: length, tone },
      });
      setResult(res);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
      <div className="space-y-3">
        <Field label={tx("rewritePanel.original")}>
          <Textarea
            value={msg}
            onChange={(e) => setMsg(e.target.value)}
            rows={6}
            className="w-full"
          />
        </Field>
        <Field label={tx("rewritePanel.instruction")}>
          <Input
            value={instruction}
            onChange={(e) => setInstruction(e.target.value)}
            className="w-full"
          />
        </Field>
        <div className="grid grid-cols-2 gap-2">
          <Field label={tx("rewritePanel.length")}>
            <SelectMenu
              value={length}
              onChange={(e) => setLength(e.target.value as typeof length)}
              className="w-full text-base"
            >
              <option value="shorter">{tx("rewritePanel.shorter")}</option>
              <option value="same">{tx("rewritePanel.same")}</option>
              <option value="longer">{tx("rewritePanel.longer")}</option>
            </SelectMenu>
          </Field>
          <Field label={tx("rewritePanel.tone")}>
            <Input value={tone} onChange={(e) => setTone(e.target.value)} className="w-full" />
          </Field>
        </div>
        <RunButton onClick={run} loading={loading}>
          {tx("rewritePanel.rewrite")}
        </RunButton>
        <ErrorBanner error={error} />
      </div>
      <div>
        <Field label={tx("rewritePanel.rewritten")}>
          <div className="min-h-[160px] px-3 py-2 rounded-control bg-[var(--bg-recessed)] bg-card border text-base whitespace-pre-wrap">
            {result?.rewritten ?? (
              <span className="text-muted-foreground">{tx("rewritePanel.outputAppearsHere")}</span>
            )}
          </div>
        </Field>
        {result?.changes?.length ? (
          <div className="mt-3">
            <div className="text-xs  text-muted-foreground mb-1">{tx("rewritePanel.changes")}</div>
            <ul className="list-disc pl-5 text-base space-y-0.5">
              {result.changes.map((c, i) => (
                <li key={i}>{c}</li>
              ))}
            </ul>
          </div>
        ) : null}
      </div>
    </div>
  );
}

/* -------- Score -------- */

function ScorePanel({ campaignId }: { campaignId?: string }) {
  const { t: tx } = useTranslation("campaigns");
  const { data: campaign } = useCampaign(campaignId ?? "");
  const fn = useServerFn(scoreContent);
  const [msg, setMsg] = useState(campaign?.message_body ?? "");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [score, setScore] = useState<ContentScore | null>(null);

  async function run() {
    setLoading(true);
    setError(null);
    try {
      setScore(await fn({ data: { message: msg } }));
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setLoading(false);
    }
  }

  return (
    <div>
      <Field label={tx("scorePanel.messageToScore")}>
        <Textarea
          value={msg}
          onChange={(e) => setMsg(e.target.value)}
          rows={4}
          className="w-full"
        />
      </Field>
      <div className="mt-3">
        <RunButton onClick={run} loading={loading}>
          {tx("scorePanel.analyzeContent")}
        </RunButton>
      </div>
      <ErrorBanner error={error} />
      {score && (
        <div className="mt-4 grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="space-y-3">
            <MetricRow label={tx("scorePanel.overall")} value={score.overall_score} />
            <MetricRow label={tx("scorePanel.clarity")} value={score.clarity} />
            <MetricRow label={tx("scorePanel.persuasion")} value={score.persuasiveness} />
            <MetricRow label={tx("scorePanel.brandSafety")} value={score.brand_safety} />
            <MetricRow
              label={tx("scorePanel.spamRisk")}
              value={score.spam_risk}
              tone={score.spam_risk > 60 ? "danger" : score.spam_risk > 30 ? "warn" : "primary"}
              invert
            />
          </div>
          <div className="space-y-3 text-base">
            {score.spam_signals?.length > 0 && (
              <Bullets
                title={tx("scorePanel.spamSignals")}
                items={score.spam_signals}
                tone="danger"
              />
            )}
            {score.strengths?.length > 0 && (
              <Bullets title={tx("scorePanel.strengths")} items={score.strengths} tone="primary" />
            )}
            {score.weaknesses?.length > 0 && (
              <Bullets title={tx("scorePanel.weaknesses")} items={score.weaknesses} tone="warn" />
            )}
            {score.suggestions?.length > 0 && (
              <Bullets
                title={tx("scorePanel.suggestions")}
                items={score.suggestions}
                tone="primary"
              />
            )}
          </div>
        </div>
      )}
    </div>
  );
}

function MetricRow({
  label,
  value,
  tone = "primary",
  invert = false,
}: {
  label: string;
  value: number;
  tone?: "primary" | "warn" | "danger";
  invert?: boolean;
}) {
  return (
    <div>
      <div className="flex items-center justify-between text-xs mb-1">
        <span className="text-muted-foreground">{label}</span>
        <span className=" font-medium">
          {value}
          {invert ? " risk" : "/100"}
        </span>
      </div>
      <Bar value={value} tone={tone} />
    </div>
  );
}

function Bullets({
  title,
  items,
  tone,
}: {
  title: string;
  items: string[];
  tone: "primary" | "warn" | "danger";
}) {
  const color =
    tone === "danger" ? "text-destructive" : tone === "warn" ? "text-warning" : "text-primary";
  return (
    <div>
      <div className={`text-xs  mb-1 ${color}`}>{title}</div>
      <ul className="list-disc pl-5 space-y-0.5">
        {items.map((it, i) => (
          <li key={i}>{it}</li>
        ))}
      </ul>
    </div>
  );
}

/* -------- Audience -------- */

function AudiencePanel() {
  const { t: tx } = useTranslation("campaigns");
  const fn = useServerFn(recommendAudience);
  const [goal, setGoal] = useState("");
  const [product, setProduct] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<any>(null);

  async function run() {
    setLoading(true);
    setError(null);
    try {
      setResult(await fn({ data: { goal, productContext: product } }));
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setLoading(false);
    }
  }

  return (
    <div>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        <Field label={tx("audiencePanel.campaignGoal")}>
          <Input
            value={goal}
            onChange={(e) => setGoal(e.target.value)}
            placeholder={tx("audiencePanel.eGReEngageChurned")}
            className="w-full"
          />
        </Field>
        <Field label={tx("audiencePanel.productOffer")}>
          <Input value={product} onChange={(e) => setProduct(e.target.value)} className="w-full" />
        </Field>
      </div>
      <div className="mt-3">
        <RunButton onClick={run} loading={loading}>
          {tx("audiencePanel.recommendAudiences")}
        </RunButton>
      </div>
      <ErrorBanner error={error} />
      {result && (
        <div className="mt-4 space-y-3">
          {(result.segments ?? []).map((s: any, i: number) => (
            <div key={i} className="rounded-control border border-border p-3 bg-background/60">
              <div className="flex items-center justify-between">
                <div className="font-semibold text-base">{s.name}</div>
                <Badge variant="neutral">{s.estimated_size_bucket}</Badge>
              </div>
              <div className="text-xs text-muted-foreground mt-1">{s.description}</div>
              {s.filters?.length > 0 && (
                <div className="mt-2 flex flex-wrap gap-1">
                  {s.filters.map((f: any, j: number) => (
                    <span key={j} className="text-xs font-mono px-2 py-0.5 rounded bg-muted">
                      {f.field} {f.op} {String(f.value)}
                    </span>
                  ))}
                </div>
              )}
            </div>
          ))}
          {(result.suggested_lists ?? []).length > 0 && (
            <div className="rounded-control border border-border p-3">
              <div className="text-xs  text-muted-foreground mb-1">
                {tx("audiencePanel.suggestedExistingLists")}
              </div>
              <ul className="text-base space-y-1">
                {result.suggested_lists.map((l: any, i: number) => (
                  <li key={i}>
                    <span className="font-mono text-xs">{l.list_id}</span> —{" "}
                    <span className="text-muted-foreground">{l.reason}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}
          {result.notes && <div className="text-xs text-muted-foreground">{result.notes}</div>}
        </div>
      )}
    </div>
  );
}

/* -------- Timing -------- */

function TimingPanel({ campaignId }: { campaignId?: string }) {
  const { t: tx } = useTranslation("campaigns");
  const fn = useServerFn(suggestSendTime);
  const [tz, setTz] = useState(Intl.DateTimeFormat().resolvedOptions().timeZone);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<any>(null);

  async function run() {
    setLoading(true);
    setError(null);
    try {
      setResult(await fn({ data: { campaignId, audienceTimezone: tz } }));
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setLoading(false);
    }
  }

  const days = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

  return (
    <div>
      <Field label={tx("timingPanel.audienceTimezone")}>
        <Input value={tz} onChange={(e) => setTz(e.target.value)} className="w-full" />
      </Field>
      <div className="mt-3">
        <RunButton onClick={run} loading={loading}>
          {tx("timingPanel.suggestSendTime")}
        </RunButton>
      </div>
      <ErrorBanner error={error} />
      {result && (
        <div className="mt-4 space-y-3">
          {result.next_recommended_iso && (
            <div className="rounded-control border border-primary/40 bg-primary/5 p-3">
              <div className="text-xs  text-primary mb-1">
                {tx("timingPanel.nextRecommendedSend")}
              </div>
              <div className="text-lg font-semibold">
                {new Date(result.next_recommended_iso).toLocaleString()}
              </div>
            </div>
          )}
          {(result.best_windows ?? []).map((w: any, i: number) => (
            <div key={i} className="rounded-control border border-border p-3">
              <div className="flex items-center justify-between">
                <div className="font-semibold text-base">
                  {days[w.day_of_week] ?? "Any"} · {w.start_hour_local}:00 – {w.end_hour_local}:00
                </div>
                <span className="text-xs text-muted-foreground">
                  {tx("timingPanel.confidence")} {Math.round((w.confidence ?? 0) * 100)}%
                </span>
              </div>
              <div className="text-xs text-muted-foreground mt-1">{w.rationale}</div>
            </div>
          ))}
          {(result.avoid_windows ?? []).length > 0 && (
            <div className="text-xs text-muted-foreground">
              Avoid: {result.avoid_windows.join(", ")}
            </div>
          )}
          {result.notes && <div className="text-xs text-muted-foreground">{result.notes}</div>}
        </div>
      )}
    </div>
  );
}

/* -------- Performance analysis -------- */

function AnalyzePanel({ campaignId }: { campaignId?: string }) {
  const { t: tx } = useTranslation("campaigns");
  const fn = useServerFn(analyzeCampaignPerformance);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<any>(null);

  if (!campaignId) {
    return (
      <div className="text-base text-muted-foreground">
        {tx("analyzePanel.openASpecificCampaignTo")}
      </div>
    );
  }

  async function run() {
    setLoading(true);
    setError(null);
    try {
      setResult(await fn({ data: { campaignId: campaignId! } }));
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setLoading(false);
    }
  }

  const healthColor: Record<string, string> = {
    excellent: "bg-success text-success-foreground",
    good: "bg-primary text-primary-foreground",
    fair: "bg-warning text-warning-foreground",
    poor: "bg-destructive text-destructive-foreground",
  };

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-control border border-[var(--hairline)] bg-[var(--bg-layer-1)] p-4">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-9 h-9 rounded-full bg-[var(--brand-soft)] text-primary grid place-items-center shrink-0">
            <LineChart className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <div className="text-base font-medium">
              {tx("analyzePanel.title", { defaultValue: "Campaign performance analysis" })}
            </div>
            <div className="text-xs text-muted-foreground mt-0.5">
              {tx("analyzePanel.subtitle", {
                defaultValue:
                  "Evaluate delivery, read, and reply signals to uncover actionable improvements.",
              })}
            </div>
          </div>
        </div>
        <RunButton onClick={run} loading={loading}>
          {tx("analyzePanel.analyzePerformance")}
        </RunButton>
      </div>
      <ErrorBanner error={error} />
      {result && (
        <div className="mt-4 space-y-4">
          <div className="rounded-control border border-border p-3">
            <div className="flex items-center gap-2">
              <span className="text-xs  text-muted-foreground">{tx("analyzePanel.health")}</span>
              <span
                className={`text-xs px-2 py-0.5 rounded-control ${healthColor[result.health] ?? "bg-muted"}`}
              >
                {result.health}
              </span>
            </div>
            <div className="mt-2 text-base">{result.summary}</div>
          </div>
          {(result.insights ?? []).length > 0 && (
            <Bullets title={tx("analyzePanel.insights")} items={result.insights} tone="primary" />
          )}
          {(result.strengths ?? []).length > 0 && (
            <Bullets title={tx("analyzePanel.strengths")} items={result.strengths} tone="primary" />
          )}
          {(result.risks ?? []).length > 0 && (
            <Bullets title={tx("analyzePanel.risks")} items={result.risks} tone="danger" />
          )}
          {(result.improvements ?? []).length > 0 && (
            <div>
              <div className="text-xs  text-primary mb-1">{tx("analyzePanel.improvementPlan")}</div>
              <div className="space-y-2">
                {result.improvements.map((imp: any, i: number) => (
                  <div key={i} className="rounded-control border border-border p-3">
                    <div className="font-semibold text-base">{imp.title}</div>
                    <div className="text-xs text-muted-foreground mt-1">{imp.action}</div>
                    {imp.expected_impact && (
                      <div className="mt-1 text-xs text-primary">
                        {tx("analyzePanel.expectedImpact", {
                          expected_impact: imp.expected_impact,
                        })}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}
          {(result.next_best_actions ?? []).length > 0 && (
            <Bullets
              title={tx("analyzePanel.nextBestActions")}
              items={result.next_best_actions}
              tone="primary"
            />
          )}
        </div>
      )}
    </div>
  );
}

/* -------- Follow-up -------- */

function FollowUpPanel({ campaignId }: { campaignId?: string }) {
  const { t: tx } = useTranslation("campaigns");
  const fn = useServerFn(generateFollowUp);
  const [segment, setSegment] = useState<
    "not_read" | "read_no_reply" | "clicked_no_convert" | "all_engaged"
  >("read_no_reply");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<any>(null);

  if (!campaignId) {
    return (
      <div className="text-base text-muted-foreground">
        {tx("followUpPanel.openASpecificCampaignTo")}
      </div>
    );
  }

  async function run() {
    setLoading(true);
    setError(null);
    try {
      setResult(await fn({ data: { campaignId: campaignId!, segment } }));
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setLoading(false);
    }
  }

  return (
    <div>
      <Field label={tx("followUpPanel.targetSegment")}>
        <SelectMenu
          value={segment}
          onChange={(e) => setSegment(e.target.value as typeof segment)}
          className="w-full md:w-72 text-base"
        >
          <option value="not_read">{tx("followUpPanel.didNotRead")}</option>
          <option value="read_no_reply">{tx("followUpPanel.readDidNotReply")}</option>
          <option value="clicked_no_convert">{tx("followUpPanel.clickedDidNotConvert")}</option>
          <option value="all_engaged">{tx("followUpPanel.allEngaged")}</option>
        </SelectMenu>
      </Field>
      <div className="mt-3">
        <RunButton onClick={run} loading={loading}>
          {tx("followUpPanel.draftFollowUpCampaign")}
        </RunButton>
      </div>
      <ErrorBanner error={error} />
      {result && (
        <div className="mt-4 rounded-control border border-border p-4 space-y-3">
          <div>
            <div className="text-xs  text-muted-foreground">{tx("followUpPanel.name")}</div>
            <div className="font-medium">{result.name}</div>
          </div>
          <div className="grid grid-cols-2 gap-3 text-base">
            <div>
              <div className="text-xs text-muted-foreground">{tx("followUpPanel.goal")}</div>
              <div>{result.goal}</div>
            </div>
            <div>
              <div className="text-xs text-muted-foreground">{tx("followUpPanel.sendAfter")}</div>
              <div>{result.timing_offset_hours}h</div>
            </div>
          </div>
          <div>
            <div className="text-xs text-muted-foreground">{tx("followUpPanel.segment")}</div>
            <div className="text-base">{result.segment_description}</div>
          </div>
          <div>
            <div className="text-xs text-muted-foreground">{tx("followUpPanel.message")}</div>
            <div className="mt-1 whitespace-pre-wrap font-mono text-base rounded-control bg-[var(--bg-recessed)] bg-card border px-3 py-2">
              {result.message_body}
            </div>
          </div>
          {result.cta && (
            <div className="inline-flex items-center gap-1 text-xs px-2 py-0.5 rounded-control bg-primary/10 text-primary">
              <ChevronRight className="w-3 h-3" /> {result.cta}
            </div>
          )}
          {result.rationale && (
            <div className="text-xs text-muted-foreground italic">{result.rationale}</div>
          )}
        </div>
      )}
    </div>
  );
}

/* -------- Field -------- */

function Field({
  label,
  children,
  className,
}: {
  label: string;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <label className={`block ${className ?? ""}`}>
      <div className="text-xs  text-muted-foreground mb-1">{label}</div>
      {children}
    </label>
  );
}
