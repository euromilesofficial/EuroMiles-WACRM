/**
 * Cross-tenant RLS matrix, through PostgREST.
 *
 * This is the suite `vitest.rls.config.ts` has always pointed at and that never
 * existed. It runs against a **real PostgREST** process in front of a Postgres
 * that has **this repository's own migrations** applied (see
 * `scripts/rls-stack/`), so what is being tested is the enforcement layer
 * Supabase actually uses: PostgREST reads the JWT, `SET ROLE authenticated`, and
 * lets the database's policies decide.
 *
 * What is real here:
 *   * the policies — every one comes from `supabase/migrations/*.sql`;
 *   * the enforcement — PostgREST 16, the same binary Supabase ships;
 *   * the tokens — HS256 JWTs with the project secret, which is exactly what
 *     GoTrue issues and what PostgREST verifies.
 *
 * What is simulated:
 *   * token *issuance*: GoTrue is not run; the tests sign tokens with the same
 *     secret and the same claim shape (`sub`, `role`, `aud`, `exp`, `email`).
 *   * storage and realtime: those are separate services (see
 *     `docs/ci-rls-matrix.md`, "what this does not cover").
 *
 * Requires `RLS_POSTGREST_URL` and `RLS_JWT_SECRET`; skipped otherwise so an
 * offline `npm run test:rls` reports nothing rather than failing.
 */
import { createHmac } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import pg from "pg";

const BASE = process.env.RLS_POSTGREST_URL;
const SECRET = process.env.RLS_JWT_SECRET;
const SEED_URL = process.env.RLS_SEED_PG_URL;
const enabled = Boolean(BASE && SECRET && SEED_URL);

// ---------------------------------------------------------------- helpers ---

const b64url = (input: Buffer | string) =>
  Buffer.from(input).toString("base64").replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");

/** Sign a token the way GoTrue does: HS256, same claims, same secret. */
function jwt(claims: Record<string, unknown>, secret = SECRET as string): string {
  const header = b64url(JSON.stringify({ alg: "HS256", typ: "JWT" }));
  const now = Math.floor(Date.now() / 1000);
  const payload = b64url(
    JSON.stringify({ aud: "authenticated", role: "authenticated", iat: now, ...claims }),
  );
  const signature = createHmac("sha256", secret)
    .update(`${header}.${payload}`)
    .digest("base64")
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");
  return `${header}.${payload}.${signature}`;
}

const userToken = (sub: string, overrides: Record<string, unknown> = {}) =>
  jwt({ sub, exp: Math.floor(Date.now() / 1000) + 3600, ...overrides });

type ApiResponse = { status: number; body: unknown; headers: Headers; text: string };

async function api(
  pathname: string,
  init: { token?: string | null; method?: string; body?: unknown; headers?: Record<string, string> } = {},
): Promise<ApiResponse> {
  const headers: Record<string, string> = {
    "content-type": "application/json",
    accept: "application/json",
    ...(init.headers ?? {}),
  };
  if (init.token) headers.authorization = `Bearer ${init.token}`;

  const res = await fetch(`${BASE}${pathname}`, {
    method: init.method ?? "GET",
    headers,
    body: init.body === undefined ? undefined : JSON.stringify(init.body),
  });
  const text = await res.text();
  let body: unknown = null;
  try {
    body = text.length > 0 ? JSON.parse(text) : null;
  } catch {
    body = text;
  }
  return { status: res.status, body, headers: res.headers, text };
}

// ------------------------------------------------------------------ seed ----
//
// Seeding goes straight to Postgres as the owner role: the point of the test is
// what the *API* allows, and fixture data has to exist before anyone asks.
const IDS = {
  userA: "a0000000-0000-4000-8000-000000000001",
  userB: "b0000000-0000-4000-8000-000000000002",
  outsider: "c0000000-0000-4000-8000-000000000003",
  wsA: "a1111111-1111-4111-8111-111111111111",
  wsB: "b2222222-2222-4222-8222-222222222222",
  wsC: "c3333333-3333-4333-8333-333333333333",
  contactA: "aaaa1111-1111-4111-8111-111111111111",
  contactB: "bbbb2222-2222-4222-8222-222222222222",
  automationA: "aaaa3333-3333-4333-8333-333333333333",
  automationB: "bbbb4444-4444-4444-8444-444444444444",
  queueA: "aaaa5555-5555-4555-8555-555555555555",
  queueB: "bbbb6666-6666-4666-8666-666666666666",
};

describe.skipIf(!enabled)("cross-tenant RLS through PostgREST", () => {
  let pool: pg.Pool;

  beforeAll(async () => {
    pool = new pg.Pool({ connectionString: SEED_URL, max: 2 });
    const q = (text: string, values: unknown[] = []) => pool.query(text, values);

    // Idempotent: the stack is shared with the rest of the RLS suite.
    await q(`DELETE FROM public.workflow_queue WHERE id = ANY($1)`, [
      [IDS.queueA, IDS.queueB],
    ]);
    await q(`DELETE FROM public.automations WHERE id = ANY($1)`, [
      [IDS.automationA, IDS.automationB],
    ]);
    await q(`DELETE FROM public.contacts WHERE id = ANY($1)`, [[IDS.contactA, IDS.contactB]]);
    await q(`DELETE FROM public.workspace_members WHERE workspace_id = ANY($1)`, [
      [IDS.wsA, IDS.wsB, IDS.wsC],
    ]);
    await q(`DELETE FROM public.workspaces WHERE id = ANY($1)`, [[IDS.wsA, IDS.wsB, IDS.wsC]]);

    await q(`INSERT INTO auth.users (id, email) VALUES ($1,$2),($3,$4),($5,$6)
             ON CONFLICT (id) DO NOTHING`, [
      IDS.userA, "a@example.test",
      IDS.userB, "b@example.test",
      IDS.outsider, "c@example.test",
    ]);

    await q(`INSERT INTO public.workspaces (id, name, slug, owner_id) VALUES
             ($1,'Tenant A','tenant-a',$4), ($2,'Tenant B','tenant-b',$5), ($3,'Tenant C','tenant-c',$4)
             ON CONFLICT (id) DO NOTHING`, [
      IDS.wsA, IDS.wsB, IDS.wsC, IDS.userA, IDS.userB,
    ]);

    // userA owns A, is an *agent* in C (so role escalation has something to try),
    // userB owns B, and `outsider` belongs to nothing.
    await q(`INSERT INTO public.workspace_members (workspace_id, user_id, role) VALUES
             ($1,$4,'owner'), ($2,$5,'owner'), ($3,$4,'agent')
             ON CONFLICT (workspace_id, user_id) DO UPDATE SET role = EXCLUDED.role`, [
      IDS.wsA, IDS.wsB, IDS.wsC, IDS.userA, IDS.userB,
    ]);

    await q(`INSERT INTO public.contacts (id, workspace_id, name) VALUES
             ($1,$3,'Alice of A'), ($2,$4,'Bob of B')
             ON CONFLICT (id) DO NOTHING`, [IDS.contactA, IDS.contactB, IDS.wsA, IDS.wsB]);

    await q(`INSERT INTO public.automations (id, workspace_id, name, status, trigger_type) VALUES
             ($1,$3,'Automation A','active','trigger.manual'),
             ($2,$4,'Automation B','active','trigger.manual')
             ON CONFLICT (id) DO NOTHING`, [IDS.automationA, IDS.automationB, IDS.wsA, IDS.wsB]);

    await q(`INSERT INTO public.workflow_queue (id, workspace_id, automation_id, trigger_source, event_type)
             VALUES ($1,$3,$5,'seed','trigger.manual'), ($2,$4,$6,'seed','trigger.manual')
             ON CONFLICT (id) DO NOTHING`, [
      IDS.queueA, IDS.queueB, IDS.wsA, IDS.wsB, IDS.automationA, IDS.automationB,
    ]);
  });

  afterAll(async () => {
    if (pool) await pool.end();
  });

  // ------------------------------------------------------------- reading ---

  it("anonymous callers read nothing", async () => {
    for (const path of ["/contacts", "/workspaces", "/automations", "/workflow_queue", "/messages"]) {
      const res = await api(path);
      expect(res.status, `${path} status`).toBe(200);
      expect(res.body, `${path} body`).toEqual([]);
    }
  });

  it("a member sees their own workspace's rows and only those", async () => {
    const contacts = await api(`/contacts?select=id,workspace_id&order=id`, {
      token: userToken(IDS.userA),
    });
    expect(contacts.status).toBe(200);
    const rows = contacts.body as Array<{ id: string; workspace_id: string }>;
    expect(rows.map((r) => r.id)).toEqual([IDS.contactA]);
    expect(rows.every((r) => r.workspace_id === IDS.wsA)).toBe(true);
  });

  it("asking for another tenant's row by id returns an empty set, not an error", async () => {
    const res = await api(`/contacts?select=id&id=eq.${IDS.contactB}`, { token: userToken(IDS.userA) });
    expect(res.status).toBe(200);
    expect(res.body).toEqual([]);
  });

  it("a user outside a tenant sees nothing of it", async () => {
    // Note what this test cannot assert: that such a user sees *nothing at all*.
    // This repository's `on_auth_user_created` trigger provisions a workspace for
    // every new user, so `outsider` legitimately owns one. What matters is that
    // neither tenant A nor tenant B leaks.
    for (const path of ["/contacts", "/automations", "/workflow_queue"]) {
      const res = await api(path, { token: userToken(IDS.outsider) });
      expect(res.status, path).toBe(200);
      expect(res.body, path).toEqual([]);
    }

    const workspaces = await api(`/workspaces?select=id`, { token: userToken(IDS.outsider) });
    expect(workspaces.status).toBe(200);
    const ids = (workspaces.body as Array<{ id: string }>).map((r) => r.id);
    expect(ids).not.toContain(IDS.wsA);
    expect(ids).not.toContain(IDS.wsB);
    expect(ids).not.toContain(IDS.wsC);
  });

  it("queues and automations are tenant-scoped too", async () => {
    const queue = await api(`/workflow_queue?select=id,workspace_id`, { token: userToken(IDS.userB) });
    expect((queue.body as Array<{ id: string }>).map((r) => r.id)).toEqual([IDS.queueB]);

    const automations = await api(`/automations?select=id`, { token: userToken(IDS.userB) });
    expect((automations.body as Array<{ id: string }>).map((r) => r.id)).toEqual([IDS.automationB]);
  });

  // ------------------------------------------------------------- writing ---

  it("an insert into another tenant is refused by the database, not the app", async () => {
    const res = await api(`/contacts`, {
      method: "POST",
      token: userToken(IDS.userA),
      body: { workspace_id: IDS.wsB, name: "smuggled" },
      headers: { prefer: "return=representation" },
    });
    expect(res.status).toBe(403);
    expect(res.text).toMatch(/row-level security|42501/i);
  });

  it("cross-tenant update and delete touch zero rows", async () => {
    const patch = await api(`/contacts?id=eq.${IDS.contactB}`, {
      method: "PATCH",
      token: userToken(IDS.userA),
      body: { name: "hijacked" },
      headers: { prefer: "return=representation" },
    });
    expect([200, 204]).toContain(patch.status);
    expect(patch.body ?? []).toEqual([]);

    const del = await api(`/contacts?id=eq.${IDS.contactB}`, {
      method: "DELETE",
      token: userToken(IDS.userA),
      headers: { prefer: "return=representation" },
    });
    expect([200, 204]).toContain(del.status);
    expect(del.body ?? []).toEqual([]);

    // Still intact, and still invisible to the attacker.
    const check = await api(`/contacts?select=id`, { token: userToken(IDS.userB) });
    expect((check.body as Array<{ id: string }>).map((r) => r.id)).toEqual([IDS.contactB]);
  });

  it("an agent cannot promote themselves to owner", async () => {
    const res = await api(`/workspace_members?workspace_id=eq.${IDS.wsC}&user_id=eq.${IDS.userA}`, {
      method: "PATCH",
      token: userToken(IDS.userA),
      body: { role: "owner" },
      headers: { prefer: "return=representation" },
    });
    expect([403, 200, 204]).toContain(res.status);
    expect(res.body ?? []).toEqual([]);

    const after = await pool.query(
      `SELECT role FROM public.workspace_members WHERE workspace_id = $1 AND user_id = $2`,
      [IDS.wsC, IDS.userA],
    );
    expect(after.rows[0].role).toBe("agent");
  });

  it("a member can write inside their own tenant — the policies are not over-tight", async () => {
    const res = await api(`/contacts`, {
      method: "POST",
      token: userToken(IDS.userA),
      body: { workspace_id: IDS.wsA, name: "Own tenant" },
      headers: { prefer: "return=representation" },
    });
    expect(res.status).toBe(201);
    const created = (res.body as Array<{ id: string }>)[0];
    expect(created.id).toEqual(expect.any(String));
    await pool.query(`DELETE FROM public.contacts WHERE id = $1`, [created.id]);
  });

  // -------------------------------------------------------- token handling --

  it("rejects an expired token", async () => {
    const expired = jwt({ sub: IDS.userA, exp: Math.floor(Date.now() / 1000) - 60 });
    const res = await api(`/contacts`, { token: expired });
    expect(res.status).toBe(401);
    expect(res.text).toMatch(/JWT expired/i);
  });

  it("rejects a token signed with the wrong secret", async () => {
    const forged = jwt({ sub: IDS.userA, exp: Math.floor(Date.now() / 1000) + 3600 }, "not-the-secret");
    const res = await api(`/contacts`, { token: forged });
    expect(res.status).toBe(401);
    // PostgREST reports this as PGRST301 ("None of the keys…") rather than the
    // word "signature"; either way it must not be accepted.
    expect(res.text).toMatch(/PGRST301|signature|JWT/i);
  });

  it("rejects a token claiming the anon role from reaching authenticated-only policies", async () => {
    // A `role: anon` token is not a privilege escalation: PostgREST sets the role
    // from the claim, and the policies are granted to `authenticated` only.
    const anonClaims = jwt({ sub: IDS.userA, role: "anon", exp: Math.floor(Date.now() / 1000) + 3600 });
    const res = await api(`/contacts`, { token: anonClaims });
    expect(res.status).toBe(200);
    expect(res.body).toEqual([]);
  });

  // ------------------------------------------------------------ rpc / schema --

  it("the membership helper is not callable by anon and answers honestly for a member", async () => {
    const asAnon = await api(`/rpc/is_workspace_member`, {
      method: "POST",
      body: { _workspace_id: IDS.wsA, _user_id: IDS.userA },
    });
    expect([401, 403, 404]).toContain(asAnon.status);

    const asMember = await api(`/rpc/is_workspace_member`, {
      method: "POST",
      token: userToken(IDS.userA),
      body: { _workspace_id: IDS.wsA, _user_id: IDS.userA },
    });
    expect(asMember.status).toBe(200);
    expect(asMember.body).toBe(true);

    const crossTenant = await api(`/rpc/is_workspace_member`, {
      method: "POST",
      token: userToken(IDS.userA),
      body: { _workspace_id: IDS.wsB, _user_id: IDS.userA },
    });
    expect(crossTenant.body).toBe(false);
  });

  it("does not expose the auth schema through the API", async () => {
    const res = await api(`/users`, { token: userToken(IDS.userA) });
    expect(res.status).toBe(404);
  });

  it("only the service role bypasses RLS — the boundary the server code relies on", async () => {
    // PostgREST is configured with `anon` as its anonymous role; a service-role
    // key is a real Supabase key signed the same way with `role: service_role`.
    const serviceToken = jwt({
      role: "service_role",
      exp: Math.floor(Date.now() / 1000) + 3600,
    });
    const res = await api(`/contacts?select=id,workspace_id`, { token: serviceToken });
    expect(res.status).toBe(200);
    const ids = (res.body as Array<{ id: string }>).map((r) => r.id);
    expect(ids).toEqual(expect.arrayContaining([IDS.contactA, IDS.contactB]));
  });
});
