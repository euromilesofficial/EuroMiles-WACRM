/**
 * Re-entry cap — "at most N runs per contact per window".
 *
 * The loop brake (migration `20261128160000`) stops one automation feeding
 * itself on one record. This is the complementary cap the customer actually
 * asks for: *don't send the same person this sequence twice in a day.* It is set
 * on the trigger node (`reentry_limit`, `reentry_window_minutes`) because that is
 * where the person building the graph thinks about who they are messaging, and
 * because `trigger_config` is already the place per-trigger settings live — no
 * schema change, and the inspector renders the fields from the node registry.
 *
 * Counted against `workflow_queue`, which holds one row per (automation, event)
 * — including runs that later failed — so a failing automation cannot be retried
 * into a message storm by a contact who keeps replying.
 *
 * Unlimited is the default. A cap is opt-in: silently dropping runs for existing
 * automations would be a behaviour change nobody asked for.
 */
import { sbAny } from "@/lib/supabase/untyped";
import type { SupabaseLike } from "./engine.server";

export type ReentryPolicy = {
  /** null = unlimited. */
  limit: number | null;
  windowMinutes: number;
};

export const DEFAULT_REENTRY_WINDOW_MINUTES = 1440;

/** Read the policy out of a trigger node's config, tolerating strings. */
export function parseReentryPolicy(triggerConfig: Record<string, unknown> | null | undefined): ReentryPolicy {
  const rawLimit = (triggerConfig ?? {}).reentry_limit;
  const rawWindow = (triggerConfig ?? {}).reentry_window_minutes;

  const limit = Number(rawLimit);
  const windowMinutes = Number(rawWindow);

  return {
    limit: Number.isFinite(limit) && limit > 0 ? Math.floor(limit) : null,
    windowMinutes:
      Number.isFinite(windowMinutes) && windowMinutes > 0
        ? Math.floor(windowMinutes)
        : DEFAULT_REENTRY_WINDOW_MINUTES,
  };
}

/** The contact this event is about, if the payload names one. */
export function contactOfPayload(payload: Record<string, unknown>): string | null {
  const direct = payload.contact_id ?? payload.contactId;
  if (typeof direct === "string" && direct.length > 0) return direct;
  const record = payload.record;
  if (record && typeof record === "object") {
    const fromRecord = (record as Record<string, unknown>).contact_id;
    if (typeof fromRecord === "string" && fromRecord.length > 0) return fromRecord;
  }
  return null;
}

export type ReentryCheck = {
  workspaceId: string;
  contactId: string;
  /** automation id → policy. Only automations with a limit need an entry. */
  policies: Map<string, ReentryPolicy>;
  now?: Date;
};

/**
 * Return the subset of automation ids the contact has already entered inside
 * their own window.
 *
 * One query per distinct window length rather than one per automation: a
 * workspace with the same cap on twenty automations pays for one round trip.
 */
export async function blockedByReentry(
  supabase: SupabaseLike,
  check: ReentryCheck,
): Promise<Set<string>> {
  const blocked = new Set<string>();
  const now = check.now ?? new Date();

  const byWindow = new Map<number, Array<{ id: string; limit: number }>>();
  for (const [id, policy] of check.policies) {
    if (policy.limit === null) continue;
    const key = policy.windowMinutes;
    const group = byWindow.get(key) ?? [];
    group.push({ id, limit: policy.limit });
    byWindow.set(key, group);
  }
  if (byWindow.size === 0) return blocked;

  const db = sbAny(supabase);
  for (const [windowMinutes, group] of byWindow) {
    const since = new Date(now.getTime() - windowMinutes * 60_000).toISOString();
    const { data, error } = await db
      .from("workflow_queue")
      .select("automation_id")
      .eq("workspace_id", check.workspaceId)
      .eq("input->>contact_id", check.contactId)
      .gte("created_at", since)
      .in("automation_id", group.map((g) => g.id));

    if (error) throw new Error(`Re-entry check failed: ${error.message}`);

    const counts = new Map<string, number>();
    for (const row of (data ?? []) as Array<{ automation_id: string }>) {
      counts.set(row.automation_id, (counts.get(row.automation_id) ?? 0) + 1);
    }
    for (const { id, limit } of group) {
      if ((counts.get(id) ?? 0) >= limit) blocked.add(id);
    }
  }

  return blocked;
}
