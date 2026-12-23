import { redirect } from "@tanstack/react-router";
import { supabase } from "@/integrations/supabase/client";

export const MARKETING_PATHS = ["/", "/features", "/pricing", "/about", "/contact"] as const;

/** Keep marketing routes public for visitors, but send signed-in users into the app. */
export async function redirectSignedInFromMarketing() {
  // Auth is stored in the browser; the server cannot resolve this session.
  if (typeof window === "undefined") return;
  // Allow explicit section anchors (/#features, /#pricing) and ?preview=1 even when signed in.
  if (window.location.hash || new URLSearchParams(window.location.search).has("preview")) return;

  const { data } = await supabase.auth.getSession();
  if (data.session) throw redirect({ to: "/dashboard", replace: true });
}
