/**
 * Client-side "is the signed-in user a demo account?" flag.
 *
 * Demo mode (APP_MODE=demo) makes the published demo accounts read-only. It
 * must NOT lock real accounts (the owner's Super Admin) out of writing, so the
 * browser guards key on the session, not on the deployment mode alone.
 *
 * The flag starts as `null` (unknown) and is treated as "demo" until the first
 * auth event says otherwise — fail-closed, so a demo visitor's first click can
 * never slip through before the session is read. The database trigger
 * `tg_block_demo_writes` remains the real boundary; this only keeps the UI
 * from round-tripping for a refusal.
 *
 * No imports from the Supabase client here: `write-guard.ts` (imported by the
 * client) and `mode.ts` both read this module.
 */
import { DEMO_ACCOUNTS } from "./accounts";

let demoSession: boolean | null = null;

type MaybeUser =
  | {
      email?: string | null;
      app_metadata?: Record<string, unknown> | null;
    }
  | null
  | undefined;

const DEMO_EMAILS = new Set(DEMO_ACCOUNTS.map((a) => a.email.toLowerCase()));

/** True when the user is one of the published demo accounts. */
export function isDemoUser(user: MaybeUser): boolean {
  if (!user) return false;
  if (user.app_metadata?.demo === true) return true;
  return !!user.email && DEMO_EMAILS.has(user.email.toLowerCase());
}

export function setDemoSessionFromUser(user: MaybeUser): void {
  demoSession = isDemoUser(user);
}

/** Current session is a demo account (or not known yet — fail-closed). */
export function currentSessionIsDemo(): boolean {
  return demoSession ?? true;
}
