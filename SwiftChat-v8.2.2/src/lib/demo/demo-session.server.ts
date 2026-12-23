/**
 * Server-side "is this request from a demo account?" — request-scoped.
 *
 * Demo mode (APP_MODE=demo) must make the published demo accounts read-only
 * while the owner's real accounts (Super Admin), webhooks, cron and other
 * unauthenticated machine traffic keep writing. The service-role guard
 * (`admin-write-guard.server.ts`), `demoWriteGuard` and `assertNotDemo` ask
 * `isDemoSessionActive()` instead of the deployment-wide mode.
 *
 * `demoSessionRequestMiddleware` (registered in `src/start.ts`) classifies
 * every request once and runs the rest of it inside an AsyncLocalStorage
 * scope. The bearer token is resolved through the auth server (`getUser`), so
 * the decision uses the user's CURRENT `app_metadata`, not a possibly stale
 * JWT claim. Code running outside a classified request (no store) is treated
 * as a demo session — fail-closed, same as the old env-wide behavior.
 */
import { AsyncLocalStorage } from "node:async_hooks";
import { isServerDemoMode } from "./mode-core";
import { isDemoUser } from "./session-flag";

type DemoState = { demo: boolean };

const store = new AsyncLocalStorage<DemoState>();

/** Short per-token cache so a page's burst of server-fn calls costs one lookup. */
const CACHE_TTL_MS = 60_000;
const CACHE_MAX = 500;
const tokenCache = new Map<string, { demo: boolean; at: number }>();

function bearerToken(request: Request): string {
  const header = request.headers.get("authorization") ?? "";
  if (!header.toLowerCase().startsWith("bearer ")) return "";
  const token = header.slice(7).trim();
  return token.split(".").length === 3 ? token : "";
}

async function tokenIsDemo(token: string): Promise<boolean> {
  const now = Date.now();
  const hit = tokenCache.get(token);
  if (hit && now - hit.at < CACHE_TTL_MS) return hit.demo;

  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { data, error } = await supabaseAdmin.auth.getUser(token);
  // An invalid/expired token authenticates nobody: every auth-required server
  // function rejects it, so it is handled like an anonymous request.
  const demo = !error && !!data?.user && isDemoUser(data.user);

  if (tokenCache.size >= CACHE_MAX) tokenCache.clear();
  tokenCache.set(token, { demo, at: now });
  return demo;
}

export async function classifyDemoRequest(request: Request): Promise<DemoState> {
  if (!isServerDemoMode()) return { demo: false };
  const token = bearerToken(request);
  if (!token) return { demo: false };
  try {
    return { demo: await tokenIsDemo(token) };
  } catch {
    // Auth server unreachable: fail closed for signed-in traffic.
    return { demo: true };
  }
}

export function runWithDemoState<T>(state: DemoState, fn: () => T): T {
  return store.run(state, fn);
}

/**
 * True when the deployment is in demo mode and the current request comes from
 * a demo account (or could not be classified). Always false in production.
 */
export function isDemoSessionActive(): boolean {
  if (!isServerDemoMode()) return false;
  return store.getStore()?.demo ?? true;
}
