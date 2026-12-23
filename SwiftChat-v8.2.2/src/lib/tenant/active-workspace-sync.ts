/**
 * Shares the user's active workspace with their other devices (the native app).
 *
 * The web keeps the active workspace in localStorage only, so the mobile app had
 * no way to know which workspace the user is working in and could open a
 * different one — every screen then showed other numbers than the web. The
 * choice is saved as a per-user settings row (scope='user', key='active_workspace');
 * the mobile app follows whichever device picked a workspace most recently.
 */
import { useEffect } from "react";

import { supabase } from "@/integrations/supabase/client";
import { sbAny } from "@/lib/supabase/untyped";
import { useCurrentWorkspace } from "@/hooks/use-workspace";

export const ACTIVE_WORKSPACE_SETTING_KEY = "active_workspace";

let lastSynced: string | null = null;

export function useActiveWorkspaceServerSync() {
  const { active } = useCurrentWorkspace();
  const workspaceId = active?.id ?? null;
  const organizationId = active?.organization_id ?? null;

  useEffect(() => {
    if (!workspaceId || lastSynced === workspaceId) return;
    const timer = setTimeout(async () => {
      const { data } = await supabase.auth.getSession();
      const userId = data.session?.user.id;
      if (!userId) return;
      const now = new Date().toISOString();
      const { error } = await sbAny(supabase)
        .from("settings")
        .upsert(
          {
            scope: "user",
            user_id: userId,
            organization_id: null,
            workspace_id: null,
            key: ACTIVE_WORKSPACE_SETTING_KEY,
            value: {
              workspace_id: workspaceId,
              organization_id: organizationId,
              at: now,
              source: "web",
            },
            updated_at: now,
          },
          { onConflict: "scope,organization_id,workspace_id,user_id,key" },
        );
      if (!error) lastSynced = workspaceId;
    }, 1_000);
    return () => clearTimeout(timer);
  }, [workspaceId, organizationId]);
}
