// Analytics engine — evaluates metric queries against Supabase tables.
// Server-only. Uses supabaseAdmin to bypass per-user RLS (workspace scoping is enforced by callers).

import type { MetricKey, MetricQuery, MetricResult, MetricResultPoint } from "./types";
import { bucketKey, defaultGranularity, resolveDateRange } from "./date-range";
import { sbAny } from "@/lib/supabase/untyped";

interface MetricBinding {
  table: string;
  dateColumn: string;
  valueColumn?: string; // when not provided, count(*)
  aggregation: "count" | "sum" | "avg";
  filter?: Record<string, unknown>;
  /**
   * How the table is tied to a workspace.
   *
   * `workspace_id` (the default) is a direct column. `campaigns` is for tables
   * that only point at a campaign — `campaign_recipients` has no `workspace_id`
   * at all, so `.eq("workspace_id", …)` on it was a query against a column that
   * does not exist. Those bindings are scoped by the workspace's campaign ids.
   */
  workspaceScope?: "workspace_id" | "campaigns";
  /** Columns that must be non-null for the row to count (e.g. attributed clicks). */
  notNull?: string[];
}

// `Partial` because ratio metrics (`campaigns.ctr`) live in DERIVED instead
// of being a single-table binding. `runMetric` treats a missing binding as empty.
const BINDINGS: Partial<Record<MetricKey, MetricBinding>> = {
  "conversations.total":   { table: "conversations", dateColumn: "created_at", aggregation: "count" },
  "conversations.open":    { table: "conversations", dateColumn: "created_at", aggregation: "count", filter: { status: "open" } },
  "conversations.resolved":{ table: "conversations", dateColumn: "created_at", aggregation: "count", filter: { status: "resolved" } },
  "messages.sent":         { table: "messages", dateColumn: "created_at", aggregation: "count", filter: { direction: "outbound" } },
  "messages.delivered":    { table: "messages", dateColumn: "created_at", aggregation: "count", filter: { status: "delivered" } },
  "messages.read":         { table: "messages", dateColumn: "created_at", aggregation: "count", filter: { status: "read" } },
  "messages.failed":       { table: "messages", dateColumn: "created_at", aggregation: "count", filter: { status: "failed" } },
  "deals.count":           { table: "deals", dateColumn: "created_at", aggregation: "count" },
  "deals.won":             { table: "deals", dateColumn: "closed_at", aggregation: "count", filter: { status: "won" } },
  "deals.revenue":         { table: "deals", dateColumn: "closed_at", valueColumn: "amount", aggregation: "sum", filter: { status: "won" } },
  "deals.pipeline_value":  { table: "deals", dateColumn: "created_at", valueColumn: "amount", aggregation: "sum", filter: { status: "open" } },
  "campaigns.sent":        { table: "campaign_recipients", dateColumn: "created_at", aggregation: "count", filter: { status: "sent" }, workspaceScope: "campaigns" },
  "campaigns.delivered":   { table: "campaign_recipients", dateColumn: "created_at", aggregation: "count", filter: { status: "delivered" }, workspaceScope: "campaigns" },
  // Campaign clicks, from the link-tracking table (the only place a click is
  // ever recorded). `notNull: campaign_id` keeps un-attributed clicks — a
  // workflow message link, say — out of a campaign metric.
  "campaigns.clicks":      { table: "link_clicks", dateColumn: "clicked_at", aggregation: "count", notNull: ["campaign_id"] },
  "ai.requests":           { table: "ai_request_logs", dateColumn: "created_at", aggregation: "count" },
  "ai.tokens":             { table: "ai_request_logs", dateColumn: "created_at", valueColumn: "total_tokens", aggregation: "sum" },
  "ai.cost":               { table: "ai_request_logs", dateColumn: "created_at", valueColumn: "cost_usd", aggregation: "sum" },
  "workflow.runs":         { table: "workflow_runs", dateColumn: "created_at", aggregation: "count" },
  "workflow.errors":       { table: "workflow_runs", dateColumn: "created_at", aggregation: "count", filter: { status: "failed" } },
  "contacts.new":          { table: "contacts", dateColumn: "created_at", aggregation: "count" },
  "contacts.total":        { table: "contacts", dateColumn: "created_at", aggregation: "count" },
  "leads.new":             { table: "leads", dateColumn: "created_at", aggregation: "count" },
  "leads.qualified":       { table: "leads", dateColumn: "created_at", aggregation: "count", filter: { status: "qualified" } },
  "deals.lost":            { table: "deals", dateColumn: "closed_at", aggregation: "count", filter: { status: "lost" } },
};

/**
 * Metrics that are a ratio of two bindings rather than a count/sum of one.
 *
 * `campaigns.ctr` was bound to `count(*) where event = 'click'`, so a dashboard
 * labelled "CTR" showed clicks — a number that grows every time somebody clicks
 * twice, and is not a rate at all. CTR is clicks ÷ delivered, expressed as a
 * percentage.
 */
interface RatioBinding {
  numerator: MetricBinding;
  denominator: MetricBinding;
  /** Multiplier applied to the ratio (100 for a percentage). */
  scale: number;
}

const DERIVED: Partial<Record<MetricKey, RatioBinding>> = {
  "campaigns.ctr": {
    // The click rows come from the link-tracking redirect
    // (`campaign_events.event = 'click'`); the denominator is what was actually
    // delivered, because a click can only happen after delivery.
    numerator: { table: "link_clicks", dateColumn: "clicked_at", aggregation: "count", notNull: ["campaign_id"] },
    denominator: { table: "campaign_recipients", dateColumn: "created_at", aggregation: "count", filter: { status: "delivered" }, workspaceScope: "campaigns" },
    scale: 100,
  },
};

/**
 * numerator / denominator, scaled.
 *
 * A window with zero deliveries has no rate at all — it is 0, not Infinity and
 * not NaN, because both of those would render as a broken tile.
 */
export function computeRatio(numerator: number, denominator: number, scale = 100): number {
  const n = Number(numerator);
  const d = Number(denominator);
  if (!Number.isFinite(n) || !Number.isFinite(d) || d <= 0) return 0;
  return Math.round(((n / d) * scale) * 100) / 100;
}

interface AdminClient {
  from: (t: string) => {
    select: (s: string, opts?: { count?: "exact"; head?: boolean }) => any;
  };
}

/**
 * Reads one binding's rows for a window and buckets them.
 * Extracted so ratio metrics can reuse the exact same query path.
 */
async function collect(
  supabaseAdmin: AdminClient,
  workspaceId: string,
  binding: MetricBinding,
  start: Date,
  end: Date,
  filters: Record<string, unknown> | undefined,
  granularity: ReturnType<typeof defaultGranularity>,
): Promise<{ buckets: Map<string, number>; total: number }> {
  const select = binding.valueColumn
    ? `${binding.dateColumn}, ${binding.valueColumn}`
    : binding.dateColumn;

  const db = sbAny(supabaseAdmin);

  // Tables without a `workspace_id` of their own are scoped through their
  // campaign. An empty campaign list means "no data", not "all data".
  let campaignIds: string[] | null = null;
  if ((binding.workspaceScope ?? "workspace_id") === "campaigns") {
    const { data: campaigns, error: cErr } = await db
      .from("campaigns")
      .select("id")
      .eq("workspace_id", workspaceId)
      .limit(5000);
    if (cErr) throw cErr;
    campaignIds = ((campaigns ?? []) as Array<{ id: string }>).map((c) => c.id);
    if (campaignIds.length === 0) return { buckets: new Map(), total: 0 };
  }

  let q = db.from(binding.table).select(select);
  q = (campaignIds ? q.in("campaign_id", campaignIds) : q.eq("workspace_id", workspaceId))
    .gte(binding.dateColumn, start.toISOString())
    .lte(binding.dateColumn, end.toISOString());
  if (binding.filter) for (const [k, v] of Object.entries(binding.filter)) q = q.eq(k, v);
  for (const column of binding.notNull ?? []) q = q.not(column, "is", null);
  if (filters) for (const [k, v] of Object.entries(filters)) q = q.eq(k, v);

  const { data, error } = await q.limit(50000);
  if (error) throw error;

  const buckets = new Map<string, number>();
  let total = 0;
  for (const row of (data ?? []) as unknown as Array<Record<string, unknown>>) {
    const key = bucketKey(new Date(row[binding.dateColumn] as string), granularity);
    const val = binding.valueColumn ? Number(row[binding.valueColumn] ?? 0) : 1;
    buckets.set(key, (buckets.get(key) ?? 0) + val);
    total += val;
  }
  return { buckets, total };
}

export async function runMetric(
  supabaseAdmin: AdminClient,
  workspaceId: string,
  query: MetricQuery,
): Promise<MetricResult> {
  const ratio = DERIVED[query.metric];
  const binding = ratio ? null : BINDINGS[query.metric];
  if (!ratio && !binding) {
    return { metric: query.metric, total: 0, series: [], computedAt: new Date().toISOString() };
  }

  const { from, to, previousFrom, previousTo } = resolveDateRange(query.range);
  const granularity = query.granularity ?? defaultGranularity(query.range);

  let buckets: Map<string, number>;
  let total: number;
  let previousTotal: number;

  if (ratio) {
    const [num, den, numPrev, denPrev] = await Promise.all([
      collect(supabaseAdmin, workspaceId, ratio.numerator, from, to, query.filters, granularity),
      collect(supabaseAdmin, workspaceId, ratio.denominator, from, to, query.filters, granularity),
      collect(supabaseAdmin, workspaceId, ratio.numerator, previousFrom, previousTo, query.filters, granularity),
      collect(supabaseAdmin, workspaceId, ratio.denominator, previousFrom, previousTo, query.filters, granularity),
    ]);

    const rate = (n: number, d: number) => computeRatio(n, d, ratio.scale);
    buckets = new Map();
    for (const key of new Set([...num.buckets.keys(), ...den.buckets.keys()])) {
      const value = rate(num.buckets.get(key) ?? 0, den.buckets.get(key) ?? 0);
      buckets.set(key, Math.round(value * 100) / 100);
    }
    total = Math.round(rate(num.total, den.total) * 100) / 100;
    previousTotal = Math.round(rate(numPrev.total, denPrev.total) * 100) / 100;
  } else {
    const [current, previous] = await Promise.all([
      collect(supabaseAdmin, workspaceId, binding!, from, to, query.filters, granularity),
      collect(supabaseAdmin, workspaceId, binding!, previousFrom, previousTo, query.filters, granularity),
    ]);
    buckets = current.buckets;
    total = current.total;
    previousTotal = previous.total;
  }

  const series: MetricResultPoint[] = [...buckets.entries()]
    .sort(([a], [b]) => (a < b ? -1 : 1))
    .map(([t, y]) => ({ t, y }));

  const deltaPct =
    previousTotal === 0 ? (total > 0 ? 100 : 0) : ((total - previousTotal) / previousTotal) * 100;

  return {
    metric: query.metric,
    total,
    previousTotal,
    deltaPct,
    series,
    computedAt: new Date().toISOString(),
  };
}

export const AVAILABLE_METRICS: MetricKey[] = [
  ...(Object.keys(BINDINGS) as MetricKey[]),
  ...(Object.keys(DERIVED) as MetricKey[]),
];
