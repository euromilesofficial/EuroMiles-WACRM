/**
 * Annual date-field trigger scanner (`trigger.contact.date_field`).
 *
 * Structurally the same shape as the birthday reminder runner: a cron-invoked
 * scanner that walks published automations of one trigger type, resolves the
 * relevant custom-field values per contact, and enqueues a `workflow_queue`
 * job for each due match. Firing is deduplicated per
 * (automation, contact, fired_for_date) by a unique row in
 * `automation_date_fires`, so an hourly sweep cannot double-fire a contact.
 *
 * Server-only.
 */
import { sbAny } from "@/lib/supabase/untyped";
import type { SupabaseLike } from "./engine.server";
import { fireDateForToday, isDueToday, isPastTimeOfDay } from "./date-math";

export type DateTriggerOptions = {
  /** Override "today" (`YYYY-MM-DD`) — tests and backfills. */
  today?: string;
  /** Minutes since midnight in the workspace timezone (defaults to UTC now). */
  nowMinutes?: number;
  workspaceId?: string;
  /** Max automations scanned in one sweep. */
  automationLimit?: number;
  /** Max contacts fired per automation per sweep. */
  fireLimit?: number;
};

export type DateTriggerResult = {
  automations_scanned: number;
  contacts_examined: number;
  fired: number;
  deduped: number;
  enqueued: number;
  errors: string[];
};

type DateTriggerConfig = {
  date_field?: string;
  when?: string;
  offset?: number | string;
  time_of_day?: string;
};

/** Resolves trigger config from `trigger_config`, falling back to the graph's trigger node. */
export function resolveDateTriggerConfig(
  triggerConfig: Record<string, unknown> | null,
  graph: { nodes?: Array<{ type: string; config?: Record<string, unknown> }> } | null,
): DateTriggerConfig {
  const fromGraph =
    (graph?.nodes ?? []).find((n) => n.type === "trigger.contact.date_field")?.config ?? {};
  const merged = { ...fromGraph, ...(triggerConfig ?? {}) } as DateTriggerConfig;
  return merged;
}

export async function runDateFieldTriggers(
  supabase: SupabaseLike,
  options: DateTriggerOptions = {},
): Promise<DateTriggerResult> {
  const now = new Date();
  const today = options.today ?? now.toISOString().slice(0, 10);
  const nowMinutes = options.nowMinutes ?? now.getUTCHours() * 60 + now.getUTCMinutes();
  const automationLimit = Math.min(200, Math.max(1, options.automationLimit ?? 50));
  const fireLimit = Math.min(500, Math.max(1, options.fireLimit ?? 100));

  const result: DateTriggerResult = {
    automations_scanned: 0,
    contacts_examined: 0,
    fired: 0,
    deduped: 0,
    enqueued: 0,
    errors: [],
  };

  const db = sbAny(supabase);
  let q = db
    .from("automations")
    .select("id, workspace_id, version, trigger_config, graph")
    .eq("status", "active")
    .eq("trigger_type", "trigger.contact.date_field");
  if (options.workspaceId) q = q.eq("workspace_id", options.workspaceId);

  const { data: automations, error } = await q.limit(automationLimit);
  if (error) {
    result.errors.push(`load automations: ${error.message}`);
    return result;
  }

  for (const automation of (automations ?? []) as Array<{
    id: string;
    workspace_id: string;
    version: number | null;
    trigger_config: Record<string, unknown> | null;
    graph: { nodes?: Array<{ type: string; config?: Record<string, unknown> }> } | null;
  }>) {
    result.automations_scanned++;
    const cfg = resolveDateTriggerConfig(automation.trigger_config, automation.graph);
    const fieldKey = String(cfg.date_field ?? "").trim();
    if (!fieldKey) {
      result.errors.push(`automation ${automation.id}: no date_field configured`);
      continue;
    }
    if (!isPastTimeOfDay(cfg.time_of_day, nowMinutes)) continue;

    // Optional guard: the definition must exist and be a date-ish field.
    const { data: def } = await db
      .from("custom_field_definitions")
      .select("key, field_type")
      .eq("workspace_id", automation.workspace_id)
      .eq("entity_type", "contact")
      .eq("key", fieldKey)
      .is("deleted_at", null)
      .maybeSingle();
    if (def && !["date", "datetime"].includes(String((def as { field_type?: string }).field_type))) {
      result.errors.push(`automation ${automation.id}: field ${fieldKey} is not a date field`);
      continue;
    }

    const { data: contacts, error: cErr } = await db
      .from("contacts")
      .select("id, custom_fields")
      .eq("workspace_id", automation.workspace_id)
      .eq("is_archived", false)
      .not(`custom_fields->>${fieldKey}`, "is", null)
      .limit(5_000);
    if (cErr) {
      result.errors.push(`automation ${automation.id} contacts: ${cErr.message}`);
      continue;
    }

    let firedThisAutomation = 0;
    for (const contact of (contacts ?? []) as Array<{
      id: string;
      custom_fields: Record<string, unknown> | null;
    }>) {
      result.contacts_examined++;
      if (firedThisAutomation >= fireLimit) break;

      const raw = (contact.custom_fields ?? {})[fieldKey];
      const dateValue = String(raw ?? "").trim();
      if (!dateValue) continue;

      const when = String(cfg.when ?? "on_date");
      if (!isDueToday(dateValue, when, cfg.offset, today)) continue;

      // Dedupe: the unique row is the lock. Insert first, enqueue only on success.
      const { error: dedupeErr } = await db.from("automation_date_fires").insert({
        workspace_id: automation.workspace_id,
        automation_id: automation.id,
        contact_id: contact.id,
        fired_for_date: today,
        occurrence_year: Number(today.slice(0, 4)),
        date_field: fieldKey,
        date_value: dateValue,
        run_id: null,
      });
      if (dedupeErr) {
        if (dedupeErr.code === "23505") {
          result.deduped++;
          continue;
        }
        result.errors.push(`automation ${automation.id} dedupe: ${dedupeErr.message}`);
        continue;
      }

      result.fired++;
      firedThisAutomation++;

      const { error: queueErr } = await db.from("workflow_queue").insert({
        workspace_id: automation.workspace_id,
        automation_id: automation.id,
        version: automation.version ?? 1,
        trigger_source: "date_field",
        event_type: "trigger.contact.date_field",
        input: {
          contact: { id: contact.id },
          contact_id: contact.id,
          date_value: dateValue,
          occurrence_year: Number(today.slice(0, 4)),
          fire_date: fireDateForToday(dateValue, when, cfg.offset, today),
        } as never,
        run_at: new Date().toISOString(),
        priority: 5,
        max_attempts: 5,
        idempotency_key: `date_field:${automation.id}:${contact.id}:${today}`,
      });
      if (queueErr && queueErr.code !== "23505") {
        result.errors.push(`automation ${automation.id} enqueue: ${queueErr.message}`);
        continue;
      }
      result.enqueued++;
    }
  }

  return result;
}
