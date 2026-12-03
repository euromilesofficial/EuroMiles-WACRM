import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import { describe, it, expect, vi } from "vitest";

const WS_A = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const WS_B = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const ORG_A = "11111111-1111-4111-8111-111111111111";

let mockRequestHeaders = new Headers();

vi.mock("@tanstack/react-start/server", () => ({
  getRequest: () => ({ headers: mockRequestHeaders }),
}));

describe("tenant isolation & RLS static/runtime guarantees", () => {
  it("refuses cross-tenant x-euromiles-crm-workspace-id hints when caller is not a member of that workspace", async () => {
    const { resolveActiveWorkspaceId } = await import("@/lib/auth/active-workspace.server");

    // Caller belongs ONLY to WS_A (linked to ORG_A), but spoofs WS_B in header
    mockRequestHeaders = new Headers({
      "x-euromiles-crm-workspace-id": WS_B,
    });

    const memberships = [
      {
        user_id: "user_alice",
        workspace_id: WS_A,
        workspaces: { organization_id: ORG_A, created_at: "2026-01-01T00:00:00Z" },
      },
    ];

    const mockSupabase = {
      from: (table: string) => {
        expect(table).toBe("workspace_members");
        const filters: Record<string, string> = {};
        const chain = {
          select: () => chain,
          eq: (col: string, val: string) => {
            filters[col] = val;
            return chain;
          },
          maybeSingle: async () => {
            const match = memberships.find(
              (m) =>
                (!filters.user_id || m.user_id === filters.user_id) &&
                (!filters.workspace_id || m.workspace_id === filters.workspace_id),
            );
            return { data: match ? { workspace_id: match.workspace_id } : null, error: null };
          },
          limit: async () => ({
            data: memberships.filter((m) => !filters.user_id || m.user_id === filters.user_id),
            error: null,
          }),
        };
        return chain;
      },
    };

    const resolved = await resolveActiveWorkspaceId(mockSupabase, "user_alice");
    expect(resolved).toBe(WS_A);
    expect(resolved).not.toBe(WS_B);
  });

  it("honours x-euromiles-crm-workspace-id when the caller is a verified member of that workspace", async () => {
    const { resolveActiveWorkspaceId } = await import("@/lib/auth/active-workspace.server");

    mockRequestHeaders = new Headers({
      "x-euromiles-crm-workspace-id": WS_B,
    });

    const mockSupabase = {
      from: () => {
        const filters: Record<string, string> = {};
        const chain = {
          select: () => chain,
          eq: (col: string, val: string) => {
            filters[col] = val;
            return chain;
          },
          maybeSingle: async () => ({
            data:
              filters.user_id === "user_bob" && filters.workspace_id === WS_B
                ? { workspace_id: WS_B }
                : null,
            error: null,
          }),
          limit: async () => ({ data: [], error: null }),
        };
        return chain;
      },
    };

    const resolved = await resolveActiveWorkspaceId(mockSupabase, "user_bob");
    expect(resolved).toBe(WS_B);
  });

  it("enforces RLS on core multi-tenant tables and has zero anon always-true write policies across migrations", () => {
    const migrationsDir = path.resolve(process.cwd(), "supabase/migrations");
    const sqlFiles = readdirSync(migrationsDir)
      .filter((f) => f.endsWith(".sql"))
      .sort();
    const fullSql = sqlFiles
      .map((f) => readFileSync(path.join(migrationsDir, f), "utf8"))
      .join("\n");

    const coreTenantTables = [
      "workspaces",
      "workspace_members",
      "contacts",
      "conversations",
      "messages",
      "vcards",
      "vcard_views",
    ];

    for (const table of coreTenantTables) {
      const rlsRegex = new RegExp(
        `alter\\s+table\\s+(?:if\\s+exists\\s+)?(?:public\\.)?${table}\\s+enable\\s+row\\s+level\\s+security`,
        "i",
      );
      expect(fullSql, `Expected RLS enabled on public.${table}`).toMatch(rlsRegex);
    }

    // Ensure no migration defines an anon INSERT/UPDATE/DELETE/ALL policy with WITH CHECK (true)
    const policyMatches = fullSql.matchAll(
      /create\s+policy\s+"?([^"\n]+?)"?\s+on\s+(?:public\.)?([a-z0-9_.]+)([\s\S]*?);/gi,
    );
    const insecureAnonPolicies: string[] = [];
    for (const [, name, table, body] of policyMatches) {
      const targetsAnon = /\bto\s+[^;]*\banon\b/i.test(body);
      const isWrite = /\bfor\s+(insert|update|delete|all)\b/i.test(body);
      const alwaysTrue =
        /with\s+check\s*\(\s*true\s*\)/i.test(body) || /using\s*\(\s*true\s*\)/i.test(body);
      if (targetsAnon && isWrite && alwaysTrue) {
        insecureAnonPolicies.push(`${table}:${name.trim()}`);
      }
    }
    expect(insecureAnonPolicies).toEqual([]);
  });
});
