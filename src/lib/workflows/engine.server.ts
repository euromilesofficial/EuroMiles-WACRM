import { createHmac } from "node:crypto";
import type { WorkflowGraph, WorkflowRunStatus, StepStatus, ResumeState } from "./types";
import { WorkflowSuspendSignal, isSuspendSignal, signWaitToken, timeoutToMs, waitResumePath } from "./wait.server";
import {
  evalIf, evalSwitch, evalBoolean, evalNot, evalAnd, evalOr,
  evalCompareText, evalCompareNumber, evalCompareDate,
  evalContains, evalStartsWith, evalEndsWith, evalRegex,
  evalDecisionTree, evalExpression, coerceReturn,
} from "./logic-eval";
import { AI_NODE_HANDLERS } from "./ai-eval.server";
import { interpolate as sharedInterpolate } from "./variables";
import { assignNodeOutput, readNodeOutput } from "./node-outputs";
import { createBranchTracker } from "./branch-plan";
import { sbAny } from "@/lib/supabase/untyped";
import { startCampaignForWorkflow, stopCampaignForWorkflow } from "./marketing-actions.server";
import { planChannelAttempts } from "./omnichannel-plan";
import { cascadeReplied, cascadeResumeIndex, planCascade } from "./cascade-plan";
import { planDatabaseUpdate } from "./database-update-plan";

/**
 * Shared workflow execution primitive.
 *
 * Runs a DAG start-to-finish against any Supabase client (RLS user client for
 * manual runs, service-role client for queue workers). Records a `workflow_run`
 * plus one `workflow_run_step` per node, interpolates `{{path}}` variables,
 * and executes the built-in action set.
 */

export type SupabaseLike = {
  from: (table: string) => any;
};

export type ExecuteOptions = {
  supabase: SupabaseLike;
  automation: {
    id: string;
    workspace_id: string;
    version: number | null;
    graph: WorkflowGraph;
    runs_count?: number | null;
  };
  triggerSource: string;
  input: Record<string, unknown>;
  actorUserId?: string | null;
  dryRun?: boolean;
  /** Preallocated queue job id — status of the row will be updated on completion. */
  queueJobId?: string | null;
  /**
   * Re-enter an existing run that is parked in `status = 'waiting'` instead of
   * starting a new one. `input` is then the resume payload
   * (`{ body, timed_out }`), surfaced to nodes as `{{resume.body.…}}`.
   */
  resume?: ResumeState | null;
};

export type ExecuteResult = {
  runId: string;
  status: WorkflowRunStatus;
  error: { message: string; nodeId?: string } | null;
  durationMs: number;
  /**
   * Present only when `status === "waiting"`.
   *
   * `token`/`resumePath` are set for `api_call` waits only: those are the one
   * kind a third party has to call back, so the caller needs a URL to hand
   * over. `reply` and `question` waits resume from the inbound WhatsApp
   * webhook and intentionally carry no capability of their own.
   */
  wait?: {
    nodeId: string;
    kind: string;
    expiresAt: string;
    token: string | null;
    resumePath: string | null;
  } | null;
};

/**
 * Provenance for a row written by this run, or nothing at all.
 *
 * Only the five tables with lifecycle triggers get the column, so this is spread
 * into writes to `contacts`, `leads`, `deals`, `tasks` and `conversations` and
 * nowhere else. A dry run stamps nothing — it writes nothing either.
 */
function stamp(ctx: { runId?: string; dryRun?: boolean }): { automation_run_id?: string } {
  return ctx.runId && !ctx.dryRun ? { automation_run_id: ctx.runId } : {};
}

export async function executeAutomation(opts: ExecuteOptions): Promise<ExecuteResult> {
  const { supabase, automation, triggerSource, input } = opts;
  const graph = automation.graph ?? { nodes: [], edges: [] };
  const startedAt = Date.now();

  const resuming = !!opts.resume;
  let runId: string;

  if (resuming) {
    // Re-entering a parked run: reuse its row, do not create a second one.
    runId = opts.resume!.runId;
    const { error: reopenErr } = await supabase
      .from("workflow_runs")
      .update({
        status: "running" satisfies WorkflowRunStatus,
        waiting_node_id: null,
        wait_expires_at: null,
        wait_kind: null,
        wait_meta: null,
      })
      .eq("id", runId);
    if (reopenErr) throw new Error(`Failed to reopen run: ${reopenErr.message}`);
  } else {
    const { data: run, error: runErr } = await supabase
      .from("workflow_runs")
      .insert({
        workspace_id: automation.workspace_id,
        automation_id: automation.id,
        version: automation.version ?? 1,
        status: "running" satisfies WorkflowRunStatus,
        trigger_source: triggerSource,
        input: input as any,
        // The run whose write triggered this one; the attribution views walk
        // these links to name a cross-automation cycle.
        parent_run_id: runParentRunId(input),
        // Recorded at start (not at park) so the inbound webhook can find a
        // parked run from the contact who replied, without a token.
        contact_id: runContactId(input),
        conversation_id: runConversationId(input),
      })
      .select("id")
      .single();

    if (runErr || !run) throw new Error(`Failed to start run: ${runErr?.message}`);
    runId = run.id as string;
  }

  const ordered = orderNodes(graph);
  const getWorkspaceTimezone = memoWorkspaceTimezone(supabase, automation.workspace_id);
  const startIndex = resuming ? Math.max(0, Math.min(opts.resume!.fromIndex, ordered.length)) : 0;

  let variables: Record<string, unknown>;

  if (resuming) {
    // Variables snapshot persisted at suspend time, plus the resume payload.
    const payload = (input ?? {}) as { body?: unknown; timed_out?: boolean };
    variables = { ...(opts.resume!.variables ?? {}) };
    variables.resume = {
      body: payload.body ?? {},
      timed_out: payload.timed_out === true,
      at: new Date().toISOString(),
    };
    variables.__wait = { ...(opts.resume!.waitMeta ?? {}) };
  } else {
    // Load scoped variables (global / env / workflow-scoped) for this workspace.
    const { data: varRows } = await supabase
      .from("workflow_variables")
      .select("scope, key, value, is_secret")
      .eq("workspace_id", automation.workspace_id)
      .or(`automation_id.is.null,automation_id.eq.${automation.id}`);
    const { composeBag } = await import("./variables");
    const scopedVars = ((varRows ?? []) as Array<{ scope: never; key: string; value: unknown; is_secret: boolean }>);
    const baseBag = composeBag(scopedVars, {});

    variables = {
      ...baseBag,
      trigger: input,
      actor: { userId: opts.actorUserId ?? null },
    };
  }

  let finalStatus: WorkflowRunStatus = "success";
  let runError: { message: string; nodeId?: string } | null = null;

  // Branch routing. Nodes are visited in BFS order, so a source is decided
  // before its targets; `outputOf` reads the variable bag, which on a resumed
  // run is the snapshot persisted at park time — so the second pass reaches the
  // same conclusions the first one did. See `branch-plan.ts`.
  const branchTracker = createBranchTracker({
    edges: graph.edges ?? [],
    isTrigger: (n) => String(n.type ?? "").startsWith("trigger."),
    outputOf: (nodeId) => readNodeOutput(variables, nodeId),
  });

  for (let i = 0; i < ordered.length; i++) {
    const node = ordered[i];

    // Decide this node even when it ran on a previous pass: the verdict is what
    // its own targets are judged against.
    const decision = branchTracker.visit(node);

    // A resumed run re-enters at the node that parked it. Everything before
    // that node already ran — and may have had side effects (sent a message,
    // called an API, written a record) — so it must not run a second time.
    if (resuming && i < startIndex) continue;

    // Not reached: the branch taken upstream did not lead here. Recorded as a
    // skipped step rather than silently omitted, so the run log and the
    // builder's per-node results show *why* a node did not fire.
    if (!decision.run) {
      await supabase.from("workflow_run_steps").insert({
        run_id: runId,
        workspace_id: automation.workspace_id,
        node_id: node.id,
        node_type: node.type,
        status: "skipped" satisfies StepStatus,
        sort_order: i,
        output: {
          skipped: true,
          reason: "branch",
          taken_branch: decision.takenBranch ?? null,
          decided_by: decision.skippedBy ?? null,
        } as any,
      });
      continue;
    }

    const stepStart = Date.now();

    const reuseStepId =
      resuming && i === startIndex && opts.resume?.stepId ? opts.resume.stepId : null;

    let stepId: string;
    if (reuseStepId) {
      // Reuse the parked step row instead of inserting a duplicate for the node
      // that suspended the run.
      const { error: reopenStepErr } = await supabase
        .from("workflow_run_steps")
        .update({
          status: "running" satisfies StepStatus,
          error: null,
          input: interpolate(node.config, variables) as any,
        })
        .eq("id", reuseStepId);
      if (reopenStepErr) {
        finalStatus = "failed";
        runError = { message: `Step reopen failed: ${reopenStepErr.message}`, nodeId: node.id };
        break;
      }
      stepId = reuseStepId;
    } else {
      const { data: step, error: stepErr } = await supabase
        .from("workflow_run_steps")
        .insert({
          run_id: runId,
          workspace_id: automation.workspace_id,
          node_id: node.id,
          node_type: node.type,
          status: "running" satisfies StepStatus,
          sort_order: i,
          input: interpolate(node.config, variables) as any,
        })
        .select("id")
        .single();

      if (stepErr || !step) {
        finalStatus = "failed";
        runError = { message: `Step insert failed: ${stepErr?.message}`, nodeId: node.id };
        break;
      }
      stepId = step.id as string;
    }

    // Per-node retry with exponential backoff + per-node timeout.
    //   retry:      { attempts?: number (1-5), backoff_ms?: number }
    //   timeout_ms: hard ceiling per attempt (default 30s, max 60s)
    const retryCfg = (node.config?.retry ?? {}) as { attempts?: number; backoff_ms?: number };
    const maxAttempts = Math.min(5, Math.max(1, Number(retryCfg.attempts ?? 1)));
    const baseBackoff = Math.min(10_000, Math.max(0, Number(retryCfg.backoff_ms ?? 300)));
    const timeoutMs = Math.min(60_000, Math.max(1_000, Number(node.config?.timeout_ms ?? 30_000)));

    let attempt = 0;
    let lastErr: unknown = null;
    let suspend: WorkflowSuspendSignal | null = null;
    while (attempt < maxAttempts) {
      attempt++;
      try {
        const output = await withTimeout(
          executeNode(node, variables, {
            supabase,
            workspaceId: automation.workspace_id,
            workflowId: automation.id,
            runId,
            dryRun: !!opts.dryRun,
            getWorkspaceTimezone,
          }),
          timeoutMs,
          `Node ${node.type} timed out after ${timeoutMs}ms`,
        );
        // Addressed through the namespace helper: a node whose id collides with
        // an engine namespace (`trigger`, `contact`, …) is stored under
        // `nodes.<id>` instead of silently overwriting the trigger payload.
        const write = assignNodeOutput(variables, node.id, output);
        if (write.shadowed) {
          console.warn(
            "[workflows] node id %s shadows a reserved variable namespace; its output is only available as {{%s}}",
            node.id,
            write.path,
          );
        }

        await supabase
          .from("workflow_run_steps")
          .update({
            status: "success",
            output: (output ?? null) as any,
            duration_ms: Date.now() - stepStart,
            finished_at: new Date().toISOString(),
            attempts: attempt,
          })
          .eq("id", stepId);
        lastErr = null;
        break;
      } catch (err) {
        // Suspending is not a failure: stop retrying and park the run.
        if (isSuspendSignal(err)) {
          suspend = err;
          lastErr = null;
          break;
        }
        lastErr = err;
        if (attempt < maxAttempts) {
          const wait = baseBackoff * Math.pow(2, attempt - 1);
          await new Promise((r) => setTimeout(r, Math.min(wait, 5_000)));
        }
      }
    }

    if (lastErr) {
      const message = lastErr instanceof Error ? lastErr.message : String(lastErr);
      await supabase
        .from("workflow_run_steps")
        .update({
          status: "failed",
          error: { message, attempts: attempt },
          duration_ms: Date.now() - stepStart,
          finished_at: new Date().toISOString(),
          attempts: attempt,
        })
        .eq("id", stepId);
      finalStatus = "failed";
      runError = { message, nodeId: node.id };
      break;
    }

    if (suspend) {
        // Park the run: persist position, variables, wait token hash and expiry.
        // The run row keeps `finished_at = NULL` because it is not finished.
        await supabase
          .from("workflow_run_steps")
          .update({
            status: "skipped" satisfies StepStatus,
            output: { waiting: true, kind: suspend.kind, expires_at: suspend.expiresAt } as any,
            duration_ms: Date.now() - stepStart,
            attempts: attempt,
          })
          .eq("id", stepId);

        await supabase
          .from("workflow_runs")
          .update({
            status: "waiting" satisfies WorkflowRunStatus,
            output: variables as any,
            waiting_node_id: node.id,
            wait_kind: suspend.kind,
            wait_expires_at: suspend.expiresAt,
            wait_meta: { stepId, fromIndex: i, ...suspend.meta } as any,
            duration_ms: Date.now() - startedAt,
          })
          .eq("id", runId);

        await supabase
          .from("automations")
          .update({ last_run_at: new Date().toISOString() })
          .eq("id", automation.id);

        // Only an external caller needs a resume capability. A mint failure
        // (missing secret) must not un-park the run: the wait still expires
        // normally, so we degrade to "no callback URL" and log it.
        let token: string | null = null;
        if (suspend.kind === "api_call") {
          try {
            token = signWaitToken({
              run: runId,
              kind: suspend.kind,
              exp: Math.floor(Date.parse(suspend.expiresAt) / 1000),
            });
          } catch (err) {
            console.error(
              "[workflows] cannot mint resume token for run %s: %s",
              runId,
              err instanceof Error ? err.message : String(err),
            );
          }
        }

        return {
          runId,
          status: "waiting" satisfies WorkflowRunStatus,
          error: null,
          durationMs: Date.now() - startedAt,
          wait: {
            nodeId: node.id,
            kind: suspend.kind,
            expiresAt: suspend.expiresAt,
            token,
            resumePath: token ? waitResumePath(token) : null,
          },
        };
      }
  }

  const durationMs = Date.now() - startedAt;

  await supabase
    .from("workflow_runs")
    .update({
      status: finalStatus,
      output: variables as any,
      error: (runError ?? null) as any,
      duration_ms: durationMs,
      finished_at: new Date().toISOString(),
    })
    .eq("id", runId);

  await supabase
    .from("automations")
    .update({
      last_run_at: new Date().toISOString(),
      last_run_status: finalStatus,
      runs_count: (automation.runs_count ?? 0) + 1,
    })
    .eq("id", automation.id);

  return { runId, status: finalStatus, error: runError, durationMs, wait: null };
}

function orderNodes(graph: WorkflowGraph) {
  const trigger = graph.nodes.find((n) => n.type.startsWith("trigger."));
  if (!trigger) return graph.nodes;
  const seen = new Set<string>([trigger.id]);
  const ordered = [trigger];
  const queue = [trigger.id];
  while (queue.length) {
    const id = queue.shift()!;
    for (const edge of graph.edges.filter((e) => e.source === id)) {
      if (seen.has(edge.target)) continue;
      const next = graph.nodes.find((n) => n.id === edge.target);
      if (!next) continue;
      seen.add(next.id);
      ordered.push(next);
      queue.push(next.id);
    }
  }
  return ordered;
}

function interpolate(value: unknown, vars: Record<string, unknown>): unknown {
  return sharedInterpolate(value, vars);
}

/** Contact carried by the trigger payload, if any. */
/**
 * Contact id carried by the trigger payload (`{ contact_id }`, falling back to
 * `{ contact: { id } }`). Stored on the run row at start.
 */
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * The run that caused this one, as stamped by the lifecycle trigger on the row it
 * wrote (`__meta.parent_run_id`). Anything that is not a uuid is dropped here; the
 * database independently drops a parent from another workspace
 * (`wf_run_parent_guard`), because a payload is attacker-influenced data.
 */
export function runParentRunId(input: Record<string, unknown> | undefined): string | null {
  const meta = (input as { __meta?: { parent_run_id?: unknown } } | undefined)?.__meta;
  const id = String(meta?.parent_run_id ?? "").trim();
  return UUID_RE.test(id) ? id : null;
}

function runContactId(input: Record<string, unknown> | undefined): string | null {
  const direct = String((input as Record<string, unknown> | undefined)?.contact_id ?? "").trim();
  if (direct) return direct;
  const nested = (input as { contact?: { id?: unknown } } | undefined)?.contact?.id;
  const id = String(nested ?? "").trim();
  return id || null;
}

/**
 * Resolves the workspace timezone once per run (`organizations.timezone`),
 * memoised so a graph with several date-aware nodes costs one query, not one
 * per node. Any failure degrades to `null` (⇒ UTC) rather than failing a run.
 */
function memoWorkspaceTimezone(
  supabase: SupabaseLike,
  workspaceId: string,
): () => Promise<string | null> {
  let cached: Promise<string | null> | null = null;
  return () => {
    cached ??= (async () => {
      try {
        const { data: ws } = await sbAny(supabase)
          .from("workspaces")
          .select("organization_id")
          .eq("id", workspaceId)
          .maybeSingle();
        const orgId = (ws as { organization_id?: string | null } | null)?.organization_id;
        if (!orgId) return null;
        const { data: org } = await sbAny(supabase)
          .from("organizations")
          .select("timezone")
          .eq("id", orgId)
          .maybeSingle();
        const tz = (org as { timezone?: string | null } | null)?.timezone;
        return tz && tz.trim() ? tz.trim() : null;
      } catch {
        return null;
      }
    })();
    return cached;
  };
}

function runConversationId(input: Record<string, unknown> | undefined): string | null {
  const id = String((input as Record<string, unknown> | undefined)?.conversation_id ?? "").trim();
  return id || null;
}

function resolveContactId(vars: Record<string, unknown>): string {
  const trigger = (vars.trigger ?? {}) as { contact_id?: unknown; contact?: { id?: unknown } | null };
  return String(trigger.contact_id ?? trigger.contact?.id ?? "");
}

/** Pragmatic address check: one "@", no spaces, a dotted domain. Not full RFC 5322. */
export function isValidEmailAddress(value: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
}

/** Accepts an object, or a JSON string holding one; anything else yields {}. */
function parseJsonObject(value: unknown): Record<string, unknown> {
  if (value && typeof value === "object" && !Array.isArray(value)) return value as Record<string, unknown>;
  if (typeof value === "string" && value.trim()) {
    try {
      const parsed = JSON.parse(value);
      if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) return parsed as Record<string, unknown>;
    } catch { /* ignore */ }
  }
  return {};
}

/** Literal-host SSRF guard (no DNS lookup): http(s) only, no loopback / private ranges. */
function assertSafeWebhookUrl(raw: string): void {
  let u: URL;
  try { u = new URL(raw); } catch { throw new Error("Invalid webhook URL"); }
  if (u.protocol !== "http:" && u.protocol !== "https:") throw new Error("Only http(s) webhook URLs are allowed");
  const h = u.hostname.toLowerCase();
  const blocked =
    h === "localhost" || h === "0.0.0.0" || h.endsWith(".local") ||
    h === "::1" || h.startsWith("fe80:") || h.startsWith("fc") || h.startsWith("fd") ||
    /^127\./.test(h) || /^10\./.test(h) || /^192\.168\./.test(h) || /^169\.254\./.test(h) ||
    /^172\.(1[6-9]|2[0-9]|3[0-1])\./.test(h) || /^100\.(6[4-9]|[7-9][0-9]|1[01][0-9]|12[0-7])\./.test(h);
  if (blocked) throw new Error("Private / loopback webhook hosts are not allowed");
}

async function withTimeout<T>(p: Promise<T>, ms: number, message: string): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      p,
      new Promise<T>((_, reject) => {
        timer = setTimeout(() => reject(new Error(message)), ms);
      }),
    ]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}


/**
 * Target conversation for inbox nodes: the node's configured `conversation_id`
 * first, otherwise the conversation carried by the run context (trigger payload).
 */
export function resolveConversationId(
  input: Record<string, unknown>,
  vars: Record<string, unknown>,
): string {
  const trigger = (vars.trigger ?? {}) as { conversation_id?: unknown; conversation?: { id?: unknown } | null };
  const fromTrigger = trigger.conversation_id ?? trigger.conversation?.id ?? "";
  return String(input.conversation_id || fromTrigger || "").trim();
}

/**
 * Normalises a phone number to E.164 (`+` then 8-15 digits, first digit 1-9).
 * Spaces, dashes, dots and parentheses are accepted and removed. Returns null
 * when the value cannot be a valid international number.
 */
export function toE164(raw: string): string | null {
  const cleaned = raw.replace(/[\s\-().]/g, "");
  return /^\+[1-9]\d{7,14}$/.test(cleaned) ? cleaned : null;
}

export async function executeNode(
  node: { id: string; type: string; config: Record<string, unknown> },
  vars: Record<string, unknown>,
  ctx: {
    supabase: SupabaseLike;
    workspaceId: string;
    workflowId?: string;
    /**
     * Run these writes belong to. Stamped on every row written to a table whose
     * triggers can start another run, so a cycle can be attributed to the runs
     * that produced it (see 20261128230000_workflow_run_attribution.sql).
     */
    runId?: string;
    dryRun: boolean;
    /** Lazily resolves `organizations.timezone`; memoised once per run. */
    getWorkspaceTimezone?: () => Promise<string | null>;
  },
): Promise<unknown> {
  const input = interpolate(node.config, vars) as Record<string, unknown>;
  if (node.type.startsWith("trigger.")) return input;

  if (node.type.startsWith("ai.")) {
    const handler = AI_NODE_HANDLERS[node.type];
    if (!handler) throw new Error(`Unknown AI node: ${node.type}`);
    if (ctx.dryRun) return { skipped: true, ai: true, node: node.type };
    return handler(input, { workspaceId: ctx.workspaceId, dryRun: ctx.dryRun });
  }

  switch (node.type) {
    case "logic.delay": {
      const unit = String(input.unit ?? "seconds");
      const factor = unit === "minutes" ? 60_000 : unit === "hours" ? 3_600_000 : unit === "days" ? 86_400_000 : 1_000;
      const ms = Math.min(Number(input.duration ?? 0) * factor, 5_000);
      await new Promise((r) => setTimeout(r, ms));
      return { delayed_ms: ms };
    }
    /* ── Loop (bounded) ───────────────────────────────────────────────────
     * The engine executes each node exactly once in BFS order — there is no
     * sub-graph re-execution — so "loop" materialises the item list for
     * downstream nodes and hard-caps how much of it can be produced.
     * `max_iterations` is enforced here; downstream steps read
     * `{{<loopNodeId>.iterations}}` / `.count`.
     */
    case "logic.loop": {
      const cap = Math.min(10_000, Math.max(1, Math.trunc(Number(input.max_iterations ?? 1000)) || 1000));
      const raw = input.items;
      let items: unknown[];
      if (Array.isArray(raw)) items = raw;
      else if (typeof raw === "string" && raw.trim()) {
        try {
          const parsed = JSON.parse(raw);
          items = Array.isArray(parsed) ? parsed : [parsed];
        } catch {
          // A non-JSON string expression is treated as a single value.
          items = raw.split(",").map((p) => p.trim()).filter(Boolean);
        }
      } else if (raw === null || raw === undefined || raw === "") items = [];
      else items = [raw];

      const limited = items.slice(0, cap);
      return {
        count: limited.length,
        total: items.length,
        truncated: items.length > cap,
        max_iterations: cap,
        iterations: limited.map((item, index) => ({ index, item })),
        items: limited,
      };
    }

    /* ── Suspend/resume family ────────────────────────────────────────────
     * These nodes throw `WorkflowSuspendSignal` on first entry; the engine
     * parks the run (`status = 'waiting'`) and re-enters the same node later
     * with `vars.resume` + `vars.__wait` populated. `__wait.nodeId` scopes the
     * resume payload to THIS node, so a graph with several waits resumes each
     * one independently.
     */
    case "logic.wait_for_reply":
    case "control.wait_for_reply": {
      const wait = (vars.__wait ?? {}) as { nodeId?: string; attempts?: number };
      const mine = wait.nodeId === node.id && !!vars.resume;
      const timeoutMs = timeoutToMs(input.timeout ?? input.timeout_hours, input.timeout_unit ?? input.unit ?? "hours");

      if (!mine) {
        throw new WorkflowSuspendSignal({
          nodeId: node.id,
          kind: "reply",
          timeoutMs,
          meta: { nodeId: node.id, channels: input.channels ?? "any", prompt: input.prompt ?? null },
        });
      }

      const resume = vars.resume as { body?: Record<string, unknown>; timed_out?: boolean };
      const body = (resume.body ?? {}) as Record<string, unknown>;
      const text = String(body.text ?? body.message ?? body.answer ?? body.body ?? "").trim();
      return {
        // `branch` is what the engine routes on: without it, a graph wired
        // "Timed out → chase the customer" could never take that path.
        branch: resume.timed_out === true ? "timeout" : "replied",
        replied: !resume.timed_out && text.length > 0,
        timed_out: resume.timed_out === true,
        text,
        message: body,
        received_at: new Date().toISOString(),
      };
    }

    case "control.wait_for_api_call":
    case "control.resume_from_api": {
      const wait = (vars.__wait ?? {}) as { nodeId?: string };
      const mine = wait.nodeId === node.id && !!vars.resume;
      const timeoutMs = timeoutToMs(input.timeout, input.timeout_unit ?? "hours");

      if (!mine) {
        throw new WorkflowSuspendSignal({
          nodeId: node.id,
          kind: "api_call",
          timeoutMs,
          meta: { nodeId: node.id, label: input.label ?? null },
        });
      }

      const resume = vars.resume as { body?: Record<string, unknown>; timed_out?: boolean; at?: string };
      return {
        branch: resume.timed_out === true ? "timeout" : "received",
        received: resume.timed_out !== true,
        timed_out: resume.timed_out === true,
        body: (resume.body ?? {}) as Record<string, unknown>,
        received_at: resume.at ?? new Date().toISOString(),
      };
    }

    case "control.ask_question": {
      const { validateAnswer, parseOptions, defaultRetryMessage } = await import("./answer-validation");
      const { sendWorkflowPrompt } = await import("./outbound-prompt.server");

      const validation = String(input.validation ?? "any");
      const options = parseOptions(String(input.options ?? ""));
      const maxRetries = Math.min(10, Math.max(0, Math.trunc(Number(input.max_retries ?? 2)) || 0));
      const timeoutMs = timeoutToMs(input.timeout, input.timeout_unit ?? "hours");
      const outputVariable = String(input.output_variable ?? "").trim();
      const question = String(input.message ?? "").trim();

      const wait = (vars.__wait ?? {}) as { nodeId?: string; attempts?: number };
      const mine = wait.nodeId === node.id && !!vars.resume;
      const attempts = mine ? Math.max(0, Math.trunc(Number(wait.attempts ?? 0))) : 0;

      const contactId = String(input.contact_id ?? resolveContactId(vars) ?? "").trim();
      const conversationId = String(input.conversation_id ?? "").trim() || null;
      const channelAccountId = String(input.channel_account_id ?? "") || null;

      if (!mine) {
        const sent = ctx.dryRun
          ? { sent: false, reason: "dry_run" as const }
          : await sendWorkflowPrompt(ctx.supabase, {
              workspaceId: ctx.workspaceId,
              text: question || String(input.retry_message ?? ""),
              contactId: contactId || null,
              conversationId,
              channelAccountId,
              idempotencyKey: `wf_${ctx.workflowId ?? "flow"}_${node.id}_0`,
            });
        throw new WorkflowSuspendSignal({
          nodeId: node.id,
          kind: "question",
          timeoutMs,
          meta: { nodeId: node.id, attempts: 0, question, validation, sent: sent.sent, output_variable: outputVariable },
        });
      }

      const resume = vars.resume as { body?: Record<string, unknown>; timed_out?: boolean };
      if (resume.timed_out === true) {
        const giveUp = { answer: "", attempts, gave_up: true, timed_out: true, reason: "timeout" };
        if (outputVariable) vars[outputVariable] = "";
        return giveUp;
      }

      const body = (resume.body ?? {}) as Record<string, unknown>;
      const incoming = body.answer ?? body.text ?? body.message ?? body.body ?? "";
      const verdict = validateAnswer(incoming, {
        validation,
        options: String(input.options ?? ""),
        pattern: String(input.pattern ?? ""),
        // "1 August" means the 1st of August in the *business's* calendar, so a
        // date answer is normalised against the workspace timezone rather than
        // the server's.
        timezone: (await ctx.getWorkspaceTimezone?.()) ?? null,
      });
      const usedAttempts = attempts + 1;

      if (verdict.valid) {
        if (outputVariable) vars[outputVariable] = verdict.value;
        return { answer: verdict.value, attempts: usedAttempts, gave_up: false, reason: null };
      }

      if (usedAttempts > maxRetries) {
        if (outputVariable) vars[outputVariable] = "";
        return { answer: verdict.value, attempts: usedAttempts, gave_up: true, reason: verdict.reason };
      }

      const retryText =
        String(input.retry_message ?? "").trim() || defaultRetryMessage(verdict.reason, options);
      if (!ctx.dryRun) {
        await sendWorkflowPrompt(ctx.supabase, {
          workspaceId: ctx.workspaceId,
          text: retryText,
          contactId: contactId || null,
          conversationId,
          channelAccountId,
          idempotencyKey: `wf_${ctx.workflowId ?? "flow"}_${node.id}_${usedAttempts}`,
        });
      }
      throw new WorkflowSuspendSignal({
        nodeId: node.id,
        kind: "question",
        timeoutMs,
        meta: { nodeId: node.id, attempts: usedAttempts, question, validation, output_variable: outputVariable },
      });
    }

    case "logic.if":
      return evalIf(input);
    case "logic.switch":
      return evalSwitch(input);
    case "logic.boolean":
      return evalBoolean(input);
    case "logic.not":
      return evalNot(input);
    case "logic.and":
      return evalAnd(input);
    case "logic.or":
      return evalOr(input);
    case "logic.compare_text":
      return evalCompareText(input);
    case "logic.compare_number":
      return evalCompareNumber(input);
    case "logic.compare_date":
      return evalCompareDate(input);
    case "logic.contains":
      return evalContains(input);
    case "logic.starts_with":
      return evalStartsWith(input);
    case "logic.ends_with":
      return evalEndsWith(input);
    case "logic.regex":
      return evalRegex(input);
    case "logic.decision_tree":
      return evalDecisionTree(input);
    case "logic.expression": {
      const raw = evalExpression(String(input.expression ?? ""));
      return { value: coerceReturn(raw, input.type as string | undefined) };
    }
    case "logic.set_variable":
      return { name: String(input.name ?? ""), value: input.value };

    case "action.notify.internal": {
      if (ctx.dryRun) return { skipped: true };
      // notifications has no workspace_id column (it has organization_id) and
      // user_id is NOT NULL; RLS only lets a user insert their own rows, so
      // write through the guarded service-role client after confirming the
      // recipient belongs to this workspace's organization.
      const recipientId = String(input.user_id ?? "").trim();
      if (!recipientId) return { skipped: true, reason: "no_recipient" };
      const { supabaseAdmin } = await import("@/lib/demo/admin-write-guard.server");
      const admin = sbAny(supabaseAdmin);
      const { data: ws, error: wsErr } = await admin
        .from("workspaces")
        .select("organization_id")
        .eq("id", ctx.workspaceId)
        .maybeSingle();
      if (wsErr) throw new Error(wsErr.message);
      const organizationId: string | null = ws?.organization_id ?? null;
      if (!organizationId) throw new Error("Workspace organization not found");
      const { data: member, error: memErr } = await admin
        .from("organization_members")
        .select("user_id")
        .eq("organization_id", organizationId)
        .eq("user_id", recipientId)
        .maybeSingle();
      if (memErr) throw new Error(memErr.message);
      if (!member) return { skipped: true, reason: "recipient_not_in_organization" };
      const { error } = await admin.from("notifications").insert({
        user_id: recipientId,
        organization_id: organizationId,
        channel: "in_app",
        status: "unread",
        title: String(input.title ?? "Workflow notification"),
        body: input.body ?? null,
        category: "workflow",
        action_url: ctx.workflowId ? `/automations/${ctx.workflowId}` : "/automations",
        data: { source: "workflow", workspace_id: ctx.workspaceId, workflow_id: ctx.workflowId },
      });
      if (error) throw new Error(error.message);
      return { delivered: true };
    }
    case "action.contact.add_tag": {
      if (ctx.dryRun) return { skipped: true };
      const contactId = String(input.contact_id ?? "");
      const tag = String(input.tag ?? "").trim();
      if (!contactId || !tag) throw new Error("contact_id and tag required");
      const { data: contact } = await ctx.supabase
        .from("contacts")
        .select("id, tags")
        .eq("id", contactId)
        .single();
      const nextTags = Array.from(new Set([...(contact?.tags ?? []), tag]));
      const { error } = await sbAny(ctx.supabase)
        .from("contacts")
        .update({ tags: nextTags, ...stamp(ctx) })
        .eq("id", contactId);
      if (error) throw new Error(error.message);
      return { tags: nextTags };
    }
    case "action.marketing.add_tag": {
      const contactId = String(input.contact_id ?? "").trim();
      const tag = String(input.tag ?? "").trim();
      if (!contactId) throw new Error("Choose a contact for this step.");
      if (!tag) throw new Error("Tag is required for this step.");
      if (ctx.dryRun) return { simulated: true, input };
      const { data: contact, error: readErr } = await sbAny(ctx.supabase)
        .from("contacts")
        .select("id, tags")
        .eq("id", contactId)
        .eq("workspace_id", ctx.workspaceId)
        .maybeSingle();
      if (readErr) throw new Error(readErr.message);
      if (!contact) throw new Error("Contact not found in this workspace.");
      const nextTags = Array.from(new Set([...(contact.tags ?? []), tag]));
      const { error } = await sbAny(ctx.supabase)
        .from("contacts")
        .update({ tags: nextTags })
        .eq("id", contactId)
        .eq("workspace_id", ctx.workspaceId);
      if (error) throw new Error(error.message);
      return { contact_id: contactId, tags: nextTags };
    }
    case "action.marketing.start_campaign": {
      const campaignId = String(input.campaign_id ?? "").trim();
      if (!campaignId) throw new Error("Choose a campaign for this step.");
      if (String(input.contact_id ?? "").trim()) {
        throw new Error("Starting a campaign for a single contact is not supported. Remove the contact to start the campaign.");
      }
      if (ctx.dryRun) return { simulated: true, input };
      // Resuming a paused campaign sends real messages, so the author must opt in per node.
      if (input.confirm_send !== true) {
        throw new Error("Tick 'I understand this sends real messages' on this step before it can start a campaign.");
      }
      return startCampaignForWorkflow({ supabase: ctx.supabase, workspaceId: ctx.workspaceId }, campaignId);
    }
    case "action.marketing.stop_campaign": {
      const campaignId = String(input.campaign_id ?? "").trim();
      if (!campaignId) throw new Error("Choose a campaign for this step.");
      if (ctx.dryRun) return { simulated: true, input };
      const contactId = String(input.contact_id ?? "").trim() || null;
      const result = await stopCampaignForWorkflow({ supabase: ctx.supabase, workspaceId: ctx.workspaceId }, campaignId, contactId);
      return { ...result, reason: input.reason ?? null };
    }
    case "action.whatsapp.assign_conversation": {
      if (ctx.dryRun) return { simulated: true, input };
      const conversationId = resolveConversationId(input, vars);
      const assigneeId = String(input.assignee_id ?? "").trim();
      const teamId = String(input.team_id ?? "").trim();
      if (!conversationId) throw new Error("Choose a conversation for this step.");
      if (!assigneeId && !teamId) throw new Error("Choose an assignee or a team for this step.");
      // The assignee must be an active member of this workspace, so a user id
      // from another tenant can never be written onto a conversation.
      if (assigneeId) {
        const { data: member } = await sbAny(ctx.supabase)
          .from("workspace_members")
          .select("user_id")
          .eq("workspace_id", ctx.workspaceId)
          .eq("user_id", assigneeId)
          .eq("status", "active")
          .maybeSingle();
        if (!member) throw new Error("The chosen assignee is not an active member of this workspace.");
      }
      // Scope by workspace so a conversation id from another tenant matches nothing.
      const { data, error } = await sbAny(ctx.supabase)
        .from("conversations")
        .update({
          assigned_to: assigneeId || null,
          assigned_team_id: teamId || null,
          assigned_at: new Date().toISOString(),
          ...stamp(ctx),
        })
        .eq("id", conversationId)
        .eq("workspace_id", ctx.workspaceId)
        .select("id")
        .maybeSingle();
      if (error) throw new Error(error.message);
      if (!data) throw new Error("Conversation not found in this workspace.");
      return { conversation_id: conversationId, assigned_to: assigneeId || null, assigned_team_id: teamId || null };
    }
    case "action.instagram.send_message": {
      const body = String(input.body ?? "").trim();
      if (!body) throw new Error("Message body is required for this step.");
      const contactId = String(input.contact_id ?? "").trim();
      const conversationId = resolveConversationId(input, vars);
      if (!contactId && !conversationId) throw new Error("Choose a contact or a conversation for this step.");
      if (ctx.dryRun) return { simulated: true, input };

      const db = sbAny(ctx.supabase);
      // When the run has a conversation, load it to find the Instagram account the
      // thread belongs to and the contact it is with. Scoped to the workspace.
      let accountId = "";
      let recipientContactId = contactId;
      if (conversationId) {
        const { data: conv, error: convErr } = await db
          .from("conversations")
          .select("id, contact_id, metadata")
          .eq("id", conversationId)
          .eq("workspace_id", ctx.workspaceId)
          .maybeSingle();
        if (convErr) throw new Error(convErr.message);
        if (!conv) throw new Error("Conversation not found in this workspace.");
        const meta = (conv.metadata ?? {}) as Record<string, unknown>;
        accountId = String(meta.account_id ?? "");
        if (!recipientContactId) recipientContactId = String(conv.contact_id ?? "");
      }
      if (!recipientContactId) throw new Error("Could not resolve the contact for this step.");

      // Recipient: the contact's Instagram-scoped id (IGSID).
      const { data: ident, error: identErr } = await db
        .from("channel_identities")
        .select("external_id")
        .eq("contact_id", recipientContactId)
        .eq("channel", "instagram")
        .maybeSingle();
      if (identErr) throw new Error(identErr.message);
      const recipientId = String((ident as { external_id?: string } | null)?.external_id ?? "").trim();
      if (!recipientId) throw new Error("This contact has no Instagram account linked.");

      // Sending account: the thread's account, else the workspace's connected account.
      // The access token is encrypted, so this lookup runs on the admin client, still workspace-scoped.
      const { supabaseAdmin: igAdmin } = await import("@/lib/demo/admin-write-guard.server");
      const accountSelect = "id, page_id, ig_user_id, access_token_ciphertext, status, workspace_id";
      const accountQuery = accountId
        ? sbAny(igAdmin).from("instagram_accounts").select(accountSelect).eq("id", accountId).eq("workspace_id", ctx.workspaceId)
        : sbAny(igAdmin).from("instagram_accounts").select(accountSelect).eq("workspace_id", ctx.workspaceId).eq("status", "connected").order("connected_at", { ascending: true }).limit(1);
      const { data: acc, error: accErr } = await accountQuery.maybeSingle();
      if (accErr) throw new Error(accErr.message);
      const account = acc as {
        page_id?: string | null; ig_user_id?: string | null; access_token_ciphertext?: string | null; status?: string | null;
      } | null;
      if (!account) throw new Error("No Instagram account is connected to this workspace.");
      if (account.status && account.status !== "connected") throw new Error(`Instagram account is ${account.status}.`);
      if (!account.access_token_ciphertext || !(account.page_id || account.ig_user_id)) {
        throw new Error("Instagram access token is missing. Reconnect the account.");
      }

      const { sendInstagramMessage } = await import("@/lib/instagram/send.server");
      const res = await sendInstagramMessage({
        senderId: (account.page_id || account.ig_user_id) as string,
        accessTokenCipher: account.access_token_ciphertext,
        recipientId,
        text: body,
      });
      return { message_id: res.messageId, status: "sent" };
    }
    case "action.whatsapp.add_label": {
      if (ctx.dryRun) return { simulated: true, input };
      const conversationId = resolveConversationId(input, vars);
      const name = String(input.label ?? "").trim();
      const color = String(input.color ?? "").trim() || "#3B82F6";
      if (!conversationId) throw new Error("Choose a conversation for this step.");
      if (!name) throw new Error("Label name required.");
      const db = sbAny(ctx.supabase);
      const { data: conv, error: convErr } = await db
        .from("conversations")
        .select("id")
        .eq("id", conversationId)
        .eq("workspace_id", ctx.workspaceId)
        .maybeSingle();
      if (convErr) throw new Error(convErr.message);
      if (!conv) throw new Error("Conversation not found in this workspace.");
      // Reuse an existing workspace label with the same name (case-insensitive), else create it.
      const { data: existing, error: findErr } = await db
        .from("conversation_labels")
        .select("id")
        .eq("workspace_id", ctx.workspaceId)
        .ilike("name", name)
        .maybeSingle();
      if (findErr) throw new Error(findErr.message);
      let labelId = (existing as { id?: string } | null)?.id;
      if (!labelId) {
        const { data: created, error: createErr } = await db
          .from("conversation_labels")
          .insert({ workspace_id: ctx.workspaceId, name, color })
          .select("id")
          .single();
        if (createErr) throw new Error(createErr.message);
        labelId = (created as { id: string }).id;
      }
      const { error: assignErr } = await db
        .from("conversation_label_assignments")
        .upsert(
          { workspace_id: ctx.workspaceId, conversation_id: conversationId, label_id: labelId },
          { onConflict: "conversation_id,label_id" },
        );
      if (assignErr) throw new Error(assignErr.message);
      return { conversation_id: conversationId, label_id: labelId, label: name };
    }
    case "action.http.request": {
      if (ctx.dryRun) return { skipped: true };
      const url = String(input.url ?? "");
      if (!url) throw new Error("url required");
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 15_000);
      try {
        const res = await fetch(url, {
          method: String(input.method ?? "GET"),
          headers: (input.headers as Record<string, string>) ?? undefined,
          body: input.body ? JSON.stringify(input.body) : undefined,
          signal: controller.signal,
        });
        const bodyText = await res.text();
        let parsed: unknown = bodyText;
        try { parsed = JSON.parse(bodyText); } catch { /* keep text */ }
        if (!res.ok) throw new Error(`HTTP ${res.status}: ${bodyText.slice(0, 200)}`);
        return { status: res.status, body: parsed };
      } finally {
        clearTimeout(timeout);
      }
    }

    case "action.webhook.send": {
      // POST a JSON payload, optionally HMAC-signed (sha256 over `${ts}.${body}`).
      if (ctx.dryRun) return { simulated: true, input };
      const url = String(input.url ?? "");
      if (!url) throw new Error("url required");
      assertSafeWebhookUrl(url);

      const body = JSON.stringify(input.payload ?? null);
      const headers: Record<string, string> = {
        "content-type": "application/json",
        "user-agent": "euromiles-crm-workflow-webhook/1",
      };
      const extra = parseJsonObject(input.headers);
      for (const [k, v] of Object.entries(extra)) {
        if (v !== undefined && v !== null) headers[k.toLowerCase()] = String(v);
      }
      const secret = String(input.secret ?? "");
      if (secret) {
        const ts = Math.floor(Date.now() / 1000).toString();
        headers["x-webhook-timestamp"] = ts;
        headers["x-webhook-signature"] = createHmac("sha256", secret).update(`${ts}.${body}`).digest("hex");
      }

      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 15_000);
      try {
        // redirect: "error" so a public URL cannot bounce the request to an internal host.
        const res = await fetch(url, { method: "POST", headers, body, signal: controller.signal, redirect: "error" });
        const text = await res.text();
        if (!res.ok) throw new Error(`Webhook HTTP ${res.status}: ${text.slice(0, 200)}`);
        return { status: res.status, delivered: true };
      } finally {
        clearTimeout(timeout);
      }
    }

    case "action.telegram.send_message": {
      const text = String(input.body ?? "").trim();
      if (!text) throw new Error("Message body is required for this Telegram step.");
      if (ctx.dryRun) return { simulated: true, input };
      // Manual or scheduled runs have no conversation, so fall back to the chosen
      // contact's most recent Telegram conversation.
      const db = sbAny(ctx.supabase);
      let conversationId: string | null = resolveConversationId(input, vars);
      const contactId = String(input.contact_id ?? "").trim();
      if (!conversationId && contactId) {
        const { data: found } = await db
          .from("conversations")
          .select("id")
          .eq("workspace_id", ctx.workspaceId)
          .eq("contact_id", contactId)
          .eq("channel", "telegram")
          .is("deleted_at", null)
          .order("last_message_at", { ascending: false })
          .limit(1)
          .maybeSingle();
        conversationId = (found as { id?: string } | null)?.id ?? null;
        if (!conversationId) throw new Error("This contact has no Telegram conversation yet.");
      }
      if (!conversationId) throw new Error("Choose a contact for this Telegram step.");

      // Scope every lookup by workspace so a foreign conversation id matches nothing.
      const { data: conv, error: convErr } = await db
        .from("conversations")
        .select("id, channel, external_conversation_id, metadata")
        .eq("id", conversationId)
        .eq("workspace_id", ctx.workspaceId)
        .maybeSingle();
      if (convErr) throw new Error(convErr.message);
      if (!conv) throw new Error("Conversation not found in this workspace.");
      const convRow = conv as {
        channel?: string | null;
        external_conversation_id?: string | null;
        metadata?: Record<string, unknown> | null;
      };
      // The account lives in conversation metadata; there is no account_id column.
      const convAccountId = String(convRow.metadata?.account_id ?? "").trim() || null;
      if (convRow.channel && convRow.channel !== "telegram") {
        throw new Error("The conversation for this step is not a Telegram thread.");
      }
      // Chat id: stored in conversation metadata by the inbound webhook, else
      // parsed from external_conversation_id ("tg:<bot_id>:<chat_id>").
      const extChat = String(convRow.external_conversation_id ?? "").split(":").pop() ?? "";
      const chatId = String(convRow.metadata?.chat_id ?? extChat ?? "").trim();
      if (!chatId) throw new Error("Could not determine the Telegram chat for this conversation.");

      // The bot token is encrypted and not readable through the user client, so the
      // account lookup runs on the server admin client. It stays scoped to the workspace.
      const { supabaseAdmin } = await import("@/lib/demo/admin-write-guard.server");
      let accountQuery = sbAny(supabaseAdmin)
        .from("telegram_accounts")
        .select("id, bot_token_ciphertext, status, status_reason")
        .eq("workspace_id", ctx.workspaceId);
      if (convAccountId) accountQuery = accountQuery.eq("id", convAccountId);
      const { data: acc, error: accErr } = await accountQuery
        .order("created_at", { ascending: true })
        .limit(1)
        .maybeSingle();
      if (accErr) throw new Error(accErr.message);
      const account = acc as {
        bot_token_ciphertext?: string | null;
        status?: string | null;
        status_reason?: string | null;
      } | null;
      if (!account) throw new Error("No Telegram bot is connected to this workspace.");
      if (!account.bot_token_ciphertext) throw new Error("Telegram bot token is missing.");
      if (account.status && account.status !== "connected") {
        throw new Error(`Telegram bot is ${account.status}${account.status_reason ? ` — ${account.status_reason}` : ""}.`);
      }

      const { sendTelegramMessage } = await import("@/lib/telegram/send.server");
      const res = await sendTelegramMessage({
        botTokenCipher: account.bot_token_ciphertext,
        chatId,
        text,
      });
      return { message_id: res.messageId, status: "sent", chat_id: res.chatId };
    }

    case "action.whatsapp.send_message":
    case "action.whatsapp.send_template": {
      // Workflows send approved templates only. A template works at any time,
      // while a free-form session message needs an open 24-hour window.
      if (ctx.dryRun) return { simulated: true, input };
      const templateId = String(input.template_id ?? "");
      const contactId = String(input.contact_id ?? "");
      if (!templateId) throw new Error("Choose an approved WhatsApp template for this step.");
      if (!contactId) throw new Error("Choose a contact for this step.");

      const { data: contact, error: contactErr } = await ctx.supabase
        .from("contacts")
        .select("id, phone, whatsapp")
        .eq("id", contactId)
        .eq("workspace_id", ctx.workspaceId)
        .maybeSingle();
      if (contactErr) throw new Error(contactErr.message);
      if (!contact) throw new Error("The contact for this step no longer exists in this workspace.");
      const phone = String((contact as { whatsapp?: string | null }).whatsapp || (contact as { phone?: string | null }).phone || "");

      const { deliverCampaignTemplate } = await import("@/lib/marketing/delivery.server");
      const delivery = await deliverCampaignTemplate(ctx.supabase as never, {
        id: `wf_${node.id}`,
        workspace_id: ctx.workspaceId,
        template_id: templateId,
        phone_number: phone,
        media_url: null,
        template_variables: (input.variables as Record<string, unknown>) ?? {},
      });
      return { template_id: templateId, delivered: true, result: delivery };
    }

    case "action.contact.create": {
      if (ctx.dryRun) return { skipped: true, node: node.type };
      const name = String(input.name ?? "").trim();
      if (!name) throw new Error("Name is required to create a contact.");
      const phone = String(input.phone ?? "").trim() || null;
      const extra = (input.fields && typeof input.fields === "object" ? input.fields : {}) as Record<string, unknown>;
      const { data, error } = await sbAny(ctx.supabase)
        .from("contacts")
        .insert({
          workspace_id: ctx.workspaceId,
          name,
          phone,
          email: String(input.email ?? "").trim() || null,
          custom_fields: { ...(input.company ? { company: String(input.company) } : {}), ...extra },
          ...stamp(ctx),
        })
        .select("id")
        .single();
      if (error) throw new Error(error.message);
      return { contact_id: (data as { id: string }).id };
    }

    case "action.contact.update": {
      if (ctx.dryRun) return { skipped: true, node: node.type };
      const contactId = String(input.contact_id ?? "");
      if (!contactId) throw new Error("Choose a contact to update.");
      const changes = (input.fields && typeof input.fields === "object" ? input.fields : {}) as Record<string, unknown>;
      if (Object.keys(changes).length === 0) throw new Error("No fields to update.");
      // Known columns are written directly; anything else is merged into custom_fields.
      const COLUMNS = new Set(["name", "first_name", "last_name", "phone", "whatsapp", "email", "lifecycle_stage", "status"]);
      const direct: Record<string, unknown> = {};
      const extra: Record<string, unknown> = {};
      for (const [k, v] of Object.entries(changes)) (COLUMNS.has(k) ? direct : extra)[k] = v;
      const { data: current, error: readErr } = await ctx.supabase
        .from("contacts")
        .select("custom_fields")
        .eq("id", contactId)
        .eq("workspace_id", ctx.workspaceId)
        .maybeSingle();
      if (readErr) throw new Error(readErr.message);
      if (!current) throw new Error("The contact to update no longer exists in this workspace.");
      const merged = { ...((current as { custom_fields?: Record<string, unknown> }).custom_fields ?? {}), ...extra };
      const { error } = await sbAny(ctx.supabase)
        .from("contacts")
        .update({ ...direct, custom_fields: merged, updated_at: new Date().toISOString(), ...stamp(ctx) })
        .eq("id", contactId)
        .eq("workspace_id", ctx.workspaceId);
      if (error) throw new Error(error.message);
      return { contact_id: contactId, updated: Object.keys(changes) };
    }

    case "action.task.create": {
      if (ctx.dryRun) return { skipped: true, node: node.type };
      const title = String(input.title ?? "").trim();
      if (!title) throw new Error("Title is required to create a task.");
      const PRIORITIES = ["low", "normal", "high", "urgent"];
      const priority = PRIORITIES.includes(String(input.priority)) ? String(input.priority) : "normal";
      const dueRaw = String(input.due_at ?? "").trim();
      const due = dueRaw ? new Date(dueRaw) : null;
      if (due && Number.isNaN(due.getTime())) throw new Error(`"${dueRaw}" is not a valid date. Use an ISO datetime.`);
      const relatedTo = input.related_to && typeof input.related_to === "object" ? input.related_to : {};
      const { data, error } = await sbAny(ctx.supabase)
        .from("tasks")
        .insert({
          workspace_id: ctx.workspaceId,
          title,
          priority,
          due_at: due ? due.toISOString() : null,
          custom_fields: { ...(input.assignee_id ? { assignee_id: String(input.assignee_id) } : {}), related_to: relatedTo },
          ...stamp(ctx),
        })
        .select("id")
        .single();
      if (error) throw new Error(error.message);
      return { task_id: (data as { id: string }).id };
    }

    case "action.note.create": {
      // The notes table is polymorphic: one row points at a single entity via
      // entity_type + entity_id. Priority: deal, then contact (configured or
      // the workflow's trigger contact). Conversations are not a note entity yet.
      const body = String(input.body ?? "").trim();
      if (!body) throw new Error("Note body is required to create a note.");
      const dealId = String(input.deal_id ?? "").trim();
      const contactId = String(input.contact_id ?? "").trim()
        || String((vars.trigger as { contact_id?: unknown } | undefined)?.contact_id ?? "").trim();
      const conversationId = String(input.conversation_id ?? "").trim();
      let entityType: "deal" | "contact";
      let entityId: string;
      if (dealId) { entityType = "deal"; entityId = dealId; }
      else if (contactId) { entityType = "contact"; entityId = contactId; }
      else if (conversationId) throw new Error("Notes can be attached to a contact or deal. Choose a contact or deal for this step.");
      else throw new Error("Choose a contact or deal for this note, or run the workflow from a contact.");
      if (ctx.dryRun) return { simulated: true, input };
      const pinned = input.pinned === true || input.pinned === "true";
      const { data, error } = await sbAny(ctx.supabase)
        .from("notes")
        .insert({
          workspace_id: ctx.workspaceId,
          entity_type: entityType,
          entity_id: entityId,
          body,
          is_pinned: pinned,
          pinned_at: pinned ? new Date().toISOString() : null,
        })
        .select("id")
        .single();
      if (error) throw new Error(error.message);
      return { note_id: (data as { id: string }).id, entity_type: entityType, entity_id: entityId };
    }

    case "action.deal.create": {
      if (ctx.dryRun) return { skipped: true, node: node.type };
      const title = String(input.name ?? input.title ?? "").trim();
      if (!title) throw new Error("Name is required to create a deal.");
      const pipelineId = String(input.pipeline_id ?? "").trim();
      if (!pipelineId) throw new Error("Choose a pipeline to create a deal.");
      const stageId = String(input.stage_id ?? "").trim();
      if (!stageId) throw new Error("Choose a stage to create a deal.");
      const amount = input.value === undefined || input.value === null || input.value === "" ? 0 : Number(input.value);
      if (!Number.isFinite(amount)) throw new Error("Deal value must be a number.");
      const { data, error } = await sbAny(ctx.supabase)
        .from("deals")
        .insert({
          workspace_id: ctx.workspaceId,
          title,
          pipeline_id: pipelineId,
          stage_id: stageId,
          amount,
          contact_id: String(input.contact_id ?? "").trim() || null,
          ...stamp(ctx),
        })
        .select("id")
        .single();
      if (error) throw new Error(error.message);
      return { deal_id: (data as { id: string }).id };
    }

    case "action.deal.update": {
      if (ctx.dryRun) return { skipped: true, node: node.type };
      const dealId = String(input.deal_id ?? "");
      if (!dealId) throw new Error("Choose a deal to update.");
      const changes: Record<string, unknown> = {};
      if (input.stage_id !== undefined && input.stage_id !== null && String(input.stage_id).trim() !== "") {
        changes.stage_id = String(input.stage_id).trim();
      }
      if (input.value !== undefined && input.value !== null && input.value !== "") {
        const amount = Number(input.value);
        if (!Number.isFinite(amount)) throw new Error("Deal value must be a number.");
        changes.amount = amount;
      }
      const extraFields = (input.fields && typeof input.fields === "object" ? input.fields : {}) as Record<string, unknown>;
      // Known deal columns are written directly; anything else is merged into custom_fields.
      const DEAL_COLUMNS = new Set([
        "title", "description", "amount", "currency", "pipeline_id", "stage_id", "contact_id", "company_id",
        "owner_id", "status", "priority", "probability", "source", "tags", "loss_reason",
        "expected_close_date", "actual_close_date",
      ]);
      const extra: Record<string, unknown> = {};
      for (const [k, v] of Object.entries(extraFields)) {
        if (DEAL_COLUMNS.has(k)) changes[k] = v;
        else extra[k] = v;
      }
      if (Object.keys(changes).length === 0 && Object.keys(extra).length === 0) throw new Error("No fields to update.");
      const { data: current, error: readErr } = await ctx.supabase
        .from("deals")
        .select("custom_fields")
        .eq("id", dealId)
        .eq("workspace_id", ctx.workspaceId)
        .maybeSingle();
      if (readErr) throw new Error(readErr.message);
      if (!current) throw new Error("The deal to update no longer exists in this workspace.");
      const merged = { ...((current as { custom_fields?: Record<string, unknown> }).custom_fields ?? {}), ...extra };
      const { error } = await sbAny(ctx.supabase)
        .from("deals")
        .update({ ...changes, custom_fields: merged, updated_at: new Date().toISOString(), ...stamp(ctx) })
        .eq("id", dealId)
        .eq("workspace_id", ctx.workspaceId);
      if (error) throw new Error(error.message);
      return { deal_id: dealId, updated: [...Object.keys(changes), ...Object.keys(extra)] };
    }

    case "action.messenger.send_message": {
      // Validate locally first so both dry runs and real runs reject bad config.
      const body = String(input.body ?? "").trim();
      if (!body) throw new Error("Message body is required for this Messenger step.");
      const conversationId = resolveConversationId(input, vars);
      const contactId = String(input.contact_id ?? "").trim();
      if (!conversationId && !contactId) throw new Error("Choose a contact for this Messenger step.");
      if (ctx.dryRun) return { simulated: true, input };

      const db = sbAny(ctx.supabase);
      const convSelect = "id, contact_id, workspace_id, channel, external_conversation_id, metadata, channel_account_id";
      let convQuery = db.from("conversations").select(convSelect).eq("workspace_id", ctx.workspaceId);
      convQuery = conversationId
        ? convQuery.eq("id", conversationId)
        : convQuery.eq("contact_id", contactId).eq("channel", "messenger").order("last_message_at", { ascending: false }).limit(1);
      const { data: conv, error: convErr } = await convQuery.maybeSingle();
      if (convErr) throw new Error(convErr.message);
      if (!conv) throw new Error("No Messenger conversation was found for this step.");
      const convRow = conv as {
        id: string; contact_id: string | null; channel: string; external_conversation_id: string | null;
        metadata: Record<string, unknown> | null; channel_account_id: string | null;
      };
      if (convRow.channel !== "messenger") throw new Error("Conversation is not a Messenger thread.");

      const meta = (convRow.metadata ?? {}) as Record<string, unknown>;
      const accountId = String(meta.account_id ?? convRow.channel_account_id ?? "");
      if (!accountId) throw new Error("This Messenger conversation has no connected Facebook Page.");
      // The page token is encrypted and not readable through the user client, so the
      // lookup runs on the admin client, still scoped to this workspace and account.
      const { supabaseAdmin: adminDb } = await import("@/lib/demo/admin-write-guard.server");
      const { data: acc, error: accErr } = await sbAny(adminDb)
        .from("messenger_accounts")
        .select("id, page_id, access_token_ciphertext, status, status_reason")
        .eq("id", accountId)
        .eq("workspace_id", ctx.workspaceId)
        .maybeSingle();
      if (accErr) throw new Error(accErr.message);
      const account = acc as {
        id: string; page_id: string | null; access_token_ciphertext: string | null;
        status: string | null; status_reason: string | null;
      } | null;
      if (!account) throw new Error("Facebook Page for this conversation was not found in this workspace.");
      if (!account.page_id || !account.access_token_ciphertext) throw new Error("Facebook Page access token is missing.");
      if (account.status && account.status !== "connected") {
        throw new Error(`Facebook Page is ${account.status}${account.status_reason ? ` — ${account.status_reason}` : ""}.`);
      }

      const { data: lastIn } = await db
        .from("messages")
        .select("from_address")
        .eq("conversation_id", convRow.id)
        .eq("direction", "inbound")
        .order("created_at", { ascending: false })
        .limit(1)
        .maybeSingle();
      const { resolveMessengerRecipient } = await import("@/lib/messenger/psid");
      const target = resolveMessengerRecipient(
        { id: convRow.id, channel: convRow.channel, contact_id: convRow.contact_id,
          external_conversation_id: convRow.external_conversation_id, metadata: convRow.metadata },
        account.page_id,
        (lastIn as { from_address?: string | null } | null)?.from_address ?? null,
      );
      if (!target.ok) throw new Error(target.reason);

      const { sendMessengerMessage } = await import("@/lib/messenger/send.server");
      const sent = await sendMessengerMessage({
        pageId: account.page_id,
        accessTokenCipher: account.access_token_ciphertext,
        recipientPsid: target.psid,
        text: body,
      });
      return { message_id: sent.messageId, status: "sent", recipient_id: sent.recipientId, conversation_id: convRow.id };
    }

    case "action.livechat.open_widget":
    case "action.livechat.send_message":
    case "action.livechat.start_ai_chat":
    case "action.livechat.assign_agent":
    case "action.livechat.create_lead":
    case "action.livechat.create_task":
    case "action.livechat.trigger_workflow": {
      if (ctx.dryRun) return { skipped: true, node: node.type };
      const { runLivechatAction } = await import("@/lib/livechat/automation-actions.server");
      return runLivechatAction(node.type, input, {
        supabase: ctx.supabase,
        workspaceId: ctx.workspaceId,
        trigger: (vars.trigger ?? {}) as Record<string, unknown>,
      });
    }

    case "action.booking.notify": {
      if (ctx.dryRun) return { skipped: true, node: node.type };
      const apptId = String((input as { appointment_id?: string }).appointment_id ?? "");
      const kind = String((input as { kind?: string }).kind ?? "reminder") as
        | "confirmation" | "reschedule" | "cancellation" | "reminder" | "follow_up" | "review_request";
      if (!apptId) throw new Error("appointment_id required");
      const { supabaseAdmin } = await import("@/lib/demo/admin-write-guard.server");
      const { sendAppointmentNotification } = await import("@/lib/booking/notifications-engine.server");
      return sendAppointmentNotification(supabaseAdmin, apptId, kind);
    }
    case "action.booking.schedule_reminders": {
      if (ctx.dryRun) return { skipped: true, node: node.type };
      const apptId = String((input as { appointment_id?: string }).appointment_id ?? "");
      if (!apptId) throw new Error("appointment_id required");
      const { supabaseAdmin } = await import("@/lib/demo/admin-write-guard.server");
      const { scheduleAppointmentReminders } = await import("@/lib/booking/notifications-engine.server");
      return scheduleAppointmentReminders(supabaseAdmin, apptId);
    }

    case "action.email.send": {
      // Sends through the workspace's connected Resend account. The helper writes no
      // DB rows, so this step does not either. Recipient: configured `to`, else the
      // run's contact email. The registry's "HTML body" field is sent as plain text
      // (tags stripped), because the helper only supports text bodies.
      const trigger = (vars.trigger ?? {}) as { contact?: { email?: unknown } | null; contact_email?: unknown };
      const to = String(input.to ?? "").trim() || String(trigger.contact?.email ?? trigger.contact_email ?? "").trim();
      const subject = String(input.subject ?? "").trim();
      const text = String(input.html ?? "")
        .replace(/<[^>]*>/g, " ")
        .replace(/\s+/g, " ")
        .trim();
      if (!to) throw new Error("Choose a recipient for this email, or run the workflow from a contact with an email address.");
      if (!isValidEmailAddress(to)) throw new Error(`"${to}" is not a valid email address.`);
      if (!subject) throw new Error("Subject is required to send an email.");
      if (!text) throw new Error("The email body is empty.");
      if (ctx.dryRun) return { simulated: true, input: { ...input, to, subject, html: input.html } };

      const { data: accRaw, error: accErr } = await sbAny(ctx.supabase)
        .from("email_accounts")
        .select("from_email, from_name, reply_to, api_key_ciphertext")
        .eq("workspace_id", ctx.workspaceId)
        .eq("provider", "resend")
        .eq("status", "connected")
        .maybeSingle();
      if (accErr) throw new Error(accErr.message);
      const acc = accRaw as {
        from_email?: string | null;
        from_name?: string | null;
        reply_to?: string | null;
        api_key_ciphertext?: string | null;
      } | null;
      if (!acc || !acc.api_key_ciphertext || !acc.from_email) {
        throw new Error("No connected Resend email account in this workspace. Connect one before sending email.");
      }
      const { sendResendEmail } = await import("@/lib/email/send.server");
      const sent = await sendResendEmail({
        apiKeyCipher: acc.api_key_ciphertext,
        fromEmail: acc.from_email,
        fromName: acc.from_name ?? null,
        to,
        subject,
        text,
        replyTo: acc.reply_to ?? null,
      });
      return { sent: true, to, message_id: sent.messageId };
    }

    case "action.sms.send": {
      const body = String(input.body ?? "").trim();
      if (!body) throw new Error("Write a message body for this SMS step.");
      if (body.length > 1600) throw new Error("SMS body is longer than 1600 characters.");

      // Recipient: an explicit `to` number wins; otherwise the contact's phone.
      let rawTo = String(input.to ?? "").trim();
      if (!rawTo) {
        const contactId = String(input.contact_id ?? "").trim();
        if (!contactId) throw new Error("Choose a contact or enter a phone number for this SMS step.");
        const { data: contact, error: contactErr } = await ctx.supabase
          .from("contacts")
          .select("id, phone")
          .eq("id", contactId)
          .eq("workspace_id", ctx.workspaceId)
          .maybeSingle();
        if (contactErr) throw new Error(contactErr.message);
        if (!contact) throw new Error("The contact for this step no longer exists in this workspace.");
        rawTo = String((contact as { phone?: string | null }).phone ?? "").trim();
        if (!rawTo) throw new Error("This contact has no phone number, so the SMS cannot be sent.");
      }
      const to = toE164(rawTo);
      if (!to) {
        throw new Error(`"${rawTo}" is not a valid phone number. Use international format, for example +15551234567.`);
      }

      if (ctx.dryRun) return { simulated: true, input: { to, body } };

      // Sender: the workspace's connected Twilio line. Read with the admin client
      // because the auth token ciphertext is not readable by signed-in users.
      const { supabaseAdmin } = await import("@/lib/demo/admin-write-guard.server");
      const { data: accounts, error: accErr } = await sbAny(supabaseAdmin)
        .from("sms_accounts")
        .select("id, phone_number, account_sid, auth_token_ciphertext")
        .eq("workspace_id", ctx.workspaceId)
        .eq("provider", "twilio")
        .not("status", "in", "(disconnected,suspended)")
        .order("connected_at", { ascending: true })
        .limit(1);
      if (accErr) throw new Error(accErr.message);
      const account = ((accounts ?? []) as Array<{
        phone_number: string;
        account_sid: string | null;
        auth_token_ciphertext: string | null;
      }>)[0];
      if (!account || !account.account_sid || !account.auth_token_ciphertext) {
        throw new Error("No connected Twilio SMS account with credentials is set up for this workspace.");
      }

      const { sendTwilioSms } = await import("@/lib/sms/send.server");
      const { messageId } = await sendTwilioSms({
        accountSid: account.account_sid,
        authTokenCipher: account.auth_token_ciphertext,
        from: account.phone_number,
        to,
        body,
      });
      return { message_id: messageId, status: "sent" };
    }

    case "action.booking.create": {
      const eventTypeId = String(input.event_type_id ?? "").trim();
      const customerName = String(input.customer_name ?? "").trim();
      const customerEmail = String(input.customer_email ?? "").trim();
      const customerPhone = String(input.customer_phone ?? "").trim();
      const startAt = String(input.start_at ?? "").trim();
      if (!eventTypeId) throw new Error("Choose a meeting type for this step.");
      if (!customerName) throw new Error("Customer name is required to book an appointment.");
      if (!startAt) throw new Error("Choose a start time for this appointment.");
      if (Number.isNaN(new Date(startAt).getTime())) {
        throw new Error(`"${startAt}" is not a valid start time. Use ISO format, for example 2026-10-12T15:00:00Z.`);
      }
      if (customerEmail && !isValidEmailAddress(customerEmail)) {
        throw new Error(`"${customerEmail}" is not a valid email address.`);
      }
      if (ctx.dryRun) return { simulated: true, input };
      const { createWorkflowAppointment } = await import("@/lib/booking/workflow-actions.server");
      const appointment = await createWorkflowAppointment(ctx.supabase as never, ctx.workspaceId, {
        eventTypeId,
        customerName,
        customerEmail,
        customerPhone,
        startAt: new Date(startAt).toISOString(),
      });
      return { appointment };
    }
    case "action.booking.cancel": {
      const appointmentId = String(input.appointment_id ?? "").trim();
      const reason = String(input.reason ?? "").trim();
      if (!appointmentId) throw new Error("Choose an appointment to cancel.");
      if (ctx.dryRun) return { simulated: true, input };
      const { cancelWorkflowAppointment } = await import("@/lib/booking/workflow-actions.server");
      return cancelWorkflowAppointment(ctx.supabase as never, ctx.workspaceId, appointmentId, reason);
    }
    case "action.booking.send_link": {
      const eventTypeId = String(input.event_type_id ?? "").trim();
      const channel = String(input.channel ?? "").trim();
      const to = String(input.to ?? "").trim();
      if (!eventTypeId) throw new Error("Choose a meeting type for this step.");
      if (!["whatsapp", "email", "sms"].includes(channel)) {
        throw new Error("Choose a channel for this step: WhatsApp, email or SMS.");
      }
      if (!to) throw new Error("Enter a recipient for the booking link.");
      if (channel === "email") {
        if (!isValidEmailAddress(to)) throw new Error(`"${to}" is not a valid email address.`);
      } else {
        const e164 = toE164(to);
        if (!e164) throw new Error(`"${to}" is not a valid phone number. Use international format, for example +15551234567.`);
      }
      if (ctx.dryRun) return { simulated: true, input };
      const { queueWorkflowBookingLink } = await import("@/lib/booking/workflow-actions.server");
      return queueWorkflowBookingLink(ctx.supabase as never, ctx.workspaceId, {
        eventTypeId,
        channel: channel as "whatsapp" | "email" | "sms",
        to: channel === "email" ? to : (toE164(to) as string),
      });
    }

    case "action.crm.handoff": {
      if (ctx.dryRun) return { skipped: true, node: node.type };
      const conversationId = resolveConversationId(input, vars);
      if (!conversationId) throw new Error("Choose a conversation for this handoff.");

      const mode = String(input.mode ?? "auto").trim() || "auto";
      const assigneeId = String(input.assignee_id ?? "").trim();
      if (mode === "agent" && !assigneeId) {
        throw new Error("Choose the agent to hand this conversation to.");
      }
      if (!["auto", "agent", "queue"].includes(mode)) {
        throw new Error(`Unknown handoff mode "${mode}".`);
      }

      // Scope check first: the routing helpers look the conversation up by id
      // alone, so a workflow must not be able to hand off another tenant's
      // thread. Same pattern as `action.whatsapp.assign_conversation`.
      const { data: convo, error: convoErr } = await sbAny(ctx.supabase)
        .from("conversations")
        .select("id, assigned_to, metadata")
        .eq("id", conversationId)
        .eq("workspace_id", ctx.workspaceId)
        .maybeSingle();
      if (convoErr) throw new Error(convoErr.message);
      if (!convo) throw new Error("That conversation does not exist in this workspace.");

      const requiredSkills = String(input.required_skills ?? "")
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean);
      const reason = String(input.reason ?? "").trim() || "Workflow handoff";
      const actorUserId =
        String(((vars.actor ?? {}) as { userId?: unknown }).userId ?? "").trim() || null;

      const { routeWaHandoff, assignWaHandoffToTarget } = await import(
        "@/lib/messaging/wa-handoff-routing.server"
      );
      const outcome =
        mode === "agent"
          ? await assignWaHandoffToTarget(ctx.supabase as never, {
              workspaceId: ctx.workspaceId,
              conversationId,
              target: { type: "agent", agentId: assigneeId },
              reason,
              requiredSkills,
              actorId: actorUserId,
            })
          : mode === "queue"
            ? await assignWaHandoffToTarget(ctx.supabase as never, {
                workspaceId: ctx.workspaceId,
                conversationId,
                target: { type: "queue" },
                reason,
                requiredSkills,
                actorId: actorUserId,
              })
            : await routeWaHandoff(ctx.supabase as never, {
                workspaceId: ctx.workspaceId,
                conversationId,
                reason,
                requiredSkills,
                actorId: actorUserId,
              });

      // Node-level extras the router does not own. Best-effort and merged, so a
      // concurrent writer's keys are not dropped.
      const priority = String(input.priority ?? "").trim();
      const pauseBot = input.pause_bot !== false;
      const note = String(input.note ?? "").trim();
      const patch: Record<string, unknown> = {};
      if (priority) patch.priority = priority;
      if (pauseBot || note) {
        const meta = { ...((convo.metadata ?? {}) as Record<string, unknown>) };
        if (pauseBot) meta.wa_bot_paused = true;
        if (note) meta.wa_handoff_note = note;
        patch.metadata = meta;
      }
      if (Object.keys(patch).length > 0) {
        const { error } = await sbAny(ctx.supabase)
          .from("conversations")
          .update(patch)
          .eq("id", conversationId)
          .eq("workspace_id", ctx.workspaceId);
        if (error) throw new Error(`Handoff saved, but updating the conversation failed: ${error.message}`);
      }

      return {
        // `branch` is what the engine routes on (see branches.ts).
        branch: outcome.status === "assigned" ? "assigned" : outcome.status === "queued" ? "queued" : "unassigned",
        handoff_state: outcome.status,
        assignee_id: outcome.agentId,
        queue_position: outcome.queuePosition,
        reason: outcome.reason,
        strategy: outcome.strategy,
        eligible_agents: outcome.eligibleAgents,
      };
    }

    case "action.database.update": {
      if (ctx.dryRun) return { skipped: true, node: node.type };
      const plan = planDatabaseUpdate({ table: input.table, match: input.match, values: input.values });
      if (!plan.ok) throw new Error(plan.error);

      const changes: Record<string, unknown> = { ...plan.values };
      if (plan.table.hasUpdatedAt) changes.updated_at = new Date().toISOString();

      // `workspace_id` is always injected here, never read from the config: the
      // allow-listed tables are workspace-scoped, and this is what keeps a graph
      // from reaching another tenant's rows.
      let updateQuery = sbAny(ctx.supabase)
        .from(plan.table.name)
        .update(changes)
        .eq("workspace_id", ctx.workspaceId);
      for (const [column, value] of Object.entries(plan.match)) {
        updateQuery = updateQuery.eq(column, value);
      }
      const { data, error } = await updateQuery.select("id");
      if (error) throw new Error(`Updating ${plan.table.name} failed: ${error.message}`);

      const updated = (data ?? []) as Array<{ id?: string }>;
      if (updated.length > 0) {
        return { rows_affected: updated.length, table: plan.table.name, created: false };
      }

      if (input.upsert !== true) {
        const condition = Object.entries(plan.match)
          .map(([column, value]) => `${column} = ${JSON.stringify(value)}`)
          .join(", ");
        throw new Error(
          `No ${plan.table.label.toLowerCase()} row matched ${condition}. Turn on "Create the row if nothing matches" if this step is meant to create one.`,
        );
      }

      const insertRow = { workspace_id: ctx.workspaceId, ...plan.match, ...plan.values };
      const insert = await sbAny(ctx.supabase).from(plan.table.name).insert(insertRow).select("id");
      if (insert.error) throw new Error(`Creating a ${plan.table.label.toLowerCase()} row failed: ${insert.error.message}`);
      return { rows_affected: 1, table: plan.table.name, created: true };
    }

    /* ── Multi-park: a cascade waits once per step ────────────────────────
     * Unlike every other node, this one parks more than once. The step it is
     * waiting after travels in the wait metadata (`meta.step`), which the
     * engine persists in `workflow_runs.wait_meta` and restores into
     * `vars.__wait` on resume — so the run state IS the park metadata, and no
     * new table or column is needed. `control.ask_question` already carries
     * `attempts` the same way.
     */
    case "action.omnichannel.cascade": {
      const plan = planCascade(input.steps);
      if (!plan.ok) throw new Error(plan.error);

      const contactId = String(input.contact_id ?? "").trim();
      if (!contactId) throw new Error("Choose the contact this cascade should reach.");

      const { data: contactRow, error: contactErr } = await sbAny(ctx.supabase)
        .from("contacts")
        .select("id, name, phone, whatsapp, email")
        .eq("id", contactId)
        .eq("workspace_id", ctx.workspaceId)
        .maybeSingle();
      if (contactErr) throw new Error(contactErr.message);
      if (!contactRow) throw new Error("That contact does not exist in this workspace.");
      const contact = contactRow as { name?: string | null; phone?: string | null; whatsapp?: string | null; email?: string | null };

      if (ctx.dryRun) {
        return {
          simulated: true,
          branch: "replied",
          replied: false,
          channel_used: plan.steps[0]?.channel ?? null,
          steps_completed: 0,
          planned: plan.steps.map((s) => ({ channel: s.channel, wait_hours: s.waitHours })),
          task_id: null,
        };
      }

      const wait = (vars.__wait ?? {}) as { nodeId?: string; step?: number };
      const resumedHere = wait.nodeId === node.id && !!vars.resume;

      let index = resumedHere ? cascadeResumeIndex(wait as Record<string, unknown>, plan.steps.length) : 0;
      const sent: Array<{ step: number; channel: string; message_id: string | null }> = [];
      const failed: Array<{ step: number; channel: string; reason: string }> = [];

      if (resumedHere) {
        const reply = cascadeReplied(vars.resume);
        if (reply.replied) {
          // Someone answered: stop the chain where it is. Nothing else is sent.
          return {
            branch: "replied",
            replied: true,
            reply_text: reply.text,
            channel_used: plan.steps[index]?.channel ?? null,
            steps_completed: index + 1,
            task_id: null,
            // The earlier steps' sends belong in this run's log too — a cascade
            // whose first channel refused is worth seeing even when it worked.
            sent,
            failed,
          };
        }
        // Timed out: the next step is the one after the one we were waiting on.
        index += 1;
      }

      const sendStep = async (step: (typeof plan.steps)[number], at: number) => {
        const type =
          step.channel === "whatsapp"
            ? "action.whatsapp.send_template"
            : step.channel === "email"
              ? "action.email.send"
              : "action.sms.send";
        const config =
          step.channel === "whatsapp"
            ? { contact_id: contactId, template_id: step.templateId, body: step.body }
            : step.channel === "email"
              ? { to: contact.email, subject: step.subject, html: step.body }
              : { contact_id: contactId, body: step.body };
        try {
          const result = (await executeNode({ id: `${node.id}:step${at + 1}`, type, config }, {}, ctx)) as Record<
            string,
            unknown
          >;
          const messageId =
            String(result.message_id ?? "") ||
            String((result.result as { messageId?: string } | undefined)?.messageId ?? "");
          sent.push({ step: at + 1, channel: step.channel, message_id: messageId || null });
        } catch (err) {
          // A channel that refuses is not the end of the cascade — that is the
          // point of having the next one. Record it and move on.
          failed.push({
            step: at + 1,
            channel: step.channel,
            reason: err instanceof Error ? err.message : String(err),
          });
        }
      };

      while (index < plan.steps.length) {
        const step = plan.steps[index];
        await sendStep(step, index);

        if (step.waitHours > 0) {
          // Park. `step` records which step we are waiting after, so the resume
          // pass knows to move on to the next one.
          throw new WorkflowSuspendSignal({
            nodeId: node.id,
            kind: "reply",
            timeoutMs: Math.max(1, Math.round(step.waitHours * 60 * 60 * 1000)),
            meta: { nodeId: node.id, step: index, cascade: true },
          });
        }
        index += 1;
      }

      // Every step is used up, and nobody answered.
      let taskId: string | null = null;
      const onNoReply = String(input.on_no_reply ?? "create_task");
      if (onNoReply === "create_task" || onNoReply === "notify_only") {
        const title =
          onNoReply === "create_task"
            ? `Follow up with ${contact.name || "contact"} — cascade got no reply`
            : "Cascade finished with no reply";
        const body = `No reply after ${plan.steps.length} step(s) (${plan.steps.map((s) => s.channel).join(" → ")}).`;
        if (onNoReply === "create_task") {
          const task = (await executeNode(
            {
              id: `${node.id}:task`,
              type: "action.task.create",
              config: {
                title,
                priority: "normal",
                ...(String(input.assignee_id ?? "").trim() ? { assignee_id: String(input.assignee_id).trim() } : {}),
              },
            },
            {},
            ctx,
          )) as Record<string, unknown>;
          taskId = String(task.task_id ?? task.id ?? "") || null;
        } else {
          await executeNode(
            { id: `${node.id}:notify`, type: "action.notify.internal", config: { title, body } },
            {},
            ctx,
          );
        }
      }

      return {
        branch: "exhausted",
        replied: false,
        channel_used: sent.length ? sent[sent.length - 1].channel : null,
        steps_completed: plan.steps.length,
        task_id: taskId,
        sent,
        failed,
      };
    }

    case "action.omnichannel.send": {
      const contactId = String(input.contact_id ?? "").trim();
      const body = String(input.body ?? "").trim();
      if (!contactId) throw new Error("Choose the contact this message should reach.");
      if (!body) throw new Error("Write the message to send.");

      const { data: contact, error: contactErr } = await sbAny(ctx.supabase)
        .from("contacts")
        .select("id, phone, whatsapp, email")
        .eq("id", contactId)
        .eq("workspace_id", ctx.workspaceId)
        .maybeSingle();
      if (contactErr) throw new Error(contactErr.message);
      if (!contact) throw new Error("That contact does not exist in this workspace.");
      const row = contact as { phone?: string | null; whatsapp?: string | null; email?: string | null };

      const templateId = String(input.template_id ?? "").trim();
      const subject = String(input.subject ?? "").trim();
      const plan = planChannelAttempts({
        preferredChannel: input.preferred_channel as string | undefined,
        fallbackChannels: input.fallback_channels as string | undefined,
        hasWhatsappTemplate: Boolean(templateId),
        hasEmailSubject: Boolean(subject),
        contactPhone: row.whatsapp ?? row.phone ?? null,
        contactEmail: row.email ?? null,
      });

      const skipped: Array<{ channel: string; reason: string }> = [];
      const failed: Array<{ channel: string; reason: string }> = [];

      for (const attempt of plan) {
        if (!attempt.feasible) {
          skipped.push({ channel: attempt.channel, reason: attempt.reason });
          continue;
        }

        // Test mode: stop at the first channel that would have been tried, and
        // say which one, instead of reporting a send that did not happen.
        if (ctx.dryRun) {
          return {
            channel_used: attempt.channel,
            message_id: null,
            status: "simulated",
            fallback_used: skipped.length > 0,
            attempts: { skipped, failed },
          };
        }

        // Each channel is the existing, separately-written node for that channel.
        // Reusing them means "smart channel" cannot drift from "send email".
        const delegate = (type: string, config: Record<string, unknown>) =>
          executeNode({ id: `${node.id}:${attempt.channel}`, type, config }, {}, ctx);

        try {
          const result = (await delegate(
            attempt.channel === "whatsapp"
              ? "action.whatsapp.send_template"
              : attempt.channel === "email"
                ? "action.email.send"
                : "action.sms.send",
            attempt.channel === "whatsapp"
              ? { contact_id: contactId, template_id: templateId, body }
              : attempt.channel === "email"
                ? { to: row.email, subject, html: body }
                : { contact_id: contactId, body },
          )) as Record<string, unknown>;

          const messageId =
            String(result.message_id ?? "") ||
            String((result.result as { messageId?: string } | undefined)?.messageId ?? "");
          return {
            channel_used: attempt.channel,
            message_id: messageId || null,
            status: "sent",
            fallback_used: skipped.length > 0,
            attempts: { skipped, failed },
          };
        } catch (err) {
          failed.push({
            channel: attempt.channel,
            reason: err instanceof Error ? err.message : String(err),
          });
        }
      }

      // Every channel was unusable or refused. Report all of it at once: a run
      // log that mentions only the last channel hides why the first one failed.
      const detail = [
        ...skipped.map((s) => `${s.channel}: ${s.reason}`),
        ...failed.map((f) => `${f.channel}: ${f.reason}`),
      ].join("; ");
      throw new Error(`Could not send on any channel. ${detail || "No channels were configured."}`);
    }

    case "action.whatsapp.archive_conversation": {
      if (ctx.dryRun) return { skipped: true, node: node.type };
      const conversationId = resolveConversationId(input, vars);
      if (!conversationId) throw new Error("Choose a conversation to archive.");

      const alsoResolve = input.also_resolve === true;
      const reason = String(input.reason ?? "").trim();
      const { data: convo, error: convoErr } = await sbAny(ctx.supabase)
        .from("conversations")
        .select("id, metadata")
        .eq("id", conversationId)
        .eq("workspace_id", ctx.workspaceId)
        .maybeSingle();
      if (convoErr) throw new Error(convoErr.message);
      if (!convo) throw new Error("That conversation does not exist in this workspace.");

      const patch: Record<string, unknown> = { is_archived: true, ...stamp(ctx) };
      if (alsoResolve) {
        patch.status = "resolved";
        patch.resolved_at = new Date().toISOString();
      }
      if (reason) {
        patch.metadata = {
          ...((convo.metadata ?? {}) as Record<string, unknown>),
          wa_archive_reason: reason,
        };
      }

      const { error } = await sbAny(ctx.supabase)
        .from("conversations")
        .update(patch)
        .eq("id", conversationId)
        .eq("workspace_id", ctx.workspaceId);
      if (error) throw new Error(error.message);
      return { conversation_id: conversationId, archived: true, resolved: alsoResolve };
    }

    case "action.lead.create": {
      if (ctx.dryRun) return { skipped: true, node: node.type };

      const contactId = String(input.contact_id ?? "").trim();
      const clean = (v: unknown) => String(v ?? "").trim();

      // Anything left blank can come from the contact — that is the common case
      // ("this conversation is a lead"), and it saves the author from repeating
      // variables they already have.
      let contact: Record<string, unknown> | null = null;
      if (contactId) {
        const { data, error } = await sbAny(ctx.supabase)
          .from("contacts")
          .select("id, name, email, phone")
          .eq("id", contactId)
          .eq("workspace_id", ctx.workspaceId)
          .maybeSingle();
        if (error) throw new Error(error.message);
        if (!data) throw new Error("That contact does not exist in this workspace.");
        contact = data as Record<string, unknown>;
      }

      const fullName = clean(input.name) || clean(contact?.name);
      const email = (clean(input.email) || clean(contact?.email)).toLowerCase();
      const phone = clean(input.phone) || clean(contact?.phone);
      const company = clean(input.company);
      if (!fullName && !email && !phone) {
        throw new Error("A lead needs a name, an email or a phone number.");
      }

      // Reuse instead of duplicating: an email is the natural key here, and a
      // workflow firing twice (a retry, a re-run) must not create twins.
      if (email) {
        const { data: existing, error: dupErr } = await sbAny(ctx.supabase)
          .from("leads")
          .select("id")
          .eq("workspace_id", ctx.workspaceId)
          .is("deleted_at", null)
          .ilike("email", email)
          .maybeSingle();
        if (dupErr) throw new Error(dupErr.message);
        if (existing) {
          return { lead_id: (existing as { id: string }).id, created: false, duplicate: true };
        }
      }

      const scoreRaw = input.score;
      const score = scoreRaw === undefined || scoreRaw === null || scoreRaw === "" ? 0 : Number(scoreRaw);
      if (!Number.isFinite(score)) throw new Error("Lead score must be a number.");

      const extra = input.fields;
      const customFields =
        extra && typeof extra === "object" && !Array.isArray(extra)
          ? (extra as Record<string, unknown>)
          : {};

      const insert: Record<string, unknown> = {
        workspace_id: ctx.workspaceId,
        status: "new",
        score: Math.trunc(score),
        custom_fields: customFields,
        ...stamp(ctx),
      };
      if (fullName) {
        insert.full_name = fullName;
        const [first, ...rest] = fullName.split(/\s+/);
        insert.first_name = first;
        if (rest.length) insert.last_name = rest.join(" ");
      }
      if (email) insert.email = email;
      if (phone) insert.phone = phone;
      if (company) insert.company_name = company;
      const source = clean(input.source);
      if (source) insert.source = source;
      const ownerId = clean(input.owner_id);
      if (ownerId) insert.owner_id = ownerId;
      const notes = clean(input.notes);
      if (notes) insert.notes = notes;
      const actorUserId =
        String(((vars.actor ?? {}) as { userId?: unknown }).userId ?? "").trim();
      if (actorUserId) insert.created_by = actorUserId;

      const { data, error } = await sbAny(ctx.supabase)
        .from("leads")
        .insert(insert)
        .select("id")
        .single();
      if (error) throw new Error(error.message);
      return { lead_id: (data as { id: string }).id, created: true, duplicate: false };
    }


    case "action.slack.notify": {
      if (ctx.dryRun) return { simulated: true, input };
      const webhookUrl = String(input.webhook_url ?? "").trim();
      let parsed: URL;
      try {
        parsed = new URL(webhookUrl);
      } catch {
        throw new Error("Slack webhook URL is not a valid URL.");
      }
      // The URL is config a workspace admin typed in, but it still drives a
      // server-side outbound fetch — restrict it to Slack's own Incoming
      // Webhook host so this step cannot be repurposed to hit internal infra.
      if (parsed.protocol !== "https:" || parsed.hostname !== "hooks.slack.com") {
        throw new Error("Slack webhook URL must be an https://hooks.slack.com/... Incoming Webhook URL.");
      }
      const text = String(input.text ?? "").trim();
      if (!text) throw new Error("Message is required for this step.");
      const body: Record<string, unknown> = { text };
      if (input.channel) body.channel = String(input.channel).trim();
      if (Array.isArray(input.blocks)) body.blocks = input.blocks;
      const res = await fetch(webhookUrl, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      if (!res.ok) {
        const detail = await res.text().catch(() => "");
        throw new Error(`Slack webhook responded ${res.status}${detail ? `: ${detail.slice(0, 200)}` : ""}`);
      }
      return { delivered: true };
    }

    default:
      // No implementation exists for this node yet. Failing loudly is better than
      // reporting success for a step that did nothing. This applies to dry runs too,
      // so the Test button surfaces the gap before a real run.
      throw new Error(`"${node.type}" is not supported yet. Remove this step or replace it with a supported one.`);
  }

}

