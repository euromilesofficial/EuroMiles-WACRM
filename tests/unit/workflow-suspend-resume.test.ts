import { beforeEach, describe, expect, it, vi } from "vitest";
import type { WorkflowGraph } from "@/lib/workflows/types";

/**
 * In-memory stand-in for the slice of the Supabase client the engine touches.
 * Deliberately dumb: real filtering semantics only where the engine relies on
 * them (eq / lte / limit / maybeSingle / single), so a test failure points at
 * engine behaviour rather than at a clever fake.
 */
type Row = Record<string, unknown>;

class FakeQuery {
  private filters: Array<[string, unknown]> = [];
  private lteFilters: Array<[string, unknown]> = [];
  private limitN: number | null = null;
  private op: "select" | "insert" | "update" | "delete" = "select";
  private payload: Row | Row[] | null = null;
  private wantSingle = false;
  private wantMaybeSingle = false;
  private returning: string | null = null;

  constructor(
    private readonly db: FakeDb,
    private readonly table: string,
  ) {}

  insert(payload: Row | Row[]) {
    this.op = "insert";
    this.payload = payload;
    return this;
  }
  update(payload: Row) {
    this.op = "update";
    this.payload = payload;
    return this;
  }
  select(columns?: string) {
    this.returning = columns ?? "*";
    return this;
  }
  eq(column: string, value: unknown) {
    this.filters.push([column, value]);
    return this;
  }
  or() {
    return this;
  }
  not() {
    return this;
  }
  is() {
    return this;
  }
  lte(column: string, value: unknown) {
    this.lteFilters.push([column, value]);
    return this;
  }
  order() {
    return this;
  }
  limit(n: number) {
    this.limitN = n;
    return this;
  }
  single() {
    this.wantSingle = true;
    return this.execute();
  }
  maybeSingle() {
    this.wantMaybeSingle = true;
    return this.execute();
  }
  then(resolve: (value: unknown) => unknown, reject?: (reason: unknown) => unknown) {
    return Promise.resolve(this.execute()).then(resolve, reject);
  }

  private matches(row: Row): boolean {
    for (const [column, value] of this.filters) {
      if ((row[column] ?? null) !== (value ?? null)) return false;
    }
    for (const [column, value] of this.lteFilters) {
      const left = row[column];
      if (left === null || left === undefined) return false;
      if (String(left) > String(value)) return false;
    }
    return true;
  }

  private execute(): { data: unknown; error: null } {
    const rows = this.db.rows(this.table);

    if (this.op === "insert") {
      const incoming = Array.isArray(this.payload) ? this.payload : [this.payload ?? {}];
      const inserted = incoming.map((r) => {
        const row: Row = { id: r.id ?? `${this.table}-${rows.length + 1}`, ...r };
        rows.push(row);
        return row;
      });
      const data = this.returning ? inserted.length === 1 && (this.wantSingle || this.wantMaybeSingle) ? inserted[0] : inserted : null;
      return { data, error: null };
    }

    if (this.op === "update") {
      const targets = rows.filter((r) => this.matches(r));
      for (const row of targets) Object.assign(row, this.payload as Row);
      const data = this.returning ? targets : null;
      return { data, error: null };
    }

    let selected = rows.filter((r) => this.matches(r));
    if (this.limitN !== null) selected = selected.slice(0, this.limitN);
    if (this.wantSingle) return { data: selected[0] ?? null, error: null };
    if (this.wantMaybeSingle) return { data: selected[0] ?? null, error: null };
    return { data: selected, error: null };
  }
}

class FakeDb {
  readonly tables: Record<string, Row[]> = {};
  rows(table: string): Row[] {
    this.tables[table] ??= [];
    return this.tables[table];
  }
  from(table: string) {
    return new FakeQuery(this, table);
  }
}

const AUTOMATION_ID = "11111111-1111-4111-8111-111111111111";
const WORKSPACE_ID = "22222222-2222-4222-8222-222222222222";

/** trigger → ask_question → final echo node. */
function buildGraph(): WorkflowGraph {
  return {
    nodes: [
      { id: "n_start", type: "trigger.manual", position: { x: 0, y: 0 }, config: {} },
      {
        id: "ask",
        type: "control.ask_question",
        position: { x: 1, y: 0 },
        config: {
          message: "What is your order number?",
          validation: "regex",
          pattern: "^ORD-\\d{6}$",
          max_retries: 2,
          timeout: 24,
          timeout_unit: "hours",
          output_variable: "order_number",
        },
      },
      {
        id: "after",
        type: "logic.set_variable",
        position: { x: 2, y: 0 },
        config: { key: "seen_answer", value: "{{order_number}}" },
      },
    ],
    edges: [
      { id: "e1", source: "n_start", target: "ask" },
      { id: "e2", source: "ask", target: "after" },
    ],
  };
}

function seed(db: FakeDb, graph: WorkflowGraph) {
  db.rows("automations").push({
    id: AUTOMATION_ID,
    workspace_id: WORKSPACE_ID,
    graph,
    version: 1,
    runs_count: 0,
    status: "active",
    trigger_type: "trigger.manual",
  });
}

async function startRun(db: FakeDb, graph: WorkflowGraph) {
  const { executeAutomation } = await import("@/lib/workflows/engine.server");
  return executeAutomation({
    supabase: db as never,
    automation: {
      id: AUTOMATION_ID,
      workspace_id: WORKSPACE_ID,
      version: 1,
      graph,
      runs_count: 0,
    },
    triggerSource: "manual",
    input: { contact: { id: "contact-1" }, contact_id: "contact-1" },
    dryRun: true, // never touch message_outbox in tests
  });
}

describe("suspend/resume primitive", () => {
  let db: FakeDb;
  let graph: WorkflowGraph;

  beforeEach(() => {
    db = new FakeDb();
    graph = buildGraph();
    seed(db, graph);
    vi.resetModules();
  });

  it("parks the run as `waiting` and stores only the token hash", async () => {
    const result = await startRun(db, graph);

    expect(result.status).toBe("waiting");
    expect(result.wait?.nodeId).toBe("ask");
    expect(result.wait?.kind).toBe("question");
    // A real 256-bit token is returned to the caller…
    expect(result.wait?.token.length).toBeGreaterThanOrEqual(43);
    // …and the row holds neither the token nor a finished timestamp.
    const run = db.rows("workflow_runs")[0];
    expect(run.status).toBe("waiting");
    expect(run.waiting_node_id).toBe("ask");
    expect(run.wait_kind).toBe("question");
    expect(run.finished_at).toBeUndefined();
    expect(run.wait_token_hash).not.toBe(result.wait?.token);
    expect(String(run.wait_token_hash)).toMatch(/^[a-f0-9]{64}$/);

    const steps = db.rows("workflow_run_steps");
    expect(steps.map((s) => s.node_id)).toEqual(["n_start", "ask"]);
    expect(steps[1].status).toBe("skipped");
  });

  it("rejects unknown and malformed tokens", async () => {
    await startRun(db, graph);
    const { resumeRunByToken } = await import("@/lib/workflows/resume.server");

    expect((await resumeRunByToken(db as never, "short", {})).ok).toBe(false);
    const wrong = await resumeRunByToken(db as never, "x".repeat(43), { body: {} });
    expect(wrong).toMatchObject({ ok: false, code: "not_found" });
  });

  it("rejects expired waits", async () => {
    await startRun(db, graph);
    const run = db.rows("workflow_runs")[0];
    run.wait_expires_at = new Date(Date.now() - 60_000).toISOString();

    const { resumeRunByToken, sweepExpiredWaits } = await import("@/lib/workflows/resume.server");
    expect(await resumeRunByToken(db as never, "x".repeat(43), {})).toMatchObject({
      ok: false,
      code: "not_found",
    });

    const swept = await sweepExpiredWaits(db as never);
    expect(swept.resumed).toBe(1);
    // The timeout branch marks the answer as given up rather than throwing.
    expect(db.rows("workflow_runs")[0].status).toBe("success");
    const askStep = db.rows("workflow_run_steps").find((s) => s.node_id === "ask");
    expect((askStep?.output as Record<string, unknown> | undefined)?.gave_up).toBe(true);
  });

  it("resumes the run at the parked node with persisted variables", async () => {
    const started = await startRun(db, graph);
    const token = started.wait!.token;

    const { resumeRunByToken } = await import("@/lib/workflows/resume.server");
    const outcome = await resumeRunByToken(db as never, token, { answer: "ORD-123456" });

    expect(outcome.ok).toBe(true);
    const run = db.rows("workflow_runs")[0];
    expect(run.status).toBe("success");

    const output = run.output as Record<string, unknown>;
    // Trigger payload survived the park/resume cycle…
    expect((output.trigger as Record<string, unknown>).contact_id).toBe("contact-1");
    // …the resume payload is exposed under `resume.body`…
    expect((output.resume as Record<string, unknown>).body).toMatchObject({ answer: "ORD-123456" });
    // …and the validated answer landed in the configured variable.
    expect(output.order_number).toBe("ORD-123456");

    const askStep = db.rows("workflow_run_steps").find((s) => s.node_id === "ask");
    expect(askStep?.status).toBe("success");
    expect((askStep?.output as Record<string, unknown>).attempts).toBe(1);
    expect((askStep?.output as Record<string, unknown>).gave_up).toBe(false);

    // A replayed resume cannot execute twice.
    expect(await resumeRunByToken(db as never, token, { answer: "ORD-999999" })).toMatchObject({
      ok: false,
      code: "not_found",
    });
  });

  it("re-prompts on an invalid answer and gives up once retries are exhausted", async () => {
    const started = await startRun(db, graph);
    const token = started.wait!.token;
    const { resumeRunByToken } = await import("@/lib/workflows/resume.server");

    // Attempt 1 — wrong shape ⇒ parks again with attempts = 1.
    const first = await resumeRunByToken(db as never, token, { answer: "nope" });
    expect(first).toMatchObject({ ok: true, status: "waiting" });
    const nextToken = (first as { result: { wait?: { token: string } } }).result.wait?.token;
    expect(nextToken).toBeTruthy();
    expect(db.rows("workflow_runs")[0].wait_meta).toMatchObject({ attempts: 1 });

    // Attempt 2 — wrong again ⇒ parks (max_retries = 2 means 3 total tries).
    const second = await resumeRunByToken(db as never, nextToken!, { answer: "still-wrong" });
    const thirdToken = (second as { result: { wait?: { token: string } } }).result.wait?.token;
    expect(thirdToken).toBeTruthy();

    // Attempt 3 — wrong again ⇒ gives up and lets the graph continue.
    await resumeRunByToken(db as never, thirdToken!, { answer: "wrong-again" });
    const run = db.rows("workflow_runs")[0];
    expect(run.status).toBe("success");
    const askStep = db.rows("workflow_run_steps").find((s) => s.node_id === "ask");
    expect(askStep?.output).toMatchObject({ gave_up: true, attempts: 3, reason: "pattern_mismatch" });
  });
});
