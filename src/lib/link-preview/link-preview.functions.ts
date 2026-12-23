/**
 * Inbox-side (authenticated) entry point for link-preview cards.
 *
 * `link_previews` grants nothing to `authenticated` (service role only — see
 * the migration), so this goes through `supabaseAdmin`, not the caller's own
 * RLS-scoped client. Dynamic imports inside the handler guarantee the
 * service-role client is never pulled into the client bundle.
 */
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import type { LinkPreviewResult } from "./link-preview.server";

export const getLinkPreview = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .validator((v: unknown) => z.object({ url: z.string().min(1).max(2000) }).parse(v))
  .handler(async ({ data }): Promise<LinkPreviewResult> => {
    const [{ supabaseAdmin }, { getOrFetchLinkPreview }] = await Promise.all([
      import("@/lib/demo/admin-write-guard.server"),
      import("./link-preview.server"),
    ]);
    return getOrFetchLinkPreview(supabaseAdmin, data.url);
  });
