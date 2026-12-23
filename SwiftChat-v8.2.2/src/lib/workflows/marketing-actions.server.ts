import { sbAny } from "@/lib/supabase/untyped";
import { enqueueWorkflowTriggerEvent } from "./event-bridge.server";

/**
 * Campaign transitions used by the workflow engine's marketing nodes.
 *
 * The UI launch path (`enqueueCampaign`) and the cancel path (`cancelCampaign`)
 * are `createServerFn` handlers that need the request's auth context, so they
 * cannot be called from the engine. These helpers apply the same rules directly:
 *
 * - Start never builds recipients or queue rows. It resumes a paused campaign,
 *   the same status change `resumeCampaign` makes. A campaign that has never
 *   been launched must be launched from the Marketing screen.
 * - Stop mirrors `cancelCampaign`: pending queue rows become `cancelled` and the
 *   campaign is paused. With a contact id, only that contact's pending rows are
 *   cancelled and the campaign keeps running.
 *
 * Every query is scoped to `workspaceId`.
 */

type Ctx = { supabase: unknown; workspaceId: string };

const CLOSED_STATUSES = ["completed", "archived", "cancelled"];

export type CampaignWorkflowResult = {
  campaign_id: string;
  status: string;
  changed: boolean;
};

async function loadCampaign(ctx: Ctx, campaignId: string) {
  const { data, error } = await sbAny(ctx.supabase)
    .from("campaigns")
    .select("id, status, approval_status")
    .eq("id", campaignId)
    .eq("workspace_id", ctx.workspaceId)
    .maybeSingle();
  if (error) throw new Error(error.message);
  if (!data) throw new Error("Campaign not found in this workspace.");
  return data as { id: string; status: string; approval_status: string | null };
}

export async function startCampaignForWorkflow(
  ctx: Ctx,
  campaignId: string,
): Promise<CampaignWorkflowResult> {
  const campaign = await loadCampaign(ctx, campaignId);
  if (CLOSED_STATUSES.includes(campaign.status)) {
    throw new Error(`Cannot start a ${campaign.status} campaign.`);
  }
  if (["pending", "rejected"].includes(String(campaign.approval_status ?? ""))) {
    throw new Error("Campaign approval is required before sending.");
  }
  if (campaign.status === "running" || campaign.status === "scheduled") {
    return { campaign_id: campaign.id, status: campaign.status, changed: false };
  }
  if (campaign.status !== "paused") {
    throw new Error(
      "Launch this campaign from the Marketing screen first. A workflow can only start a paused campaign.",
    );
  }

  const { data, error } = await sbAny(ctx.supabase)
    .from("campaigns")
    .update({ status: "running", completed_at: null })
    .eq("id", campaignId)
    .eq("workspace_id", ctx.workspaceId)
    .eq("status", "paused")
    .select("id")
    .maybeSingle();
  if (error) throw new Error(error.message);
  if (!data) throw new Error("Campaign changed state while starting. Try the step again.");
  return { campaign_id: campaignId, status: "running", changed: true };
}

export async function stopCampaignForWorkflow(
  ctx: Ctx,
  campaignId: string,
  contactId: string | null,
): Promise<CampaignWorkflowResult & { cancelled_queue_rows: number }> {
  const campaign = await loadCampaign(ctx, campaignId);
  const db = sbAny(ctx.supabase);

  if (contactId) {
    const { data, error } = await db
      .from("campaign_dispatch_queue")
      .update({ status: "cancelled" })
      .eq("campaign_id", campaignId)
      .eq("workspace_id", ctx.workspaceId)
      .eq("contact_id", contactId)
      .eq("status", "pending")
      .select("id");
    if (error) throw new Error(error.message);
    return {
      campaign_id: campaign.id,
      status: campaign.status,
      changed: (data ?? []).length > 0,
      cancelled_queue_rows: (data ?? []).length,
    };
  }

  const { data: cancelled, error: qErr } = await db
    .from("campaign_dispatch_queue")
    .update({ status: "cancelled" })
    .eq("campaign_id", campaignId)
    .eq("workspace_id", ctx.workspaceId)
    .eq("status", "pending")
    .select("id");
  if (qErr) throw new Error(qErr.message);

  const { error: cErr } = await db
    .from("campaigns")
    .update({ status: "paused", completed_at: new Date().toISOString() })
    .eq("id", campaignId)
    .eq("workspace_id", ctx.workspaceId);
  if (cErr) throw new Error(cErr.message);

  return {
    campaign_id: campaignId,
    status: "paused",
    changed: campaign.status !== "paused",
    cancelled_queue_rows: (cancelled ?? []).length,
  };
}

export async function removeMarketingTagForWorkflow(
  ctx: Ctx,
  contactId: string,
  tag: string,
): Promise<{ contact_id: string; tags: string[] }> {
  const cleanContactId = contactId.trim();
  const cleanTag = tag.trim();
  if (!cleanContactId) throw new Error("Choose a contact for this step.");
  if (!cleanTag) throw new Error("Tag is required for this step.");

  const db = sbAny(ctx.supabase);
  const { data: contact, error: readErr } = await db
    .from("contacts")
    .select("id, tags")
    .eq("id", cleanContactId)
    .eq("workspace_id", ctx.workspaceId)
    .maybeSingle();
  if (readErr) throw new Error(readErr.message);
  if (!contact) throw new Error("Contact not found in this workspace.");

  const nextTags = ((contact as { tags?: string[] | null }).tags ?? []).filter(
    (t) => t !== cleanTag,
  );
  const { error } = await db
    .from("contacts")
    .update({ tags: nextTags })
    .eq("id", cleanContactId)
    .eq("workspace_id", ctx.workspaceId);
  if (error) throw new Error(error.message);
  return { contact_id: cleanContactId, tags: nextTags };
}

export async function enrollDripForWorkflow(
  ctx: Ctx,
  sequenceId: string,
  contactId: string,
): Promise<{
  enrollment_id: string;
  sequence_id: string;
  status: string;
  already_enrolled?: boolean;
}> {
  const seqId = sequenceId.trim();
  const cId = contactId.trim();
  if (!seqId) throw new Error("Choose a drip sequence for this step.");
  if (!cId) throw new Error("Choose a contact for this step.");

  const db = sbAny(ctx.supabase);
  const { data: seq, error: seqErr } = await db
    .from("drip_sequences")
    .select("id, status, enrolled_count")
    .eq("id", seqId)
    .eq("workspace_id", ctx.workspaceId)
    .maybeSingle();
  if (seqErr) throw new Error(seqErr.message);
  if (!seq) throw new Error("Drip sequence not found in this workspace.");
  const sequence = seq as { id: string; status: string; enrolled_count?: number | null };
  if (sequence.status !== "active") {
    throw new Error("Activate the drip sequence before enrolling contacts.");
  }

  const { data: contact, error: cErr } = await db
    .from("contacts")
    .select("id, do_not_contact, deleted_at, name, email, phone")
    .eq("id", cId)
    .eq("workspace_id", ctx.workspaceId)
    .maybeSingle();
  if (cErr) throw new Error(cErr.message);
  const cRow = contact as {
    id: string;
    do_not_contact?: boolean;
    deleted_at?: string | null;
    name?: string | null;
  } | null;
  if (!cRow || cRow.deleted_at || cRow.do_not_contact) {
    throw new Error("Contact is unavailable or opted out in this workspace.");
  }

  const { data: steps, error: stErr } = await db
    .from("drip_steps")
    .select("delay_seconds")
    .eq("sequence_id", seqId)
    .order("step_order", { ascending: true })
    .limit(1);
  if (stErr) throw new Error(stErr.message);
  const firstStep = (steps ?? [])[0] as { delay_seconds?: number | null } | undefined;
  if (!firstStep) throw new Error("Selected drip sequence has no steps.");

  const nextRunAt = new Date(
    Date.now() + Number(firstStep.delay_seconds ?? 0) * 1000,
  ).toISOString();
  const { data: existing } = await db
    .from("drip_enrollments")
    .select("id, status")
    .eq("sequence_id", seqId)
    .eq("contact_id", cId)
    .maybeSingle();

  let enrollmentId: string;
  if (existing) {
    const exRow = existing as { id: string; status: string };
    if (exRow.status === "active") {
      return {
        enrollment_id: exRow.id,
        sequence_id: seqId,
        status: "active",
        already_enrolled: true,
      };
    }
    const { error: updErr } = await db
      .from("drip_enrollments")
      .update({
        current_step: 0,
        status: "active",
        next_run_at: nextRunAt,
        completed_at: null,
        exit_reason: null,
      })
      .eq("id", exRow.id);
    if (updErr) throw new Error(updErr.message);
    enrollmentId = exRow.id;
  } else {
    const { data: inserted, error: insErr } = await db
      .from("drip_enrollments")
      .insert({
        sequence_id: seqId,
        contact_id: cId,
        current_step: 0,
        status: "active",
        next_run_at: nextRunAt,
      })
      .select("id")
      .single();
    if (insErr || !inserted) throw new Error(insErr?.message ?? "Failed to enroll contact.");
    enrollmentId = (inserted as { id: string }).id;
    await db
      .from("drip_sequences")
      .update({ enrolled_count: Number(sequence.enrolled_count ?? 0) + 1 })
      .eq("id", seqId);
  }

  try {
    await enqueueWorkflowTriggerEvent(ctx.supabase, {
      workspaceId: ctx.workspaceId,
      eventType: "trigger.marketing.drip_enrolled",
      triggerSource: "marketing",
      idempotencyKey: `drip_enrolled:${seqId}:${cId}`,
      payload: {
        enrollment_id: enrollmentId,
        sequence_id: seqId,
        contact_id: cId,
        contact: cRow,
      },
    });
  } catch {
    /* best-effort trigger emit */
  }

  return { enrollment_id: enrollmentId, sequence_id: seqId, status: "active" };
}

export async function exitDripForWorkflow(
  ctx: Ctx,
  sequenceId: string,
  contactId: string,
  reason?: string,
): Promise<{ sequence_id: string; contact_id: string; exited: boolean }> {
  const seqId = sequenceId.trim();
  const cId = contactId.trim();
  if (!seqId) throw new Error("Choose a drip sequence for this step.");
  if (!cId) throw new Error("Choose a contact for this step.");

  const db = sbAny(ctx.supabase);
  const { data: seq, error: seqErr } = await db
    .from("drip_sequences")
    .select("id")
    .eq("id", seqId)
    .eq("workspace_id", ctx.workspaceId)
    .maybeSingle();
  if (seqErr) throw new Error(seqErr.message);
  if (!seq) throw new Error("Drip sequence not found in this workspace.");

  const { data, error } = await db
    .from("drip_enrollments")
    .update({
      status: "exited",
      exit_reason: String(reason ?? "").trim() || "Exited by workflow",
      next_run_at: null,
    })
    .eq("sequence_id", seqId)
    .eq("contact_id", cId)
    .eq("status", "active")
    .select("id");
  if (error) throw new Error(error.message);

  return { sequence_id: seqId, contact_id: cId, exited: (data ?? []).length > 0 };
}

export async function addContactToListForWorkflow(
  ctx: Ctx,
  listId: string,
  contactId: string,
): Promise<{ list_id: string; contact_id: string; added: boolean }> {
  const cleanListId = listId.trim();
  const cleanContactId = contactId.trim();
  if (!cleanListId) throw new Error("Choose a contact list for this step.");
  if (!cleanContactId) throw new Error("Choose a contact for this step.");

  const db = sbAny(ctx.supabase);
  const [{ data: list, error: lErr }, { data: contact, error: cErr }] = await Promise.all([
    db
      .from("contact_lists")
      .select("id")
      .eq("id", cleanListId)
      .eq("workspace_id", ctx.workspaceId)
      .maybeSingle(),
    db
      .from("contacts")
      .select("id, name, email, phone")
      .eq("id", cleanContactId)
      .eq("workspace_id", ctx.workspaceId)
      .maybeSingle(),
  ]);
  if (lErr) throw new Error(lErr.message);
  if (!list) throw new Error("Contact list not found in this workspace.");
  if (cErr) throw new Error(cErr.message);
  if (!contact) throw new Error("Contact not found in this workspace.");

  const { error } = await db
    .from("contact_list_members")
    .upsert(
      { list_id: cleanListId, contact_id: cleanContactId },
      { onConflict: "list_id,contact_id" },
    );
  if (error) throw new Error(error.message);

  try {
    await enqueueWorkflowTriggerEvent(ctx.supabase, {
      workspaceId: ctx.workspaceId,
      eventType: "trigger.marketing.list_member_added",
      triggerSource: "marketing",
      idempotencyKey: `list_member_added:${cleanListId}:${cleanContactId}`,
      payload: {
        list_id: cleanListId,
        contact_id: cleanContactId,
        contact,
      },
    });
  } catch {
    /* best-effort trigger emit */
  }

  return { list_id: cleanListId, contact_id: cleanContactId, added: true };
}

export async function removeContactFromListForWorkflow(
  ctx: Ctx,
  listId: string,
  contactId: string,
): Promise<{ list_id: string; contact_id: string; removed: boolean }> {
  const cleanListId = listId.trim();
  const cleanContactId = contactId.trim();
  if (!cleanListId) throw new Error("Choose a contact list for this step.");
  if (!cleanContactId) throw new Error("Choose a contact for this step.");

  const db = sbAny(ctx.supabase);
  const { data: list, error: lErr } = await db
    .from("contact_lists")
    .select("id")
    .eq("id", cleanListId)
    .eq("workspace_id", ctx.workspaceId)
    .maybeSingle();
  if (lErr) throw new Error(lErr.message);
  if (!list) throw new Error("Contact list not found in this workspace.");

  const { data, error } = await db
    .from("contact_list_members")
    .delete()
    .eq("list_id", cleanListId)
    .eq("contact_id", cleanContactId)
    .select("contact_id");
  if (error) throw new Error(error.message);

  return { list_id: cleanListId, contact_id: cleanContactId, removed: (data ?? []).length > 0 };
}

const VALID_CONSENT_STATUSES = new Set(["opted_in", "opted_out", "unsubscribed", "pending"]);

export async function recordConsentForWorkflow(
  ctx: Ctx,
  input: Record<string, unknown>,
): Promise<{ consent_id: string; status: string; channel: string }> {
  const contactId = String(input.contact_id ?? "").trim();
  const channel =
    String(input.channel ?? "whatsapp")
      .trim()
      .toLowerCase() || "whatsapp";
  const purpose =
    String(input.purpose ?? "marketing")
      .trim()
      .toLowerCase() || "marketing";
  const status = String(input.status ?? "")
    .trim()
    .toLowerCase();
  if (!contactId) throw new Error("Choose a contact for this step.");
  if (!VALID_CONSENT_STATUSES.has(status)) {
    throw new Error("Choose a valid consent status (opted_in, opted_out, unsubscribed, pending).");
  }

  const db = sbAny(ctx.supabase);
  const { data: contact, error: cErr } = await db
    .from("contacts")
    .select("id, name, email, phone")
    .eq("id", contactId)
    .eq("workspace_id", ctx.workspaceId)
    .maybeSingle();
  if (cErr) throw new Error(cErr.message);
  if (!contact) throw new Error("Contact not found in this workspace.");

  const nowIso = new Date().toISOString();
  const { data, error } = await db
    .from("consent_records")
    .insert({
      workspace_id: ctx.workspaceId,
      contact_id: contactId,
      channel,
      purpose,
      status,
      source: String(input.source ?? "workflow").trim() || "workflow",
      notes: String(input.notes ?? "").trim() || null,
      effective_at: nowIso,
      revoked_at: status === "opted_out" || status === "unsubscribed" ? nowIso : null,
    })
    .select("id")
    .single();
  if (error || !data) throw new Error(error?.message ?? "Failed to record consent.");
  const consentId = (data as { id: string }).id;

  try {
    await enqueueWorkflowTriggerEvent(ctx.supabase, {
      workspaceId: ctx.workspaceId,
      eventType: "trigger.marketing.consent_updated",
      triggerSource: "consent",
      idempotencyKey: `consent_updated:${consentId}`,
      payload: {
        consent: { id: consentId, channel, purpose, status, effective_at: nowIso },
        contact,
        contact_id: contactId,
        channel,
        status,
      },
    });
  } catch {
    /* best-effort trigger emit */
  }

  return { consent_id: consentId, status, channel };
}

export async function checkMarketingConsentForWorkflow(
  ctx: Ctx,
  input: Record<string, unknown>,
): Promise<{
  result: boolean;
  branch: "true" | "false";
  status: string;
  do_not_contact: boolean;
}> {
  const contactId = String(input.contact_id ?? "").trim();
  const channel =
    String(input.channel ?? "whatsapp")
      .trim()
      .toLowerCase() || "whatsapp";
  const purpose =
    String(input.purpose ?? "marketing")
      .trim()
      .toLowerCase() || "marketing";
  const policy = String(input.policy ?? "opt_in_required")
    .trim()
    .toLowerCase();
  if (!contactId) throw new Error("Choose a contact for this step.");

  const db = sbAny(ctx.supabase);
  const [{ data: contact, error: cErr }, { data: records, error: rErr }] = await Promise.all([
    db
      .from("contacts")
      .select("id, do_not_contact")
      .eq("id", contactId)
      .eq("workspace_id", ctx.workspaceId)
      .maybeSingle(),
    db
      .from("consent_records")
      .select("status, effective_at")
      .eq("workspace_id", ctx.workspaceId)
      .eq("contact_id", contactId)
      .eq("channel", channel)
      .eq("purpose", purpose)
      .order("effective_at", { ascending: false })
      .limit(1),
  ]);
  if (cErr) throw new Error(cErr.message);
  if (!contact) throw new Error("Contact not found in this workspace.");
  if (rErr) throw new Error(rErr.message);

  const dnc = Boolean((contact as { do_not_contact?: boolean | null }).do_not_contact);
  const latest = ((records ?? [])[0] as { status?: string | null } | undefined)?.status ?? "none";

  const suppressed = dnc || latest === "opted_out" || latest === "unsubscribed";
  const allowed = policy === "not_suppressed" ? !suppressed : !suppressed && latest === "opted_in";

  return {
    result: allowed,
    branch: allowed ? "true" : "false",
    status: dnc ? "do_not_contact" : latest,
    do_not_contact: dnc,
  };
}
