/**
 * Server-side trigger fan-out.
 *
 * `emitWorkflowEvent` in `workflows.functions.ts` is the signed-in equivalent
 * (server fn + RLS user client). This module is the service-role path used by
 * internal hooks that run without a user session — delivery-receipt webhooks,
 * the date-field scanner — where there is no `auth.uid()` to satisfy RLS.
 *
 * Both paths write the same `workflow_queue` rows, so the existing cron worker
 * (`/api/public/hooks/workflow-queue`) picks them up unchanged.
 */
import { sbAny } from "@/lib/supabase/untyped";
import type { SupabaseLike } from "./engine.server";
import { blockedByReentry, contactOfPayload, parseReentryPolicy } from "./reentry.server";

export type FanoutOptions = {
  workspaceId?: string;
  eventType: string;
  payload: Record<string, unknown>;
  idempotencyKey?: string | null;
  /**
   * Optional per-automation filter over `trigger_config` (channel, reason, …).
   *
   * `triggerGraph` is the automation's stored graph, passed through so a caller
   * can fall back to the trigger node's own config when `trigger_config` is
   * empty — the builder writes some settings only into the node (see
   * `date-triggers.server.ts` for the same pattern).
   */
  matches?: (triggerConfig: Record<string, unknown>, triggerGraph?: unknown) => boolean;
  /** Hard ceiling on how many automations one event may fan out to. */
  limit?: number;
};

export type FanoutResult = {
  enqueued: number;
  matched: number;
  filtered: number;
  deduped: number;
  /** Automations skipped because this contact hit their trigger's re-entry cap. */
  reentryBlocked: number;
};

export async function enqueueEventRuns(
  supabase: SupabaseLike,
  options: FanoutOptions,
): Promise<FanoutResult> {
  const limit = Math.min(500, Math.max(1, options.limit ?? 100));
  const db = sbAny(supabase);

  let query = db
    .from("automations")
    .select("id, workspace_id, version, trigger_config, graph")
    .eq("status", "active")
    .eq("trigger_type", options.eventType);
  if (options.workspaceId) query = query.eq("workspace_id", options.workspaceId);

  const { data, error } = await query.limit(limit);
  if (error) throw new Error(`Trigger fan-out failed: ${error.message}`);

  const rows = ((data ?? []) as Array<{
    id: string;
    workspace_id: string;
    version: number | null;
    trigger_config: Record<string, unknown> | null;
    graph: unknown;
  }>);

  const result: FanoutResult = {
    enqueued: 0,
    matched: rows.length,
    filtered: 0,
    deduped: 0,
    reentryBlocked: 0,
  };
  let selected = rows.filter((a) => {
    if (!options.matches) return true;
    const ok = options.matches((a.trigger_config ?? {}) as Record<string, unknown>, a.graph);
    if (!ok) result.filtered++;
    return ok;
  });
  result.matched = selected.length;
  if (selected.length === 0) return result;

  // Re-entry cap: "at most N runs per contact per window", set on the trigger
  // node. Only automations that opted in are checked, so an unlimited
  // automation costs nothing.
  const contactId = contactOfPayload(options.payload);
  if (contactId) {
    const policies = new Map(
      selected
        .map((a) => [a.id, parseReentryPolicy(a.trigger_config)] as const)
        .filter(([, policy]) => policy.limit !== null),
    );
    if (policies.size > 0) {
      const blocked = await blockedByReentry(supabase, {
        workspaceId: options.workspaceId ?? selected[0].workspace_id,
        contactId,
        policies,
      });
      if (blocked.size > 0) {
        selected = selected.filter((a) => !blocked.has(a.id));
        result.reentryBlocked = blocked.size;
        result.matched = selected.length;
        if (selected.length === 0) return result;
      }
    }
  }

  let toInsert = selected.map((a) => ({
    workspace_id: a.workspace_id,
    automation_id: a.id,
    version: a.version ?? 1,
    trigger_source: "event",
    event_type: options.eventType,
    input: options.payload as never,
    run_at: new Date().toISOString(),
    priority: 5,
    max_attempts: 5,
    idempotency_key: options.idempotencyKey ?? null,
  }));

  if (options.idempotencyKey) {
    const { data: existing } = await db
      .from("workflow_queue")
      .select("workspace_id, automation_id")
      .eq("idempotency_key", options.idempotencyKey)
      .in("automation_id", toInsert.map((r) => r.automation_id));
    const seen = new Set(
      ((existing ?? []) as Array<{ workspace_id: string; automation_id: string }>).map(
        (e) => `${e.workspace_id}:${e.automation_id}`,
      ),
    );
    const before = toInsert.length;
    toInsert = toInsert.filter((r) => !seen.has(`${r.workspace_id}:${r.automation_id}`));
    result.deduped = before - toInsert.length;
  }

  if (toInsert.length === 0) return result;

  const { error: qErr } = await db.from("workflow_queue").insert(toInsert);
  // 23505 = a concurrent replay won the race; the partial unique index is safe.
  if (qErr && qErr.code !== "23505") throw new Error(qErr.message);
  result.enqueued = toInsert.length;
  return result;
}

/** Matches a `trigger_config` filter value against an inbound value (case-insensitive). */
export function configMatches(
  triggerConfig: Record<string, unknown>,
  key: string,
  value: unknown,
): boolean {
  const configured = String(triggerConfig[key] ?? "").trim().toLowerCase();
  if (!configured) return true;
  const actual = String(value ?? "").trim().toLowerCase();
  return actual.includes(configured);
}
