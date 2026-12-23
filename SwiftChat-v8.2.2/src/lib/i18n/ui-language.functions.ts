import { createServerFn } from "@tanstack/react-start";
import { getCookie, getRequestHeader } from "@tanstack/react-start/server";
import { sbAny } from "@/lib/supabase/untyped";
import {
  UI_LANG_COOKIE,
  UI_WORKSPACE_LANG_COOKIE,
  customerUiLanguageFromPreferences,
  type CustomerUiLanguage,
} from "./ui";

/**
 * The member's saved language choice, the active workspace's language policy
 * and the browser's languages for this request. Called by the root loader
 * during SSR only; in the browser the cookies and navigator are read directly.
 */
export const getUiLanguageChoice = createServerFn({ method: "GET" }).handler(
  async (): Promise<{
    choice: string | null;
    workspace: string | null;
    browser: string | null;
  }> => ({
    choice: getCookie(UI_LANG_COOKIE) ?? null,
    workspace: getCookie(UI_WORKSPACE_LANG_COOKIE) ?? null,
    browser: (getRequestHeader("accept-language") ?? "").slice(0, 200) || null,
  }),
);

/**
 * Customer-facing pages → which workspace owns them. Each entry maps a path
 * shape to the table and column holding its public slug or token. Pages not
 * listed (store, invite, call, unsubscribe, client portal) follow the
 * visitor's browser and the platform default.
 */
const CUSTOMER_PAGE_OWNERS: Array<{ re: RegExp; table: string; column: string }> = [
  { re: /^\/book\/manage\/([^/?#]+)/, table: "booking_appointments", column: "manage_token" },
  { re: /^\/book\/p\/([^/?#]+)/, table: "booking_pages", column: "slug" },
  { re: /^\/book\/([^/?#]+)\/?$/, table: "booking_event_types", column: "slug" },
  { re: /^\/pay\/([^/?#]+)/, table: "commerce_payment_links", column: "token" },
  { re: /^\/q\/([^/?#]+)/, table: "quotes", column: "public_token" },
  { re: /^\/s\/([^/?#]+)/, table: "csat_surveys", column: "public_token" },
  { re: /^\/v\/([^/?#]+)/, table: "vcards", column: "slug" },
];

function safeDecode(v: string): string {
  try {
    return decodeURIComponent(v);
  } catch {
    return "";
  }
}

const CUSTOMER_LANG_TTL_MS = 60_000;
const customerLangCache = new Map<string, { at: number; value: CustomerUiLanguage | null }>();

/**
 * The customer language of the workspace that owns a customer-facing page
 * (Workspace Settings → General → Language → Customer pages). null when the
 * page isn't tied to a workspace or the workspace hasn't set one.
 */
export const getCustomerPageLanguage = createServerFn({ method: "GET" })
  .validator((input: unknown) => {
    const path =
      typeof (input as { path?: unknown })?.path === "string"
        ? (input as { path: string }).path.slice(0, 300)
        : "";
    return { path };
  })
  .handler(async ({ data }): Promise<CustomerUiLanguage | null> => {
    const owner = CUSTOMER_PAGE_OWNERS.find((o) => o.re.test(data.path));
    const key = owner ? safeDecode(owner.re.exec(data.path)?.[1] ?? "") : "";
    if (!owner || !key) return null;
    const cacheKey = `${owner.table}:${key}`;
    const hit = customerLangCache.get(cacheKey);
    if (hit && Date.now() - hit.at < CUSTOMER_LANG_TTL_MS) return hit.value;

    const { supabaseAdmin } = await import("@/lib/demo/admin-write-guard.server");
    const db = sbAny(supabaseAdmin);
    let value: CustomerUiLanguage | null = null;
    try {
      const { data: row } = await db
        .from(owner.table)
        .select("workspace_id")
        .eq(owner.column, key)
        .limit(1)
        .maybeSingle();
      const workspaceId = (row as { workspace_id?: string } | null)?.workspace_id;
      if (workspaceId) {
        const { data: ws } = await db
          .from("workspaces")
          .select("preferences")
          .eq("id", workspaceId)
          .maybeSingle();
        value = customerUiLanguageFromPreferences(
          (ws as { preferences?: Record<string, unknown> } | null)?.preferences,
        );
      }
    } catch {
      value = null;
    }
    if (customerLangCache.size > 2000) customerLangCache.clear();
    customerLangCache.set(cacheKey, { at: Date.now(), value });
    return value;
  });
