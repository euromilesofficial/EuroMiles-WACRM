/**
 * Shared server-side utilities for Super Admin Operations consoles.
 *
 * Authorization rule: always verify platform role via the caller's
 * RLS-scoped client (`assertPlatformStaff` / `assertSuperAdmin`) BEFORE loading
 * the privileged service-role client (`supabaseAdmin`).
 */
import { sbAny } from "@/lib/supabase/untyped";
import { assertPlatformStaff, assertSuperAdmin } from "@/lib/admin/platform-guard.server";

export async function requireAdminRead(supabase: unknown, userId: string) {
  await assertPlatformStaff(supabase, userId);
  const { supabaseAdmin } = await import("@/lib/demo/admin-write-guard.server");
  return sbAny(supabaseAdmin);
}

export async function requireAdminWrite(supabase: unknown, userId: string) {
  await assertSuperAdmin(supabase, userId);
  const { supabaseAdmin } = await import("@/lib/demo/admin-write-guard.server");
  return sbAny(supabaseAdmin);
}

export async function safeAdminQuery<T>(
  table: string,
  run: () => PromiseLike<{ data: unknown; error: { message: string } | null }>,
  notices: string[],
): Promise<T[]> {
  try {
    const res = await run();
    if (res.error) {
      notices.push(`${table}: ${res.error.message}`);
      return [];
    }
    return (res.data ?? []) as T[];
  } catch (err) {
    notices.push(`${table}: ${err instanceof Error ? err.message : "query failed"}`);
    return [];
  }
}

export async function resolveWorkspaceNameMap(
  admin: ReturnType<typeof sbAny>,
  ids: Array<string | null | undefined>,
  notices: string[],
): Promise<Map<string, string>> {
  const uniq = Array.from(new Set(ids.filter((v): v is string => Boolean(v))));
  const map = new Map<string, string>();
  if (uniq.length === 0) return map;
  const rows = await safeAdminQuery<{ id: string; name: string | null }>(
    "workspaces",
    () => admin.from("workspaces").select("id, name").in("id", uniq),
    notices,
  );
  for (const r of rows) {
    if (r.name) map.set(r.id, r.name);
  }
  return map;
}

export async function resolveOrgNameMap(
  admin: ReturnType<typeof sbAny>,
  ids: Array<string | null | undefined>,
  notices: string[],
): Promise<Map<string, string>> {
  const uniq = Array.from(new Set(ids.filter((v): v is string => Boolean(v))));
  const map = new Map<string, string>();
  if (uniq.length === 0) return map;
  const rows = await safeAdminQuery<{ id: string; name: string | null }>(
    "organizations",
    () => admin.from("organizations").select("id, name").in("id", uniq),
    notices,
  );
  for (const r of rows) {
    if (r.name) map.set(r.id, r.name);
  }
  return map;
}

export function workspaceLabel(map: Map<string, string>, id: string | null | undefined): string {
  if (!id) return "Platform";
  return map.get(id) ?? id.slice(0, 8);
}

export function escapeIlike(raw: string): string {
  return raw.trim().replace(/[%_,]/g, "");
}
