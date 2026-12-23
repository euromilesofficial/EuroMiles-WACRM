/**
 * Client-callable trigger for the marketplace live-data sync. Runs with the
 * caller's RLS-scoped client, so only members who may edit products and the
 * knowledge base can change anything.
 */
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

export const syncMarketplaceLiveData = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((d: { workspaceId: string }) => z.object({ workspaceId: z.string().uuid() }).parse(d))
  .handler(async ({ data, context }) => {
    const { syncMarketplaceLive } = await import("./marketplace-live.server");
    return syncMarketplaceLive(context.supabase, data.workspaceId);
  });
