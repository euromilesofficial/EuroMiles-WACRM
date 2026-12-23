/**
 * Live marketplace figures (price, sales, rating) for products imported from
 * Envato (CodeCanyon / ThemeForest) and WrapMarket. Pure helpers only: page
 * parsers and the knowledge-base article builder. Fetching and saving live in
 * `marketplace-live.server.ts`.
 *
 * Both marketplaces publish these figures on the author's public portfolio /
 * shop page, so no API token is needed. The parsers are defensive: anything
 * they cannot read is left null rather than guessed.
 */

export type MarketplaceSource = "codecanyon" | "themeforest" | "wrapmarket";

export interface LiveItem {
  source: MarketplaceSource;
  externalId: string;
  name: string;
  url: string;
  price: number | null;
  sales: number | null;
  /** Average stars, read from the star icons (half-star precision). */
  rating: number | null;
  ratingCount: number | null;
}

export interface AuthorStats {
  totalSales: number | null;
  rating: number | null;
  ratingCount: number | null;
}

export const MARKETPLACE_HOSTS: Record<MarketplaceSource, string> = {
  codecanyon: "https://codecanyon.net",
  themeforest: "https://themeforest.net",
  wrapmarket: "https://wrapmarket.com",
};

export function isMarketplaceSource(v: unknown): v is MarketplaceSource {
  return v === "codecanyon" || v === "themeforest" || v === "wrapmarket";
}

export function portfolioUrl(source: MarketplaceSource, account: string, page = 1): string {
  const a = encodeURIComponent(account);
  if (source === "wrapmarket") return `${MARKETPLACE_HOSTS.wrapmarket}/shop/${a}`;
  const base = `${MARKETPLACE_HOSTS[source]}/user/${a}/portfolio`;
  return page > 1 ? `${base}?page=${page}` : base;
}

const ENTITIES: Record<string, string> = {
  amp: "&",
  lt: "<",
  gt: ">",
  quot: '"',
  apos: "'",
  nbsp: " ",
};

export function decodeEntities(s: string): string {
  return s
    .replace(/&(#\d+|#x[0-9a-f]+|[a-z]+);/gi, (m, e: string) => {
      const k = e.toLowerCase();
      if (ENTITIES[k]) return ENTITIES[k];
      if (k.startsWith("#x")) return String.fromCodePoint(parseInt(k.slice(2), 16));
      if (k.startsWith("#")) return String.fromCodePoint(parseInt(k.slice(1), 10));
      return m;
    })
    .replace(/\s+/g, " ")
    .trim();
}

function num(s: string | undefined | null): number | null {
  if (!s) return null;
  const n = Number(s.replace(/,/g, ""));
  return Number.isFinite(n) ? n : null;
}

/** Envato author portfolio page → items (one `<li data-item-id>` per item). */
export function parseEnvatoPortfolio(
  html: string,
  source: "codecanyon" | "themeforest",
): { items: LiveItem[]; author: AuthorStats } {
  const flat = html.replace(/\s+/g, " ");
  const items: LiveItem[] = [];
  for (const block of flat.split(/<li data-item-id="/).slice(1)) {
    const id = block.match(/^(\d+)"/)?.[1];
    if (!id) continue;
    const heading = block.match(
      /class="product-list__heading">\s*<a [^>]*href="([^"]+)"[^>]*>([^<]+)<\/a>/,
    );
    if (!heading) continue;
    const href = heading[1]!.split("?")[0]!;
    const price = num(block.match(/product-list__price-desktop">\s*\$([\d.,]+)/)?.[1]);
    // The desktop column holds the counts; the mobile block repeats them.
    const at = block.indexOf("product-list__column-price");
    const desktop = at >= 0 ? block.slice(at) : block;
    const sales = num(desktop.match(/product-list__sales-desktop">.*?(\d[\d,]*)\s+Sales?\b/)?.[1]);
    const ratingCount = num(desktop.match(/(\d[\d,]*)\s+ratings?\b/)?.[1]);
    let rating: number | null = null;
    const stars = desktop.match(/<div class="star-rating--search">(.*?)<\/div>/)?.[1];
    if (stars && ratingCount) {
      const full = (stars.match(/star-rating__star--full/g) ?? []).length;
      const half = (stars.match(/star-rating__star--half/g) ?? []).length;
      rating = full + half * 0.5 || null;
    }
    items.push({
      source,
      externalId: id,
      name: decodeEntities(heading[2]!),
      url: href.startsWith("http") ? href : `${MARKETPLACE_HOSTS[source]}${href}`,
      price,
      sales,
      rating,
      ratingCount,
    });
  }
  const authorRating = flat.match(
    /Author Rating.*?is-visually-hidden">\s*([\d.]+)\s+stars.*?\((\d[\d,]*)\s+ratings?\)/,
  );
  return {
    items,
    author: {
      totalSales: num(flat.match(/AuthorSales:(\d+)/)?.[1]),
      rating: num(authorRating?.[1]),
      ratingCount: num(authorRating?.[2]),
    },
  };
}

/** WrapMarket shop page → items (one `item-card` per item). Sales and ratings are not public there. */
export function parseWrapMarketShop(html: string): LiveItem[] {
  const flat = html.replace(/\s+/g, " ");
  const items: LiveItem[] = [];
  const seen = new Set<string>();
  for (const block of flat.split(/class="item-card item-card-detailed" data-item="/).slice(1)) {
    const id = block.match(/^([A-Z0-9]+)"/)?.[1];
    if (!id || seen.has(id)) continue;
    const link = block.match(/class="item-card-name">\s*<a href="([^"]+)"[^>]*title="([^"]+)"/);
    if (!link) continue;
    seen.add(id);
    const priceBlock = block.match(/class="item-card-price">(.*?)<\/span>\s*<\/span>/)?.[1] ?? "";
    const price = num(
      priceBlock.match(/class="current">\s*\$([\d.,]+)/)?.[1] ??
        priceBlock.match(/\$([\d.,]+)/)?.[1],
    );
    const href = link[1]!;
    items.push({
      source: "wrapmarket",
      externalId: id,
      name: decodeEntities(link[2]!),
      url: href.startsWith("http") ? href : `${MARKETPLACE_HOSTS.wrapmarket}${href}`,
      price,
      sales: null,
      rating: null,
      ratingCount: null,
    });
  }
  return items;
}

export const LIVE_ARTICLE_SLUG = "marketplace-live-data";
export const LIVE_ARTICLE_TITLE = "Live marketplace data — current prices, sales and ratings";

const SOURCE_LABEL: Record<MarketplaceSource, string> = {
  codecanyon: "Envato / CodeCanyon",
  themeforest: "Envato / ThemeForest",
  wrapmarket: "WrapMarket",
};

export interface LiveSection {
  source: MarketplaceSource;
  account: string;
  items: LiveItem[];
  author?: AuthorStats;
}

function money(n: number | null): string {
  if (n == null) return "price on the item page";
  return `$${Number.isInteger(n) ? n : n.toFixed(2)}`;
}

/** Markdown for the auto-maintained KB article. Every line carries its own date so a chunk is never undated. */
export function buildLiveArticle(
  sections: LiveSection[],
  checkedAt: Date,
): { title: string; summary: string; contentMd: string } {
  const stamp = `${checkedAt.toISOString().slice(0, 16).replace("T", " ")} UTC`;
  const day = checkedAt.toISOString().slice(0, 10);
  const out: string[] = [
    `# ${LIVE_ARTICLE_TITLE}`,
    `Last updated: ${stamp}. This article is refreshed automatically from our marketplace pages; do not edit it by hand.`,
    `How to use it: when a customer asks for a price, sales count or rating, quote the figure below, say it was checked on ${day}, and add the item link because marketplace prices change with sales and offers. If this update is more than 3 days old, do not quote figures; send the item link instead.`,
  ];
  for (const s of sections) {
    const label = SOURCE_LABEL[s.source];
    out.push(`## ${label} — ${s.account}`);
    const a = s.author;
    if (a && (a.totalSales != null || a.rating != null)) {
      const parts = [
        a.totalSales != null ? `${a.totalSales.toLocaleString("en-US")} total sales` : null,
        a.rating != null
          ? `author rating ${a.rating} out of 5${a.ratingCount ? ` from ${a.ratingCount} ratings` : ""}`
          : null,
      ].filter(Boolean);
      out.push(`${label} author ${s.account} (checked ${day}): ${parts.join(", ")}.`);
    }
    for (const it of [...s.items].sort((x, y) => (y.sales ?? -1) - (x.sales ?? -1))) {
      const facts = [
        `price ${money(it.price)}`,
        it.sales != null ? `${it.sales.toLocaleString("en-US")} sales` : null,
        it.rating != null && it.ratingCount
          ? `rated about ${it.rating} out of 5 by ${it.ratingCount} buyers`
          : it.source === "wrapmarket"
            ? null
            : "no ratings yet",
      ].filter(Boolean);
      out.push(`- **${it.name}** on ${label} (checked ${day}): ${facts.join(", ")}. ${it.url}`);
    }
  }
  const count = sections.reduce((n, s) => n + s.items.length, 0);
  return {
    title: LIVE_ARTICLE_TITLE,
    summary: `Current price, sales and rating for ${count} marketplace items, checked ${stamp}. Quote these with the date and the item link.`,
    contentMd: out.join("\n\n"),
  };
}
