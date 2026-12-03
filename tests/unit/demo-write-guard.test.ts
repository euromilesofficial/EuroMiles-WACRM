import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { serverAppMode, isServerDemoMode, assertNotDemo, DemoModeBlockedError } from "@/lib/demo/mode.server";

describe("demo-mode write guard", () => {
  const originalAppMode = process.env.APP_MODE;
  const originalViteAppMode = process.env.VITE_APP_MODE;
  const originalDemoMode = process.env.DEMO_MODE;

  beforeEach(() => {
    delete process.env.APP_MODE;
    delete process.env.VITE_APP_MODE;
    delete process.env.DEMO_MODE;
  });

  afterEach(() => {
    if (originalAppMode === undefined) delete process.env.APP_MODE;
    else process.env.APP_MODE = originalAppMode;
    if (originalViteAppMode === undefined) delete process.env.VITE_APP_MODE;
    else process.env.VITE_APP_MODE = originalViteAppMode;
    if (originalDemoMode === undefined) delete process.env.DEMO_MODE;
    else process.env.DEMO_MODE = originalDemoMode;
  });

  it("defaults serverAppMode to production and switches to demo when APP_MODE=demo", () => {
    expect(serverAppMode()).toBe("production");
    expect(isServerDemoMode()).toBe(false);

    process.env.APP_MODE = "demo";
    expect(serverAppMode()).toBe("demo");
    expect(isServerDemoMode()).toBe(true);
    expect(() => assertNotDemo("Delete workspace")).toThrow(DemoModeBlockedError);
  });

  it("blocks table mutations, dangerous RPCs, and auth.admin writes on supabaseAdmin in demo mode while allowing reads and exempt session tables", async () => {
    const insertSpy = vi.fn(async () => ({ data: [{ id: "1" }], error: null }));
    const selectSpy = vi.fn(async () => ({ data: [{ id: "1" }], error: null }));
    const rpcSpy = vi.fn(async () => ({ data: { ok: true }, error: null }));
    const deleteUserSpy = vi.fn(async () => ({ data: { user: null }, error: null }));
    const getUserByIdSpy = vi.fn(async () => ({ data: { user: { id: "u1" } }, error: null }));

    vi.resetModules();
    vi.doMock("@/integrations/supabase/client.server", () => ({
      supabaseAdmin: {
        from: (_table: string) => ({
          insert: insertSpy,
          update: insertSpy,
          upsert: insertSpy,
          delete: insertSpy,
          select: selectSpy,
        }),
        rpc: rpcSpy,
        auth: {
          admin: {
            deleteUser: deleteUserSpy,
            getUserById: getUserByIdSpy,
          },
        },
      },
    }));

    const { supabaseAdmin } = await import("@/lib/demo/admin-write-guard.server");

    // In demo mode:
    process.env.APP_MODE = "demo";

    // 1. Domain table writes are blocked without calling underlying PostgREST
    const blockedInsert = await (supabaseAdmin.from("contacts") as any)
      .insert({ name: "Mallory" })
      .select()
      .single();
    expect(blockedInsert.data).toBeNull();
    expect(blockedInsert.error).toMatchObject({
      name: "DemoWriteBlockedError",
      code: "42501",
    });
    expect(insertSpy).not.toHaveBeenCalled();

    // 2. Domain table reads still succeed
    const allowedSelect = await (supabaseAdmin.from("contacts") as any).select();
    expect(allowedSelect.error).toBeNull();
    expect(selectSpy).toHaveBeenCalledTimes(1);

    // 3. Infrastructure session table writes remain allowed in demo mode
    await (supabaseAdmin.from("sessions") as any).insert({ id: "sess_1" });
    expect(insertSpy).toHaveBeenCalledTimes(1);

    // 4. Unlisted mutating RPCs are blocked, allowlisted RPCs pass through
    const blockedRpc = await (supabaseAdmin as any).rpc("prepare_platform_user_deletion", {
      _user_id: "u1",
    });
    expect(blockedRpc.error).toMatchObject({ name: "DemoWriteBlockedError", code: "42501" });
    expect(rpcSpy).not.toHaveBeenCalled();

    const allowedRpc = await (supabaseAdmin as any).rpc("enforce_rate_limit", { key: "k" });
    expect(allowedRpc.error).toBeNull();
    expect(rpcSpy).toHaveBeenCalledTimes(1);

    // 5. auth.admin mutating methods are blocked, read-only methods pass through
    const blockedAuth = await supabaseAdmin.auth.admin.deleteUser("u1");
    expect(blockedAuth.error).toMatchObject({ name: "DemoWriteBlockedError", code: "42501" });
    expect(deleteUserSpy).not.toHaveBeenCalled();

    const allowedAuth = await supabaseAdmin.auth.admin.getUserById("u1");
    expect(allowedAuth.error).toBeNull();
    expect(getUserByIdSpy).toHaveBeenCalledTimes(1);

    // Switch back to production: domain writes execute normally
    process.env.APP_MODE = "production";
    await (supabaseAdmin.from("contacts") as any).insert({ name: "Alice" });
    expect(insertSpy).toHaveBeenCalledTimes(2);
  });
});
