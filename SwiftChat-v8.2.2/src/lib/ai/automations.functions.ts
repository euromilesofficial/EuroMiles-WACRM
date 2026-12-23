/**
 * AI Automations — analyzes CRM, Inbox, Booking, Marketing & Social entities and
 * produces actionable suggestions with optional confirmation + threshold gating.
 */

import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { z } from "zod";
import { runChat, resolveDefaultModel } from "./complete.functions";
import type { AIMessage, ChatRequest } from "./types";
import { sbAny } from "@/lib/supabase/untyped";

export const CORE_AUTOMATION_TYPES = [
  "create_task",
  "suggest_followup",
  "assign_agent",
  "move_pipeline_stage",
  "create_note",
  "meeting_summary",
  "crm_notes",
  "suggest_tags",
  "generate_labels",
  "update_customer_status",
  "recommend_campaign",
  "detect_upsell",
] as const;

export const EXTENDED_AUTOMATION_TYPES = [
  "draft_reply",
  "ticket_triage",
  "sentiment_escalation",
  "qualify_lead",
  "deal_risk_alert",
  "booking_followup",
  "social_caption_optimize",
  "churn_detection",
] as const;

export const AUTOMATION_TYPES = [...CORE_AUTOMATION_TYPES, ...EXTENDED_AUTOMATION_TYPES] as const;

export type CoreAutomationType = (typeof CORE_AUTOMATION_TYPES)[number];
export type AutomationType = (typeof AUTOMATION_TYPES)[number];
export type AutomationCategory =
  "Inbox & Support" | "CRM & Leads" | "Sales & Deals" | "Booking, Social & Marketing";

export type AnalyzableEntityType =
  "conversation" | "lead" | "contact" | "deal" | "booking" | "social_post";

const CORE_TYPE_SET = new Set<string>(CORE_AUTOMATION_TYPES);
const ANCHOR_CONFIG_TYPE: CoreAutomationType = "create_task";

/** Fallback core DB enum used if a hosted Postgres instance lacks extended enum migration. */
const EXTENDED_FALLBACK_CORE: Record<
  (typeof EXTENDED_AUTOMATION_TYPES)[number],
  CoreAutomationType
> = {
  draft_reply: "suggest_followup",
  ticket_triage: "assign_agent",
  sentiment_escalation: "create_note",
  qualify_lead: "update_customer_status",
  deal_risk_alert: "create_task",
  booking_followup: "suggest_followup",
  social_caption_optimize: "create_note",
  churn_detection: "update_customer_status",
};

export const AUTOMATION_META: Record<
  AutomationType,
  {
    label: string;
    description: string;
    category: AutomationCategory;
    entities: AnalyzableEntityType[];
  }
> = {
  create_task: {
    label: "Create tasks",
    description: "Create follow-up tasks from conversation, lead, or deal context.",
    category: "CRM & Leads",
    entities: ["conversation", "lead", "deal"],
  },
  suggest_followup: {
    label: "Suggest follow-ups",
    description: "Recommend when and how to follow up with a customer.",
    category: "Sales & Deals",
    entities: ["conversation", "lead", "contact"],
  },
  assign_agent: {
    label: "Assign agents",
    description: "Match and assign the best-fit teammate to a conversation.",
    category: "Inbox & Support",
    entities: ["conversation"],
  },
  draft_reply: {
    label: "Draft inbox replies",
    description: "Prepare context-aware response drafts for inbound customer messages.",
    category: "Inbox & Support",
    entities: ["conversation"],
  },
  ticket_triage: {
    label: "Ticket triage & priority",
    description: "Classify support priority, urgency, and escalation level automatically.",
    category: "Inbox & Support",
    entities: ["conversation"],
  },
  sentiment_escalation: {
    label: "Sentiment & SLA escalation",
    description: "Detect frustration or SLA risk and escalate conversations with alerts.",
    category: "Inbox & Support",
    entities: ["conversation", "contact"],
  },
  move_pipeline_stage: {
    label: "Move pipeline stage",
    description: "Advance or update deal stages when buyer signals warrant it.",
    category: "Sales & Deals",
    entities: ["deal"],
  },
  deal_risk_alert: {
    label: "Deal risk alerts",
    description: "Spot stalled deals, adjust win probability, and propose next actions.",
    category: "Sales & Deals",
    entities: ["deal"],
  },
  create_note: {
    label: "Create internal notes",
    description: "Add internal notes with key decisions and context automatically.",
    category: "CRM & Leads",
    entities: ["conversation", "lead", "contact", "deal"],
  },
  meeting_summary: {
    label: "Meeting summaries",
    description: "Summarize calls and meetings into structured internal notes.",
    category: "Inbox & Support",
    entities: ["conversation", "booking"],
  },
  crm_notes: {
    label: "CRM notes",
    description: "Write structured CRM timeline notes from customer interactions.",
    category: "CRM & Leads",
    entities: ["contact", "lead"],
  },
  qualify_lead: {
    label: "Qualify & score leads",
    description: "Score leads (0–100) using BANT/intent signals and set hot/warm/cold rating.",
    category: "CRM & Leads",
    entities: ["lead"],
  },
  suggest_tags: {
    label: "Suggest tags",
    description: "Suggest relevant tags across contacts, leads, conversations, and deals.",
    category: "CRM & Leads",
    entities: ["contact", "lead", "conversation", "deal"],
  },
  generate_labels: {
    label: "Generate labels",
    description: "Create and apply inbox labels for inbound conversations.",
    category: "Inbox & Support",
    entities: ["conversation"],
  },
  update_customer_status: {
    label: "Update customer status",
    description: "Recommend lead or contact status and lifecycle updates.",
    category: "CRM & Leads",
    entities: ["contact", "lead"],
  },
  recommend_campaign: {
    label: "Recommend campaigns",
    description: "Match contacts or leads to the best marketing or drip campaign.",
    category: "Booking, Social & Marketing",
    entities: ["contact", "lead"],
  },
  detect_upsell: {
    label: "Detect upsell",
    description: "Identify expansion, cross-sell, and upgrade opportunities.",
    category: "Sales & Deals",
    entities: ["contact", "deal", "conversation"],
  },
  churn_detection: {
    label: "Churn & health alerts",
    description: "Detect retention risk, update customer health score, and alert owners.",
    category: "Sales & Deals",
    entities: ["contact", "conversation"],
  },
  booking_followup: {
    label: "Booking & no-show follow-up",
    description: "Generate post-appointment recaps or recovery tasks for missed bookings.",
    category: "Booking, Social & Marketing",
    entities: ["booking", "contact"],
  },
  social_caption_optimize: {
    label: "Optimize social captions",
    description: "Improve hooks, hashtags, and first comments for Social Studio posts.",
    category: "Booking, Social & Marketing",
    entities: ["social_post"],
  },
};

export type SuggestionStatus =
  "pending" | "approved" | "applied" | "rejected" | "failed" | "expired";

export interface AutomationConfig {
  id: string;
  workspaceId: string;
  automationType: AutomationType;
  enabled: boolean;
  requireConfirmation: boolean;
  autoApplyThreshold: number | null;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  config: any;
  updatedAt: string;
}

export interface AutomationSuggestion {
  id: string;
  workspaceId: string;
  automationType: AutomationType;
  entityType: string;
  entityId: string | null;
  title: string;
  summary: string | null;
  rationale: string | null;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  payload: any;
  confidence: number | null;
  status: SuggestionStatus;
  requiresConfirmation: boolean;
  reviewedBy: string | null;
  reviewedAt: string | null;
  appliedAt: string | null;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  appliedResult: any | null;
  errorMessage: string | null;
  model: string | null;
  tokensUsed: number;
  createdAt: string;
}

function isEnumMismatchError(err: { code?: string; message?: string } | null | undefined): boolean {
  if (!err) return false;
  return err.code === "22P02" || /invalid input value for enum/i.test(err.message ?? "");
}

/* eslint-disable @typescript-eslint/no-explicit-any */
async function assertWorkspaceAccess(
  supabase: any,
  userId: string,
  workspaceId: string,
  requireAdmin = false,
): Promise<{ role: string }> {
  const { data: member, error } = await sbAny(supabase)
    .from("workspace_members")
    .select("role")
    .eq("workspace_id", workspaceId)
    .eq("user_id", userId)
    .maybeSingle();
  if (error) throw new Error(error.message);
  if (!member) throw new Error("Access denied to this workspace");
  if (requireAdmin && member.role !== "owner" && member.role !== "admin") {
    throw new Error("Admin permissions required to manage AI automation settings");
  }
  return { role: String(member.role ?? "member") };
}

function mapConfig(r: any): AutomationConfig {
  const rawCfg = r?.config && typeof r.config === "object" ? { ...r.config } : {};
  delete rawCfg.__extendedConfigs;
  return {
    id: r.id,
    workspaceId: r.workspace_id,
    automationType: r.automation_type,
    enabled: !!r.enabled,
    requireConfirmation: r.require_confirmation !== false,
    autoApplyThreshold: r.auto_apply_threshold != null ? Number(r.auto_apply_threshold) : null,
    config: rawCfg,
    updatedAt: r.updated_at,
  };
}

function mapSuggestion(r: any): AutomationSuggestion {
  const rawPayload = r?.payload && typeof r.payload === "object" ? { ...r.payload } : {};
  const overrideType = rawPayload.__automationType as AutomationType | undefined;
  const resolvedType =
    overrideType && (AUTOMATION_TYPES as readonly string[]).includes(overrideType)
      ? overrideType
      : (r.automation_type as AutomationType);
  return {
    id: r.id,
    workspaceId: r.workspace_id,
    automationType: resolvedType,
    entityType: r.entity_type,
    entityId: r.entity_id ?? null,
    title: r.title,
    summary: r.summary ?? null,
    rationale: r.rationale ?? null,
    payload: rawPayload,
    confidence: r.confidence != null ? Number(r.confidence) : null,
    status: r.status,
    requiresConfirmation: r.requires_confirmation !== false,
    reviewedBy: r.reviewed_by ?? null,
    reviewedAt: r.reviewed_at ?? null,
    appliedAt: r.applied_at ?? null,
    appliedResult: r.applied_result ?? null,
    errorMessage: r.error_message ?? null,
    model: r.model ?? null,
    tokensUsed: r.tokens_used ?? 0,
    createdAt: r.created_at,
  };
}

function defaultVirtualConfig(workspaceId: string, t: AutomationType): AutomationConfig {
  return {
    id: `virtual:${t}`,
    workspaceId,
    automationType: t,
    enabled: false,
    requireConfirmation: true,
    autoApplyThreshold: 0.85,
    config: {},
    updatedAt: new Date(0).toISOString(),
  };
}

function extractExtendedConfigs(rows: any[]): Map<AutomationType, AutomationConfig> {
  const out = new Map<AutomationType, AutomationConfig>();
  const anchor = rows.find((r) => r.automation_type === ANCHOR_CONFIG_TYPE) ?? rows[0];
  const extBag = anchor?.config?.__extendedConfigs as
    Record<string, Partial<AutomationConfig>> | undefined;
  if (!extBag || typeof extBag !== "object") return out;
  for (const [k, val] of Object.entries(extBag)) {
    if (!(AUTOMATION_TYPES as readonly string[]).includes(k) || !val) continue;
    const t = k as AutomationType;
    out.set(t, {
      id: `ext:${t}`,
      workspaceId: anchor.workspace_id,
      automationType: t,
      enabled: !!val.enabled,
      requireConfirmation: val.requireConfirmation !== false,
      autoApplyThreshold: val.autoApplyThreshold !== undefined ? val.autoApplyThreshold : 0.85,
      config: val.config ?? {},
      updatedAt: val.updatedAt ?? anchor.updated_at ?? new Date().toISOString(),
    });
  }
  return out;
}
/* eslint-enable @typescript-eslint/no-explicit-any */

/* ---------------- Config API ---------------- */

export const listAutomationConfig = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .validator((v: unknown) => z.object({ workspaceId: z.string().uuid() }).parse(v))
  .handler(async ({ data, context }): Promise<AutomationConfig[]> => {
    const { supabase, userId } = context;
    await assertWorkspaceAccess(supabase, userId, data.workspaceId);
    const { data: rows, error } = await supabase
      .from("ai_automation_config" as never)
      .select("*")
      .eq("workspace_id", data.workspaceId);
    if (error) throw new Error(error.message);

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const rawRows = (rows ?? []) as any[];
    const map = extractExtendedConfigs(rawRows);
    for (const r of rawRows) {
      const c = mapConfig(r);
      map.set(c.automationType, c);
    }

    return AUTOMATION_TYPES.map((t) => map.get(t) ?? defaultVirtualConfig(data.workspaceId, t));
  });

const UpdateConfigInput = z.object({
  workspaceId: z.string().uuid(),
  automationType: z.enum(AUTOMATION_TYPES),
  enabled: z.boolean().optional(),
  requireConfirmation: z.boolean().optional(),
  autoApplyThreshold: z.number().min(0).max(1).nullable().optional(),
  config: z.record(z.unknown()).optional(),
});

async function persistAutomationConfig(
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  supabase: any,
  userId: string,
  data: z.infer<typeof UpdateConfigInput>,
): Promise<AutomationConfig> {
  const patch: Record<string, unknown> = {
    workspace_id: data.workspaceId,
    automation_type: data.automationType,
    updated_by: userId,
  };
  if (data.enabled !== undefined) patch.enabled = data.enabled;
  if (data.requireConfirmation !== undefined) {
    patch.require_confirmation = data.requireConfirmation;
  }
  if (data.autoApplyThreshold !== undefined) patch.auto_apply_threshold = data.autoApplyThreshold;
  if (data.config !== undefined) patch.config = data.config;

  const { data: row, error } = await supabase
    .from("ai_automation_config" as never)
    .upsert(patch as never, { onConflict: "workspace_id,automation_type" })
    .select("*")
    .maybeSingle();

  if (!error && row) return mapConfig(row);

  // Fallback for extended automation types when the Postgres enum hasn't been migrated yet.
  if (isEnumMismatchError(error) && !CORE_TYPE_SET.has(data.automationType)) {
    const { data: anchor } = await supabase
      .from("ai_automation_config" as never)
      .select("*")
      .eq("workspace_id", data.workspaceId)
      .eq("automation_type", ANCHOR_CONFIG_TYPE)
      .maybeSingle();

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const anchorRow = anchor as any;
    const baseCfg =
      anchorRow?.config && typeof anchorRow.config === "object" ? { ...anchorRow.config } : {};
    const prevExtMap =
      baseCfg.__extendedConfigs && typeof baseCfg.__extendedConfigs === "object"
        ? { ...baseCfg.__extendedConfigs }
        : {};
    const prevItem = prevExtMap[data.automationType] ?? {};
    const nextItem: Record<string, unknown> = {
      enabled: data.enabled !== undefined ? data.enabled : Boolean(prevItem.enabled),
      requireConfirmation:
        data.requireConfirmation !== undefined
          ? data.requireConfirmation
          : prevItem.requireConfirmation !== false,
      autoApplyThreshold:
        data.autoApplyThreshold !== undefined
          ? data.autoApplyThreshold
          : (prevItem.autoApplyThreshold ?? 0.85),
      config: data.config !== undefined ? data.config : (prevItem.config ?? {}),
      updatedAt: new Date().toISOString(),
    };
    prevExtMap[data.automationType] = nextItem;
    baseCfg.__extendedConfigs = prevExtMap;

    const anchorUpsert = anchorRow
      ? {
          workspace_id: data.workspaceId,
          automation_type: ANCHOR_CONFIG_TYPE,
          config: baseCfg,
          updated_by: userId,
        }
      : {
          workspace_id: data.workspaceId,
          automation_type: ANCHOR_CONFIG_TYPE,
          enabled: false,
          require_confirmation: true,
          config: baseCfg,
          updated_by: userId,
        };

    const { error: anchorErr } = await supabase
      .from("ai_automation_config" as never)
      .upsert(anchorUpsert as never, { onConflict: "workspace_id,automation_type" });
    if (anchorErr) throw new Error(anchorErr.message);

    return {
      id: `ext:${data.automationType}`,
      workspaceId: data.workspaceId,
      automationType: data.automationType,
      enabled: Boolean(nextItem.enabled),
      requireConfirmation: nextItem.requireConfirmation !== false,
      autoApplyThreshold:
        typeof nextItem.autoApplyThreshold === "number" ? nextItem.autoApplyThreshold : null,
      config: (nextItem.config as Record<string, unknown>) ?? {},
      updatedAt: String(nextItem.updatedAt),
    };
  }

  throw new Error(error?.message ?? "Failed to update automation config");
}

export const updateAutomationConfig = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((v: unknown) => UpdateConfigInput.parse(v))
  .handler(async ({ data, context }): Promise<AutomationConfig> => {
    const { supabase, userId } = context;
    await assertWorkspaceAccess(supabase, userId, data.workspaceId, true);
    return persistAutomationConfig(supabase, userId, data);
  });

export const bulkUpdateAutomationConfig = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((v: unknown) =>
    z
      .object({
        workspaceId: z.string().uuid(),
        enabled: z.boolean(),
        types: z.array(z.enum(AUTOMATION_TYPES)).optional(),
      })
      .parse(v),
  )
  .handler(async ({ data, context }): Promise<{ updated: number }> => {
    const { supabase, userId } = context;
    await assertWorkspaceAccess(supabase, userId, data.workspaceId, true);
    const targets = data.types?.length ? data.types : [...AUTOMATION_TYPES];
    for (const automationType of targets) {
      await persistAutomationConfig(supabase, userId, {
        workspaceId: data.workspaceId,
        automationType,
        enabled: data.enabled,
      });
    }
    return { updated: targets.length };
  });

/* ---------------- Suggestions list & batch actions ---------------- */

export const listSuggestions = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .validator((v: unknown) =>
    z
      .object({
        workspaceId: z.string().uuid(),
        status: z
          .enum(["pending", "approved", "applied", "rejected", "failed", "expired", "all"])
          .optional(),
        entityType: z.string().optional(),
        entityId: z.string().uuid().optional(),
        limit: z.number().min(1).max(200).optional(),
      })
      .parse(v),
  )
  .handler(async ({ data, context }): Promise<AutomationSuggestion[]> => {
    const { supabase, userId } = context;
    await assertWorkspaceAccess(supabase, userId, data.workspaceId);
    let q = supabase
      .from("ai_automation_suggestions" as never)
      .select("*")
      .eq("workspace_id", data.workspaceId)
      .order("created_at", { ascending: false })
      .limit(data.limit ?? 50);
    if (data.status && data.status !== "all") q = q.eq("status", data.status);
    if (data.entityType) q = q.eq("entity_type", data.entityType);
    if (data.entityId) q = q.eq("entity_id", data.entityId);
    const { data: rows, error } = await q;
    if (error) throw new Error(error.message);
    return ((rows ?? []) as unknown[]).map(mapSuggestion);
  });

export const rejectSuggestion = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((v: unknown) => z.object({ id: z.string().uuid() }).parse(v))
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    const { data: existing, error: fetchErr } = await supabase
      .from("ai_automation_suggestions" as never)
      .select("id, workspace_id")
      .eq("id", data.id)
      .maybeSingle();
    if (fetchErr) throw new Error(fetchErr.message);
    if (!existing) throw new Error("Suggestion not found");
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    await assertWorkspaceAccess(supabase, userId, (existing as any).workspace_id);

    const { error } = await supabase
      .from("ai_automation_suggestions" as never)
      .update({
        status: "rejected",
        reviewed_by: userId,
        reviewed_at: new Date().toISOString(),
      } as never)
      .eq("id", data.id);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

export const bulkSuggestionsAction = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((v: unknown) =>
    z
      .object({
        workspaceId: z.string().uuid(),
        action: z.enum(["apply", "reject"]),
        ids: z.array(z.string().uuid()).min(1).max(100),
      })
      .parse(v),
  )
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    await assertWorkspaceAccess(supabase, userId, data.workspaceId);

    const { data: rows, error } = await supabase
      .from("ai_automation_suggestions" as never)
      .select("*")
      .eq("workspace_id", data.workspaceId)
      .in("id", data.ids);
    if (error) throw new Error(error.message);

    let succeeded = 0;
    let failed = 0;
    for (const r of (rows ?? []) as unknown[]) {
      const s = mapSuggestion(r);
      if (data.action === "reject") {
        const { error: upErr } = await supabase
          .from("ai_automation_suggestions" as never)
          .update({
            status: "rejected",
            reviewed_by: userId,
            reviewed_at: new Date().toISOString(),
          } as never)
          .eq("id", s.id)
          .eq("workspace_id", data.workspaceId);
        if (upErr) failed++;
        else succeeded++;
      } else {
        const res = await applySuggestionInternal(supabase, userId, s);
        if (res.ok) succeeded++;
        else failed++;
      }
    }
    return { succeeded, failed };
  });

/* ---------------- Context aggregation ---------------- */

export const listAnalyzableEntities = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .validator((v: unknown) =>
    z
      .object({
        workspaceId: z.string().uuid(),
        entityType: z.enum(["conversation", "lead", "contact", "deal", "booking", "social_post"]),
      })
      .parse(v),
  )
  .handler(async ({ data, context }): Promise<Array<{ id: string; label: string }>> => {
    const { supabase, userId } = context;
    await assertWorkspaceAccess(supabase, userId, data.workspaceId);

    switch (data.entityType) {
      case "conversation": {
        const { data: rows } = await sbAny(supabase)
          .from("conversations")
          .select("id, subject, channel, last_message_preview, ticket_number")
          .eq("workspace_id", data.workspaceId)
          .is("deleted_at", null)
          .order("updated_at", { ascending: false })
          .limit(30);
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        return ((rows ?? []) as any[]).map((r) => ({
          id: r.id,
          label:
            r.subject ||
            (r.ticket_number ? `Ticket #${r.ticket_number}` : null) ||
            r.last_message_preview?.slice(0, 60) ||
            `${r.channel} (${String(r.id).slice(0, 8)})`,
        }));
      }
      case "lead": {
        const { data: rows } = await sbAny(supabase)
          .from("leads")
          .select("id, full_name, first_name, last_name, email, company_name")
          .eq("workspace_id", data.workspaceId)
          .is("deleted_at", null)
          .order("updated_at", { ascending: false })
          .limit(30);
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        return ((rows ?? []) as any[]).map((r) => ({
          id: r.id,
          label:
            r.full_name ||
            `${r.first_name ?? ""} ${r.last_name ?? ""}`.trim() ||
            r.email ||
            r.company_name ||
            `Lead (${String(r.id).slice(0, 8)})`,
        }));
      }
      case "contact": {
        const { data: rows } = await sbAny(supabase)
          .from("contacts")
          .select("id, display_name, first_name, last_name, email, phone")
          .eq("workspace_id", data.workspaceId)
          .is("deleted_at", null)
          .order("updated_at", { ascending: false })
          .limit(30);
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        return ((rows ?? []) as any[]).map((r) => ({
          id: r.id,
          label:
            r.display_name ||
            `${r.first_name ?? ""} ${r.last_name ?? ""}`.trim() ||
            r.email ||
            r.phone ||
            `Contact (${String(r.id).slice(0, 8)})`,
        }));
      }
      case "deal": {
        const { data: rows } = await sbAny(supabase)
          .from("deals")
          .select("id, title, amount, currency")
          .eq("workspace_id", data.workspaceId)
          .is("deleted_at", null)
          .order("updated_at", { ascending: false })
          .limit(30);
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        return ((rows ?? []) as any[]).map((r) => ({
          id: r.id,
          label: `${r.title}${r.amount != null ? ` (${r.amount} ${r.currency ?? ""})` : ""}`,
        }));
      }
      case "booking": {
        const { data: rows } = await sbAny(supabase)
          .from("booking_appointments")
          .select("id, customer_name, start_at, status")
          .eq("workspace_id", data.workspaceId)
          .order("start_at", { ascending: false })
          .limit(30);
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        return ((rows ?? []) as any[]).map((r) => ({
          id: r.id,
          label: `${r.customer_name} • ${String(r.start_at).slice(0, 10)} (${r.status})`,
        }));
      }
      case "social_post": {
        const { data: rows } = await sbAny(supabase)
          .from("social_posts")
          .select("id, caption, content_type, status")
          .eq("workspace_id", data.workspaceId)
          .order("created_at", { ascending: false })
          .limit(30);
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        return ((rows ?? []) as any[]).map((r) => ({
          id: r.id,
          label: `${(r.caption || r.content_type || "Post").slice(0, 55)} (${r.status})`,
        }));
      }
    }
  });

function safeJsonParse(text: string): unknown {
  const trimmed = text
    .trim()
    .replace(/^```(?:json)?/i, "")
    .replace(/```$/, "")
    .trim();
  try {
    return JSON.parse(trimmed);
  } catch {
    // Fall through to substring JSON recovery below.
  }
  const s = trimmed.indexOf("{"),
    e = trimmed.lastIndexOf("}");
  if (s >= 0 && e > s) {
    try {
      return JSON.parse(trimmed.slice(s, e + 1));
    } catch {
      // Malformed JSON substring.
    }
  }
  return null;
}

/* eslint-disable @typescript-eslint/no-explicit-any */
async function loadEntity(
  supabase: any,
  workspaceId: string,
  entityType: AnalyzableEntityType,
  entityId: string,
): Promise<{ card: string; extra: string }> {
  if (entityType === "conversation") {
    const { data: conv } = await sbAny(supabase)
      .from("conversations")
      .select(
        "id, subject, channel, status, priority, escalation_level, last_message_at, ai_summary, contact_id, assigned_to, tags, ticket_number, ticket_type",
      )
      .eq("id", entityId)
      .eq("workspace_id", workspaceId)
      .maybeSingle();
    if (!conv) return { card: "", extra: "" };
    const { data: msgs } = await sbAny(supabase)
      .from("messages")
      .select("direction, body, message_type, created_at")
      .eq("conversation_id", entityId)
      .eq("is_internal", false)
      .order("created_at", { ascending: false })
      .limit(20);
    const transcript = ((msgs ?? []) as any[])
      .reverse()
      .filter((m) => (m.body ?? "").trim())
      .map((m) => `${m.direction === "inbound" ? "Customer" : "Agent"}: ${m.body}`)
      .join("\n")
      .slice(0, 6000);
    return {
      card: `Conversation ${conv.id}\nSubject: ${conv.subject ?? "(none)"}\nChannel: ${conv.channel}\nStatus: ${conv.status}\nPriority: ${conv.priority} • Escalation: ${conv.escalation_level ?? 0}\nTicket: ${conv.ticket_number ?? "—"} (${conv.ticket_type ?? "chat"})\nTags: ${Array.isArray(conv.tags) ? conv.tags.join(", ") : "—"}\nAI summary: ${conv.ai_summary ?? "—"}`,
      extra: transcript ? `TRANSCRIPT:\n${transcript}` : "",
    };
  }
  if (entityType === "lead") {
    const { data: lead } = await sbAny(supabase)
      .from("leads")
      .select(
        "id, first_name, last_name, full_name, email, phone, company_name, job_title, status, score, rating, notes, tags, source",
      )
      .eq("id", entityId)
      .eq("workspace_id", workspaceId)
      .maybeSingle();
    if (!lead) return { card: "", extra: "" };
    return {
      card: `Lead ${lead.full_name ?? `${lead.first_name ?? ""} ${lead.last_name ?? ""}`}\nCompany: ${lead.company_name ?? "—"} (${lead.job_title ?? "—"})\nEmail: ${lead.email ?? "—"} • Phone: ${lead.phone ?? "—"}\nStatus: ${lead.status} • Score: ${lead.score}\nRating: ${lead.rating ?? "—"} • Source: ${lead.source ?? "—"}\nTags: ${(lead.tags ?? []).join(", ") || "—"}\nNotes: ${lead.notes ?? "—"}`,
      extra: "",
    };
  }
  if (entityType === "contact") {
    const { data: c } = await sbAny(supabase)
      .from("contacts")
      .select(
        "id, display_name, first_name, last_name, email, phone, company_id, tags, status, lead_status, customer_status, customer_health_score, lifecycle_stage, notes, custom_fields",
      )
      .eq("id", entityId)
      .eq("workspace_id", workspaceId)
      .maybeSingle();
    if (!c) return { card: "", extra: "" };
    return {
      card: `Contact ${c.display_name || `${c.first_name ?? ""} ${c.last_name ?? ""}`.trim()}\nEmail: ${c.email ?? "—"} • Phone: ${c.phone ?? "—"}\nStatus: ${c.status ?? "—"} • Lead Status: ${c.lead_status ?? "—"} • Customer Status: ${c.customer_status ?? "—"}\nLifecycle: ${c.lifecycle_stage ?? "—"} • Health Score: ${c.customer_health_score ?? "—"}\nTags: ${(c.tags ?? []).join(", ") || "—"}\nNotes: ${c.notes ?? "—"}`,
      extra: "",
    };
  }
  if (entityType === "deal") {
    // `deals` uses `title` and `description` (not `name`/`notes`).
    const { data: d } = await sbAny(supabase)
      .from("deals")
      .select(
        "id, title, description, amount, currency, stage_id, pipeline_id, probability, expected_close_date, status, contact_id, tags",
      )
      .eq("id", entityId)
      .eq("workspace_id", workspaceId)
      .maybeSingle();
    if (!d) return { card: "", extra: "" };
    return {
      card: `Deal "${d.title}"\nAmount: ${d.amount ?? "—"} ${d.currency ?? ""}\nStage ID: ${d.stage_id ?? "—"} • Probability: ${d.probability ?? "—"}%\nExpected close: ${d.expected_close_date ?? "—"} • Status: ${d.status ?? "—"}\nTags: ${(d.tags ?? []).join(", ") || "—"}\nDescription: ${d.description ?? "—"}`,
      extra: "",
    };
  }
  if (entityType === "booking") {
    const { data: b } = await sbAny(supabase)
      .from("booking_appointments")
      .select(
        "id, customer_name, customer_email, customer_phone, customer_timezone, start_at, end_at, status, cancellation_reason, answers",
      )
      .eq("id", entityId)
      .eq("workspace_id", workspaceId)
      .maybeSingle();
    if (!b) return { card: "", extra: "" };
    return {
      card: `Booking ${b.id}\nCustomer: ${b.customer_name} (${b.customer_email ?? "—"} • ${b.customer_phone ?? "—"})\nWindow: ${b.start_at} -> ${b.end_at} (${b.customer_timezone})\nStatus: ${b.status}\nCancel reason: ${b.cancellation_reason ?? "—"}\nAnswers: ${JSON.stringify(b.answers ?? {})}`,
      extra: "",
    };
  }
  if (entityType === "social_post") {
    const { data: p } = await sbAny(supabase)
      .from("social_posts")
      .select(
        "id, caption, content_type, status, approval_status, scheduled_at, first_comment, link_url",
      )
      .eq("id", entityId)
      .eq("workspace_id", workspaceId)
      .maybeSingle();
    if (!p) return { card: "", extra: "" };
    return {
      card: `Social Post ${p.id}\nType: ${p.content_type} • Status: ${p.status} (${p.approval_status})\nScheduled: ${p.scheduled_at ?? "unscheduled"}\nLink: ${p.link_url ?? "—"}\nCaption: ${p.caption}\nFirst Comment: ${p.first_comment ?? "—"}`,
      extra: "",
    };
  }
  return { card: "", extra: "" };
}
/* eslint-enable @typescript-eslint/no-explicit-any */

/* ---------------- Analyze & suggest ---------------- */

const SuggestionOutSchema = z.object({
  suggestions: z
    .array(
      z.object({
        automation_type: z.enum(AUTOMATION_TYPES),
        title: z.string(),
        summary: z.string().optional().nullable(),
        rationale: z.string().optional().nullable(),
        confidence: z.number().min(0).max(1).optional().nullable(),
        payload: z.record(z.unknown()).default({}),
      }),
    )
    .default([]),
});

/** Determine whether a generated suggestion should auto-apply or queue for review. */
export function shouldAutoApplySuggestion(
  cfg: Pick<AutomationConfig, "requireConfirmation" | "autoApplyThreshold">,
  confidence: number | null,
): boolean {
  if (cfg.requireConfirmation) return false;
  if (cfg.autoApplyThreshold === null || cfg.autoApplyThreshold === undefined) return true;
  return confidence !== null && confidence >= cfg.autoApplyThreshold;
}

export const analyzeAndSuggest = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((v: unknown) =>
    z
      .object({
        workspaceId: z.string().uuid(),
        entityType: z.enum(["conversation", "lead", "contact", "deal", "booking", "social_post"]),
        entityId: z.string().uuid(),
        types: z.array(z.enum(AUTOMATION_TYPES)).optional(),
      })
      .parse(v),
  )
  .handler(
    async ({
      data,
      context,
    }): Promise<{ created: AutomationSuggestion[]; skipped: AutomationType[] }> => {
      const { supabase, userId } = context;
      await assertWorkspaceAccess(supabase, userId, data.workspaceId);

      const { data: cfgRows } = await supabase
        .from("ai_automation_config" as never)
        .select("*")
        .eq("workspace_id", data.workspaceId);

      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const rawCfgRows = (cfgRows ?? []) as any[];
      const enabledMap = new Map<AutomationType, AutomationConfig>();
      for (const [t, c] of extractExtendedConfigs(rawCfgRows)) {
        if (c.enabled) enabledMap.set(t, c);
      }
      for (const r of rawCfgRows) {
        const c = mapConfig(r);
        if (c.enabled) enabledMap.set(c.automationType, c);
      }

      const applicable = AUTOMATION_TYPES.filter(
        (t) =>
          enabledMap.has(t) &&
          AUTOMATION_META[t].entities.includes(data.entityType) &&
          (!data.types || data.types.includes(t)),
      );

      if (applicable.length === 0) {
        return { created: [], skipped: AUTOMATION_TYPES.slice() };
      }

      const { card, extra } = await loadEntity(
        supabase,
        data.workspaceId,
        data.entityType,
        data.entityId,
      );
      if (!card) throw new Error("Entity not found");

      const typesBlock = applicable
        .map((t) => {
          const customPrompt = String(enabledMap.get(t)?.config?.customPrompt ?? "").trim();
          const hint = customPrompt ? ` [Rule: ${customPrompt}]` : "";
          return `- ${t}: ${AUTOMATION_META[t].label} — ${AUTOMATION_META[t].description}${hint}`;
        })
        .join("\n");

      const systemPrompt = `You are an AI CRM automation engine. Given a record and its context, output high-value action suggestions.

Return ONLY strict JSON. No prose. No code fences. Shape:
{
  "suggestions": [
    {
      "automation_type": "<one of the allowed types>",
      "title": "short imperative title",
      "summary": "one-line summary shown to the reviewer",
      "rationale": "1-2 sentence justification from evidence",
      "confidence": 0..1,
      "payload": { ...type-specific fields... }
    }
  ]
}

Payload schemas per type:
- create_task: { "title": string, "description"?: string, "due_in_days"?: int, "priority"?: "low|normal|high|urgent" }
- suggest_followup: { "channel"?: string, "message": string, "when_in_hours"?: int }
- assign_agent: { "criteria": string, "suggested_role"?: "senior|billing|technical|sales|admin", "reason": string }
- draft_reply: { "reply": string, "tone"?: string, "reason"?: string }
- ticket_triage: { "priority": "low|normal|high|urgent", "escalation_level"?: int, "category"?: string, "reason": string }
- sentiment_escalation: { "sentiment": "negative|frustrated|neutral|positive", "priority"?: "high|urgent", "alert_note": string }
- move_pipeline_stage: { "to_stage": string, "reason": string }
- deal_risk_alert: { "risk_level": "low|medium|high", "probability"?: int, "mitigation": string, "reason": string }
- create_note: { "body": string }
- meeting_summary: { "body": string, "highlights": string[] }
- crm_notes: { "body": string, "fields_touched"?: string[] }
- qualify_lead: { "score": int, "rating": "hot|warm|cold", "reason": string }
- suggest_tags: { "tags": string[] }
- generate_labels: { "labels": string[] }
- update_customer_status: { "status": string, "reason": string }
- recommend_campaign: { "campaign_theme": string, "reason": string }
- detect_upsell: { "opportunity": string, "estimated_value"?: number, "currency"?: string, "reason": string }
- churn_detection: { "risk": "high|medium|low", "health_score"?: int, "reason": string }
- booking_followup: { "title": string, "message": string, "when_in_hours"?: int }
- social_caption_optimize: { "caption": string, "first_comment"?: string, "hashtags"?: string[], "reason"?: string }

Only produce a suggestion when it is clearly warranted. Skip when signal is insufficient. Keep at most 5 suggestions total. Never invent identifiers or PII. Use only the ALLOWED_TYPES.

ALLOWED_TYPES:
${typesBlock}`;

      const userPrompt = [`ENTITY_TYPE: ${data.entityType}`, `ENTITY:\n${card}`, extra]
        .filter(Boolean)
        .join("\n\n");

      const messages: AIMessage[] = [
        { role: "system", content: systemPrompt },
        { role: "user", content: userPrompt },
      ];

      const req: ChatRequest = {
        model: await resolveDefaultModel(data.workspaceId),
        messages,
        temperature: 0.3,
        max_tokens: 1600,
        response_format: "json_object",
      };

      const res = await runChat({
        workspaceId: data.workspaceId,
        userId,
        feature: "automations",
        request: req,
      });

      const parsed = safeJsonParse(res.content || "");
      const validated = SuggestionOutSchema.safeParse(parsed);
      if (!validated.success) {
        return { created: [], skipped: applicable };
      }

      const rowsToInsert = validated.data.suggestions
        .filter((s) => enabledMap.has(s.automation_type))
        .map((s) => {
          const cfg = enabledMap.get(s.automation_type)!;
          const conf = s.confidence ?? null;
          const autoApply = shouldAutoApplySuggestion(cfg, conf);
          return {
            workspace_id: data.workspaceId,
            automation_type: s.automation_type,
            entity_type: data.entityType,
            entity_id: data.entityId,
            title: s.title,
            summary: s.summary ?? null,
            rationale: s.rationale ?? null,
            confidence: conf,
            payload: { ...(s.payload ?? {}), __automationType: s.automation_type },
            status: autoApply ? "approved" : "pending",
            requires_confirmation: cfg.requireConfirmation,
            created_by_ai: true,
            suggested_by: userId,
            model: res.model,
            tokens_used: res.usage?.total_tokens ?? 0,
          };
        });

      if (rowsToInsert.length === 0) {
        return { created: [], skipped: applicable };
      }

      let { data: inserted, error: insErr } = await supabase
        .from("ai_automation_suggestions" as never)
        .insert(rowsToInsert as never)
        .select("*");

      // Retry mapping extended types to core DB enum if extended migration hasn't run yet.
      if (insErr && isEnumMismatchError(insErr)) {
        const mappedRows = rowsToInsert.map((row) => ({
          ...row,
          automation_type: CORE_TYPE_SET.has(row.automation_type)
            ? row.automation_type
            : EXTENDED_FALLBACK_CORE[row.automation_type as keyof typeof EXTENDED_FALLBACK_CORE],
        }));
        const retry = await supabase
          .from("ai_automation_suggestions" as never)
          .insert(mappedRows as never)
          .select("*");
        inserted = retry.data;
        insErr = retry.error;
      }

      if (insErr) throw new Error(insErr.message);

      const created = ((inserted ?? []) as unknown[]).map(mapSuggestion);

      for (const s of created) {
        if (s.status === "approved") {
          try {
            await applySuggestionInternal(supabase, userId, s);
          } catch {
            // errors recorded on row inside applySuggestionInternal
          }
        }
      }

      return { created, skipped: [] };
    },
  );

/* ---------------- Apply suggestion ---------------- */

/* eslint-disable @typescript-eslint/no-explicit-any */
async function insertInternalNote(
  supabase: any,
  s: AutomationSuggestion,
  userId: string,
  body: string,
) {
  if (s.entityType === "conversation" && s.entityId) {
    const { error } = await sbAny(supabase).from("conversation_notes").insert({
      workspace_id: s.workspaceId,
      conversation_id: s.entityId,
      author_id: userId,
      body,
    });
    if (error) throw error;
    return { conversation_note: true };
  }
  const { error } = await sbAny(supabase).from("notes").insert({
    workspace_id: s.workspaceId,
    body,
    entity_type: s.entityType,
    entity_id: s.entityId,
    author_id: userId,
  });
  if (error) throw error;
  return { note: true };
}

async function applySuggestionInternal(
  supabase: any,
  userId: string,
  s: AutomationSuggestion,
): Promise<{ ok: boolean; result?: any; error?: string }> {
  try {
    let result: any = null;
    const p = (s.payload ?? {}) as Record<string, unknown>;

    switch (s.automationType) {
      case "create_task":
      case "suggest_followup":
      case "booking_followup": {
        const title = (p.title as string) ?? s.title;
        const description = (p.description as string) ?? (p.message as string) ?? s.summary ?? null;
        const dueInHours =
          typeof p.when_in_hours === "number"
            ? (p.when_in_hours as number)
            : typeof p.due_in_days === "number"
              ? (p.due_in_days as number) * 24
              : 24;
        const priority = ((p.priority as string) ?? "normal") as string;
        const { data: t, error } = await sbAny(supabase)
          .from("tasks")
          .insert({
            workspace_id: s.workspaceId,
            title,
            description,
            priority,
            due_at: new Date(Date.now() + Math.max(0, dueInHours) * 3_600_000).toISOString(),
            entity_type: s.entityType,
            entity_id: s.entityId,
            created_by: userId,
          })
          .select("id")
          .maybeSingle();
        if (error) throw error;
        result = { task_id: t?.id };
        break;
      }
      case "assign_agent": {
        const suggestedRole = String(p.suggested_role ?? "").toLowerCase();
        const { data: members } = await sbAny(supabase)
          .from("workspace_members")
          .select("user_id, role")
          .eq("workspace_id", s.workspaceId);
        const memberRows = (members ?? []) as Array<{ user_id: string; role: string }>;
        const matched =
          memberRows.find((m) => m.role.toLowerCase() === suggestedRole) ??
          memberRows.find((m) => m.role === "member" || m.role === "admin") ??
          memberRows[0];

        if (s.entityType === "conversation" && s.entityId && matched?.user_id) {
          const { error } = await sbAny(supabase)
            .from("conversations")
            .update({ assigned_to: matched.user_id, assigned_at: new Date().toISOString() })
            .eq("id", s.entityId)
            .eq("workspace_id", s.workspaceId);
          if (error) throw error;
        }
        result = {
          assigned_to: matched?.user_id ?? null,
          role: matched?.role ?? suggestedRole,
          criteria: p.criteria ?? null,
        };
        break;
      }
      case "draft_reply": {
        const draft = String(p.reply ?? s.summary ?? s.title).trim();
        result = await insertInternalNote(
          supabase,
          s,
          userId,
          `[AI Suggested Reply${p.tone ? ` · ${p.tone}` : ""}]\n${draft}`,
        );
        result.draft = draft;
        break;
      }
      case "ticket_triage":
      case "sentiment_escalation": {
        if (s.entityType === "conversation" && s.entityId) {
          const nextPriority = String(p.priority ?? "high");
          const updatePatch: Record<string, unknown> = { priority: nextPriority };
          if (typeof p.escalation_level === "number") {
            updatePatch.escalation_level = p.escalation_level;
          } else if (s.automationType === "sentiment_escalation") {
            updatePatch.escalation_level = 1;
          }
          const { error } = await sbAny(supabase)
            .from("conversations")
            .update(updatePatch)
            .eq("id", s.entityId)
            .eq("workspace_id", s.workspaceId);
          if (error) throw error;
          if (p.alert_note || p.reason) {
            await insertInternalNote(
              supabase,
              s,
              userId,
              `[${s.automationType === "sentiment_escalation" ? "Sentiment Escalation" : "Ticket Triage"}] ${String(p.alert_note ?? p.reason)}`,
            );
          }
          result = updatePatch;
        } else {
          result = await insertInternalNote(
            supabase,
            s,
            userId,
            String(p.alert_note ?? p.reason ?? s.summary ?? s.title),
          );
        }
        break;
      }
      case "move_pipeline_stage": {
        if (s.entityType !== "deal" || !s.entityId) throw new Error("Requires deal");
        const toStage = String(p.to_stage ?? "").trim();
        let stageId = toStage;
        if (!/^[0-9a-f-]{36}$/i.test(toStage)) {
          const { data: st } = await sbAny(supabase)
            .from("deal_stages")
            .select("id")
            .eq("workspace_id", s.workspaceId)
            .ilike("name", toStage)
            .limit(1)
            .maybeSingle();
          stageId = st?.id ?? toStage;
        }
        const { error } = await sbAny(supabase)
          .from("deals")
          .update({ stage_id: stageId })
          .eq("id", s.entityId)
          .eq("workspace_id", s.workspaceId);
        if (error) throw error;
        result = { stage_id: stageId };
        break;
      }
      case "deal_risk_alert": {
        if (s.entityType === "deal" && s.entityId && typeof p.probability === "number") {
          const clampedProb = Math.max(0, Math.min(100, Math.round(p.probability)));
          const { error } = await sbAny(supabase)
            .from("deals")
            .update({ probability: clampedProb })
            .eq("id", s.entityId)
            .eq("workspace_id", s.workspaceId);
          if (error) throw error;
        }
        await insertInternalNote(
          supabase,
          s,
          userId,
          `[Deal Risk: ${String(p.risk_level ?? "medium")}] ${String(p.mitigation ?? p.reason ?? s.summary ?? s.title)}`,
        );
        result = { risk_level: p.risk_level ?? "medium", probability: p.probability ?? null };
        break;
      }
      case "create_note":
      case "meeting_summary":
      case "crm_notes": {
        const body = (p.body as string) ?? s.summary ?? s.title;
        result = await insertInternalNote(supabase, s, userId, body);
        break;
      }
      case "qualify_lead": {
        if (s.entityType !== "lead" || !s.entityId) throw new Error("Requires lead");
        const score = Math.max(0, Math.min(100, Math.round(Number(p.score ?? 70))));
        const rating = String(p.rating ?? (score >= 75 ? "hot" : score >= 45 ? "warm" : "cold"));
        const { error } = await sbAny(supabase)
          .from("leads")
          .update({
            score,
            rating,
            score_reason: String(p.reason ?? s.rationale ?? s.summary ?? ""),
            ...(rating !== "cold" ? { qualified_at: new Date().toISOString() } : {}),
          })
          .eq("id", s.entityId)
          .eq("workspace_id", s.workspaceId);
        if (error) throw error;
        result = { score, rating };
        break;
      }
      case "suggest_tags": {
        const tags = (p.tags as string[]) ?? [];
        if (!Array.isArray(tags) || !tags.length) throw new Error("No tags");
        if (
          (s.entityType === "lead" ||
            s.entityType === "contact" ||
            s.entityType === "deal" ||
            s.entityType === "conversation") &&
          s.entityId
        ) {
          const table =
            s.entityType === "lead"
              ? "leads"
              : s.entityType === "contact"
                ? "contacts"
                : s.entityType === "deal"
                  ? "deals"
                  : "conversations";
          const { data: cur } = await sbAny(supabase)
            .from(table)
            .select("tags")
            .eq("id", s.entityId)
            .eq("workspace_id", s.workspaceId)
            .maybeSingle();
          const curTags = Array.isArray(cur?.tags) ? (cur.tags as string[]) : [];
          const merged = Array.from(new Set([...curTags, ...tags]));
          const { error } = await sbAny(supabase)
            .from(table)
            .update({ tags: merged })
            .eq("id", s.entityId)
            .eq("workspace_id", s.workspaceId);
          if (error) throw error;
        }
        result = { tags };
        break;
      }
      case "generate_labels": {
        const labels = (p.labels as string[]) ?? [];
        if (!Array.isArray(labels) || !labels.length) throw new Error("No labels");
        if (s.entityType !== "conversation" || !s.entityId)
          throw new Error("Requires conversation");
        for (const name of labels) {
          const { data: existing } = await sbAny(supabase)
            .from("conversation_labels")
            .select("id")
            .eq("workspace_id", s.workspaceId)
            .ilike("name", name)
            .maybeSingle();
          let labelId = existing?.id as string | undefined;
          if (!labelId) {
            const { data: created } = await sbAny(supabase)
              .from("conversation_labels")
              .insert({ workspace_id: s.workspaceId, name, color: "#6366f1" })
              .select("id")
              .maybeSingle();
            labelId = created?.id;
          }
          if (labelId) {
            await sbAny(supabase)
              .from("conversation_label_assignments")
              .upsert(
                { workspace_id: s.workspaceId, conversation_id: s.entityId, label_id: labelId },
                { onConflict: "conversation_id,label_id" },
              );
          }
        }
        result = { labels };
        break;
      }
      case "update_customer_status": {
        const status = String(p.status ?? "").trim();
        if (!status) throw new Error("No status");
        if (s.entityType === "lead" && s.entityId) {
          const { error } = await sbAny(supabase)
            .from("leads")
            .update({ status })
            .eq("id", s.entityId)
            .eq("workspace_id", s.workspaceId);
          if (error) throw error;
        } else if (s.entityType === "contact" && s.entityId) {
          const { error } = await sbAny(supabase)
            .from("contacts")
            .update({ status, customer_status: status })
            .eq("id", s.entityId)
            .eq("workspace_id", s.workspaceId);
          if (error) throw error;
        }
        result = { status };
        break;
      }
      case "recommend_campaign": {
        const theme = String(p.campaign_theme ?? s.title);
        const { data: match } = await sbAny(supabase)
          .from("campaigns")
          .select("id, name")
          .eq("workspace_id", s.workspaceId)
          .ilike("name", `%${theme.slice(0, 30)}%`)
          .limit(1)
          .maybeSingle();
        await insertInternalNote(
          supabase,
          s,
          userId,
          `[Recommended Campaign] ${match?.name ?? theme} — ${String(p.reason ?? s.rationale ?? "")}`,
        );
        result = { recommendation: theme, campaign_id: match?.id ?? null };
        break;
      }
      case "detect_upsell": {
        const body = `Upsell opportunity: ${p.opportunity ?? s.title}${p.estimated_value ? ` (est. ${p.estimated_value} ${p.currency ?? ""})` : ""}. Reason: ${p.reason ?? s.rationale ?? "—"}`;
        result = await insertInternalNote(supabase, s, userId, body);
        result.note = body;
        break;
      }
      case "churn_detection": {
        if (s.entityType === "contact" && s.entityId && typeof p.health_score === "number") {
          const healthScore = Math.max(0, Math.min(100, Math.round(p.health_score)));
          const { error } = await sbAny(supabase)
            .from("contacts")
            .update({ customer_health_score: healthScore })
            .eq("id", s.entityId)
            .eq("workspace_id", s.workspaceId);
          if (error) throw error;
        }
        const body = `[Churn Risk: ${String(p.risk ?? "medium")}] ${String(p.reason ?? s.rationale ?? s.summary ?? s.title)}`;
        await insertInternalNote(supabase, s, userId, body);
        result = { risk: p.risk ?? "medium", health_score: p.health_score ?? null };
        break;
      }
      case "social_caption_optimize": {
        if (s.entityType === "social_post" && s.entityId && p.caption) {
          const { data: cur } = await sbAny(supabase)
            .from("social_posts")
            .select("status")
            .eq("id", s.entityId)
            .eq("workspace_id", s.workspaceId)
            .maybeSingle();
          const canUpdate = cur && cur.status !== "published" && cur.status !== "cancelled";
          if (canUpdate) {
            const patch: Record<string, unknown> = { caption: String(p.caption) };
            if (p.first_comment) patch.first_comment = String(p.first_comment);
            const { error } = await sbAny(supabase)
              .from("social_posts")
              .update(patch)
              .eq("id", s.entityId)
              .eq("workspace_id", s.workspaceId);
            if (error) throw error;
            result = { updated_post: true, caption: p.caption };
            break;
          }
        }
        result = await insertInternalNote(
          supabase,
          s,
          userId,
          `[Optimized Social Caption]\n${String(p.caption ?? s.summary ?? s.title)}`,
        );
        break;
      }
    }

    const { error } = await sbAny(supabase)
      .from("ai_automation_suggestions")
      .update({
        status: "applied",
        applied_at: new Date().toISOString(),
        applied_result: result,
        error_message: null,
        reviewed_by: userId,
        reviewed_at: new Date().toISOString(),
      })
      .eq("id", s.id)
      .eq("workspace_id", s.workspaceId);
    if (error) throw error;
    return { ok: true, result };
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : "Failed to apply";
    await sbAny(supabase)
      .from("ai_automation_suggestions")
      .update({ status: "failed", error_message: msg })
      .eq("id", s.id)
      .eq("workspace_id", s.workspaceId);
    return { ok: false, error: msg };
  }
}
/* eslint-enable @typescript-eslint/no-explicit-any */

export const applySuggestion = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((v: unknown) => z.object({ id: z.string().uuid() }).parse(v))
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    const { data: row, error } = await supabase
      .from("ai_automation_suggestions" as never)
      .select("*")
      .eq("id", data.id)
      .maybeSingle();
    if (error) throw new Error(error.message);
    if (!row) throw new Error("Suggestion not found");
    const s = mapSuggestion(row);
    await assertWorkspaceAccess(supabase, userId, s.workspaceId);
    if (s.status === "applied") return { ok: true, alreadyApplied: true };
    return applySuggestionInternal(supabase, userId, s);
  });
