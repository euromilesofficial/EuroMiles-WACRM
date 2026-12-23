/**
 * Marketplace live-data sync: reads the public Envato portfolio / WrapMarket
 * shop pages for every account the workspace imported products from, then
 *   1. updates each product's price and `metadata.live` (sales, rating, checked_at),
 *   2. rewrites the auto-maintained KB article (slug `marketplace-live-data`)
 *      and re-embeds it, so AI replies quote today's figures with a date.
 *
 * Used by the Knowledge Base "Sync live marketplace data" action (user client,
 * RLS applies) and by the cron hook (admin client).
 */
import { sbAny } from "@/lib/supabase/untyped";
import {
  LIVE_ARTICLE_SLUG,
  buildLiveArticle,
  isMarketplaceSource,
  parseEnvatoPortfolio,
  parseWrapMarketShop,
  portfolioUrl,
  type LiveItem,
  type LiveSection,
  type MarketplaceSource,
} from "./marketplace-live";

type AnyClient = Parameters<typeof sbAny>[0];

/** Identifies the sync honestly; the pages are public author/shop listings. */
const USER_AGENT = "SwiftChat-MarketplaceSync/1.0 (+https://codecanyon.net/user/wrapcoders)";
const MAX_ENVATO_PAGES = 5;

export interface MarketplaceSyncResult {
  checkedAt: string;
  sources: Array<{ source: MarketplaceSource; account: string; items: number; error?: string }>;
  productsUpdated: number;
  productsMatched: number;
  /** Listed on a marketplace but not imported as a product yet. */
  newItems: string[];
  articleUpdated: boolean;
  chunks: number;
  indexError?: string;
}

async function getPage(url: string): Promise<string> {
  const res = await fetch(url, {
    headers: { "User-Agent": USER_AGENT, Accept: "text/html", "Accept-Language": "en" },
    signal: AbortSignal.timeout(20_000),
  });
  if (!res.ok) throw new Error(`${new URL(url).host} responded ${res.status}`);
  return res.text();
}

async function fetchSection(source: MarketplaceSource, account: string): Promise<LiveSection> {
  if (source === "wrapmarket") {
    const items = parseWrapMarketShop(await getPage(portfolioUrl(source, account)));
    if (!items.length) throw new Error("No items found on the WrapMarket shop page");
    return { source, account, items };
  }
  const items: LiveItem[] = [];
  const seen = new Set<string>();
  let author: LiveSection["author"];
  for (let page = 1; page <= MAX_ENVATO_PAGES; page++) {
    const parsed = parseEnvatoPortfolio(await getPage(portfolioUrl(source, account, page)), source);
    if (page === 1) author = parsed.author;
    const fresh = parsed.items.filter((i) => !seen.has(i.externalId));
    fresh.forEach((i) => seen.add(i.externalId));
    items.push(...fresh);
    // Envato lists 30 per page; a short page is the last one.
    if (fresh.length < 30) break;
  }
  if (!items.length) throw new Error(`No items found on the ${source} portfolio page`);
  return { source, account, items, author };
}

interface ProductRow {
  id: string;
  name: string;
  price: number | string | null;
  retailer_id: string | null;
  metadata: Record<string, unknown> | null;
}

function productKey(
  p: ProductRow,
): { source: MarketplaceSource; account: string; externalId: string } | null {
  const m = p.metadata ?? {};
  let source = m.source;
  let account = typeof m.connection_id === "string" ? m.connection_id : null;
  let externalId = m.external_id != null ? String(m.external_id) : null;
  // Older imports only carry `source:account:id` in retailer_id.
  const parts = (p.retailer_id ?? "").split(":");
  if (parts.length === 3) {
    source = source ?? parts[0];
    account = account ?? parts[1]!;
    externalId = externalId ?? parts[2]!;
  }
  if (!isMarketplaceSource(source) || !account || !externalId) return null;
  return { source, account, externalId };
}

export async function syncMarketplaceLive(
  client: AnyClient,
  workspaceId: string,
): Promise<MarketplaceSyncResult> {
  const supabase = sbAny(client);
  const checkedAt = new Date();
  const { data: rows, error } = await supabase
    .from("products")
    .select("id, name, price, retailer_id, metadata")
    .eq("workspace_id", workspaceId)
    .is("deleted_at", null)
    .in("metadata->>source", ["codecanyon", "themeforest", "wrapmarket"])
    .limit(1000);
  if (error) throw new Error(error.message);
  const products = (rows ?? []) as ProductRow[];

  const accounts = new Map<string, { source: MarketplaceSource; account: string }>();
  for (const p of products) {
    const k = productKey(p);
    if (k) accounts.set(`${k.source}:${k.account}`, { source: k.source, account: k.account });
  }
  if (!accounts.size) {
    throw new Error(
      "No products imported from CodeCanyon, ThemeForest or WrapMarket in this workspace.",
    );
  }

  const sections: LiveSection[] = [];
  const sources: MarketplaceSyncResult["sources"] = [];
  for (const { source, account } of accounts.values()) {
    try {
      const section = await fetchSection(source, account);
      sections.push(section);
      sources.push({ source, account, items: section.items.length });
    } catch (e) {
      sources.push({
        source,
        account,
        items: 0,
        error: e instanceof Error ? e.message : String(e),
      });
    }
  }

  const live = new Map<string, LiveItem>();
  for (const s of sections)
    for (const it of s.items) live.set(`${s.source}:${s.account}:${it.externalId}`, it);

  let productsUpdated = 0;
  let productsMatched = 0;
  const matched = new Set<string>();
  for (const p of products) {
    const k = productKey(p);
    const it = k ? live.get(`${k.source}:${k.account}:${k.externalId}`) : undefined;
    if (!it || !k) continue;
    productsMatched++;
    matched.add(`${k.source}:${k.account}:${k.externalId}`);
    const prev = (p.metadata?.live ?? {}) as Record<string, unknown>;
    const next = {
      price: it.price,
      sales: it.sales,
      rating: it.rating,
      rating_count: it.ratingCount,
      url: it.url,
      checked_at: checkedAt.toISOString(),
    };
    const priceChanged = it.price != null && Number(p.price) !== it.price;
    const statsChanged =
      prev.price !== next.price ||
      prev.sales !== next.sales ||
      prev.rating !== next.rating ||
      prev.rating_count !== next.rating_count;
    // Refresh checked_at at most daily when nothing changed, to keep writes low.
    const stale =
      typeof prev.checked_at !== "string" ||
      checkedAt.getTime() - Date.parse(prev.checked_at) > 20 * 60 * 60 * 1000;
    if (!priceChanged && !statsChanged && !stale) continue;
    const patch: Record<string, unknown> = { metadata: { ...(p.metadata ?? {}), live: next } };
    if (priceChanged) patch.price = it.price;
    const { error: upErr } = await supabase.from("products").update(patch).eq("id", p.id);
    if (!upErr) productsUpdated++;
  }
  const newItems = [...live.entries()]
    .filter(([key]) => !matched.has(key))
    .map(([, it]) => it.name);

  // The article is rewritten only when every source answered, so a temporary
  // block never replaces good figures with a partial list.
  const allOk = sources.every((s) => !s.error);
  let articleUpdated = false;
  let chunks = 0;
  let indexError: string | undefined;
  if (allOk && sections.length) {
    const article = buildLiveArticle(sections, checkedAt);
    const { data: existing } = await supabase
      .from("kb_articles")
      .select("id, version")
      .eq("workspace_id", workspaceId)
      .eq("slug", LIVE_ARTICLE_SLUG)
      .maybeSingle();
    let articleId: string | null = (existing as { id?: string } | null)?.id ?? null;
    const fields = {
      title: article.title,
      summary: article.summary,
      content_md: article.contentMd,
      status: "published",
      is_training: true,
      needs_reindex: true,
      updated_at: checkedAt.toISOString(),
    };
    if (articleId) {
      const version = Number((existing as { version?: number }).version ?? 1) + 1;
      const { error: uErr } = await supabase
        .from("kb_articles")
        .update({ ...fields, version })
        .eq("id", articleId);
      if (uErr) throw new Error(uErr.message);
    } else {
      const { data: ins, error: iErr } = await supabase
        .from("kb_articles")
        .insert({
          ...fields,
          workspace_id: workspaceId,
          slug: LIVE_ARTICLE_SLUG,
          language: "en",
          source_type: "manual",
          is_faq: false,
          tags: ["live", "pricing"],
          keywords: [
            "price",
            "cost",
            "how much",
            "sales",
            "rating",
            "reviews",
            "offer",
            "discount",
          ],
          published_at: checkedAt.toISOString(),
        })
        .select("id")
        .single();
      if (iErr) throw new Error(iErr.message);
      articleId = (ins as { id: string }).id;
    }
    articleUpdated = true;
    try {
      const { indexKbArticle } = await import("@/lib/kb/index-article.server");
      chunks = await indexKbArticle(client, articleId);
    } catch (e) {
      // The text is saved; the next Reindex picks it up (needs_reindex stays true).
      indexError = e instanceof Error ? e.message : String(e);
    }
  }

  return {
    checkedAt: checkedAt.toISOString(),
    sources,
    productsUpdated,
    productsMatched,
    newItems,
    articleUpdated,
    chunks,
    indexError,
  };
}

/** Cron entry: every workspace that has imported marketplace products. */
export async function runMarketplaceLiveCron(): Promise<{
  workspaces: number;
  results: Array<{ workspaceId: string; ok: boolean; error?: string; productsUpdated?: number }>;
}> {
  const { supabaseAdmin } = await import("@/lib/demo/admin-write-guard.server");
  const admin = sbAny(supabaseAdmin);
  const { data, error } = await admin
    .from("products")
    .select("workspace_id")
    .is("deleted_at", null)
    .in("metadata->>source", ["codecanyon", "themeforest", "wrapmarket"])
    .limit(5000);
  if (error) throw new Error(error.message);
  const ids = [
    ...new Set(((data ?? []) as Array<{ workspace_id: string }>).map((r) => r.workspace_id)),
  ];
  const results: Array<{
    workspaceId: string;
    ok: boolean;
    error?: string;
    productsUpdated?: number;
  }> = [];
  for (const workspaceId of ids.slice(0, 50)) {
    try {
      const r = await syncMarketplaceLive(supabaseAdmin, workspaceId);
      results.push({
        workspaceId,
        ok: r.sources.every((s) => !s.error),
        productsUpdated: r.productsUpdated,
        error: r.sources.find((s) => s.error)?.error ?? r.indexError,
      });
    } catch (e) {
      results.push({ workspaceId, ok: false, error: e instanceof Error ? e.message : String(e) });
    }
  }
  return { workspaces: ids.length, results };
}
