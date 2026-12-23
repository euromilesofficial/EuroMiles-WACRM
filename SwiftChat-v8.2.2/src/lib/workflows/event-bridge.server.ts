import { sbAny } from "@/lib/supabase/untyped";

/**
 * Shared trigger fan-out bridge into `workflow_queue`.
 *
 * Used by background workers and action helpers (campaign dispatch, Social
 * Studio publishing, drip sequences, consent updates) to enqueue active
 * automations subscribed to a given `trigger.*` event without breaking the
 * caller if queueing fails or replays.
 */

type TriggerAutomationRow = {
  id: string;
  version: number | null;
  trigger_type: string | null;
  graph: { nodes?: Array<{ type: string; config?: Record<string, unknown> }> } | null;
};

export interface WorkflowTriggerEmitOptions {
  workspaceId: string;
  eventType: string;
  payload: Record<string, unknown>;
  triggerSource?: string;
  idempotencyKey?: string;
}

function asArray(v: unknown): string[] {
  if (!Array.isArray(v)) return [];
  return v.map((x) => String(x ?? "").trim()).filter(Boolean);
}

function matchesTriggerConfig(
  eventType: string,
  config: Record<string, unknown>,
  payload: Record<string, unknown>,
): boolean {
  const cfgCampaign = String(config.campaign_id ?? "").trim();
  if (cfgCampaign && String(payload.campaign_id ?? "").trim() !== cfgCampaign) {
    return false;
  }

  const cfgSeq = String(config.sequence_id ?? "").trim();
  if (cfgSeq && String(payload.sequence_id ?? "").trim() !== cfgSeq) {
    return false;
  }

  const cfgList = String(config.list_id ?? "").trim();
  if (cfgList && String(payload.list_id ?? "").trim() !== cfgList) {
    return false;
  }

  const cfgChannel = String(config.channel ?? "").trim();
  if (cfgChannel && cfgChannel !== "any" && String(payload.channel ?? "").trim() !== cfgChannel) {
    return false;
  }

  const cfgStatus = String(config.status ?? "").trim();
  if (cfgStatus && cfgStatus !== "any" && String(payload.status ?? "").trim() !== cfgStatus) {
    return false;
  }

  const cfgContentType = String(config.content_type ?? "").trim();
  if (
    cfgContentType &&
    cfgContentType !== "any" &&
    String(payload.content_type ?? "").trim() !== cfgContentType
  ) {
    return false;
  }

  const cfgChannelId = String(config.channel_id ?? "").trim();
  if (cfgChannelId) {
    const targetIds = [
      String(payload.channel_id ?? "").trim(),
      ...asArray(payload.channel_ids),
    ].filter(Boolean);
    if (!targetIds.includes(cfgChannelId)) return false;
  }

  const cfgPlatform = String(config.platform ?? "").trim();
  if (cfgPlatform && cfgPlatform !== "any") {
    const platforms = [String(payload.platform ?? "").trim(), ...asArray(payload.platforms)].filter(
      Boolean,
    );
    if (!platforms.includes(cfgPlatform)) return false;
  }

  void eventType;
  return true;
}

export async function enqueueWorkflowTriggerEvent(
  admin: unknown,
  opts: WorkflowTriggerEmitOptions,
): Promise<{ enqueued: number }> {
  const eventType = opts.eventType.trim();
  if (!eventType || !opts.workspaceId) return { enqueued: 0 };

  const db = sbAny(admin);
  const { data: candidates, error } = await db
    .from("automations")
    .select("id, version, trigger_type, graph")
    .eq("workspace_id", opts.workspaceId)
    .eq("status", "active")
    .eq("trigger_type", eventType)
    .limit(500);

  if (error) {
    console.warn(`[workflow-event] automation lookup failed for ${eventType}:`, error);
    return { enqueued: 0 };
  }

  const matching = ((candidates ?? []) as TriggerAutomationRow[]).filter((a) => {
    const triggerNode = a.graph?.nodes?.find(
      (n) => n.type === eventType || n.type.startsWith("trigger."),
    );
    return matchesTriggerConfig(eventType, triggerNode?.config ?? {}, opts.payload);
  });

  if (matching.length === 0) return { enqueued: 0 };

  const nowIso = new Date().toISOString();
  const rows = matching.map((a) => ({
    workspace_id: opts.workspaceId,
    automation_id: a.id,
    version: a.version ?? 1,
    trigger_source: opts.triggerSource ?? "event",
    event_type: eventType,
    input: opts.payload,
    priority: 5,
    max_attempts: 5,
    run_at: nowIso,
    status: "queued",
    ...(opts.idempotencyKey ? { idempotency_key: opts.idempotencyKey } : {}),
  }));

  const { error: insertErr } = await db.from("workflow_queue").insert(rows);
  if (insertErr && insertErr.code !== "23505") {
    console.warn(`[workflow-event] enqueue failed for ${eventType}:`, insertErr);
    return { enqueued: 0 };
  }

  return { enqueued: insertErr ? 0 : rows.length };
}
