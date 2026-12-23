/**
 * Client-callable entry point for marketplace Buy-now.
 * Server-only Stripe/admin code is imported inside the handler so the
 * secret-bearing module never enters a client bundle.
 */
import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { z } from "zod";

export const startPluginCheckout = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((raw) =>
    z
      .object({
        pluginId: z.string().uuid(),
        origin: z.string().url(),
        workspaceId: z.string().uuid().optional(),
        seats: z.number().int().min(1).max(500).optional(),
        gateway: z.enum(["stripe", "paypal", "manual", "custom"]).optional(),
      })
      .parse(raw),
  )
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;

    let workspaceId = data.workspaceId;
    if (!workspaceId) {
      const { data: member } = await supabase
        .from("workspace_members")
        .select("workspace_id")
        .eq("user_id", userId)
        .order("created_at", { ascending: true })
        .limit(1)
        .maybeSingle();
      workspaceId = (member as { workspace_id?: string } | null)?.workspace_id;
    }
    if (!workspaceId) throw new Error("No workspace found for your account");

    const { startPluginCheckoutServer } = await import("./plugin-checkout.server");
    return startPluginCheckoutServer(supabase, userId, {
      pluginId: data.pluginId,
      workspaceId,
      origin: data.origin.replace(/\/$/, ""),
      seats: data.seats,
      gateway: data.gateway,
    });
  });

/** Enabled gateways the buyer can choose from. */
export const listPluginPaymentOptions = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async () => {
    const { listPluginPaymentOptionsServer } = await import("./plugin-checkout.server");
    return listPluginPaymentOptionsServer();
  });

/** Buyer returned from PayPal: capture the order and issue the license. */
export const capturePluginPayPalOrder = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((raw) => z.object({ orderId: z.string().min(5).max(64) }).parse(raw))
  .handler(async ({ data, context }) => {
    const { capturePayPalPluginOrder } = await import("./plugin-checkout.server");
    return capturePayPalPluginOrder(data.orderId, context.userId);
  });

async function assertSuperadmin(supabase: unknown, userId: string) {
  const { sbAny } = await import("@/lib/supabase/untyped");
  const { data } = await sbAny(supabase as never).rpc("has_role", {
    _user_id: userId,
    _role: "superadmin",
  });
  if (!data) throw new Error("Forbidden: superadmin required");
}

/** Super Admin: offline (manual / custom) plugin payments waiting for confirmation. */
export const listPendingPluginPayments = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await assertSuperadmin(context.supabase, context.userId);
    const { listOfflinePluginPayments } = await import("./plugin-checkout.server");
    return listOfflinePluginPayments();
  });

/** Super Admin: all plugin purchases across every status. */
export const listMarketplacePluginPayments = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await assertSuperadmin(context.supabase, context.userId);
    const { listAllPluginPurchases } = await import("./plugin-checkout.server");
    return listAllPluginPurchases();
  });

/** Super Admin: confirm or reject an offline plugin payment. */
export const decidePluginPayment = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((raw) => z.object({ purchaseId: z.string().uuid(), approve: z.boolean() }).parse(raw))
  .handler(async ({ data, context }) => {
    await assertSuperadmin(context.supabase, context.userId);
    const mod = await import("./plugin-checkout.server");
    return data.approve
      ? mod.approveOfflinePluginPayment(data.purchaseId)
      : mod.rejectOfflinePluginPayment(data.purchaseId);
  });
