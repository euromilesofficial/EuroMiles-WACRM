import { useEffect } from "react";
import { AppState } from "react-native";
import { supabase } from "@/api/supabase";
import { useAppStore } from "@/stores/appStore";

/**
 * Inbox tab badge: number of conversations in the active workspace that still have unread
 * messages (`unread_count > 0`), the same rule the dashboard uses. Kept live through
 * realtime on `conversations` and a refetch whenever the app comes to the foreground.
 */
export function useInboxUnreadSync(workspaceId: string | null, signedIn: boolean) {
  const setUnread = useAppStore((s) => s.setUnreadInbox);

  useEffect(() => {
    if (!workspaceId || !signedIn) {
      setUnread(0);
      return;
    }
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout> | null = null;

    const refresh = async () => {
      // Match `fetchConversations` / `fetchInboxSummary` base scope so the tab
      // badge never counts deleted, demo, or archived unread threads.
      const { count, error } = await supabase
        .from("conversations")
        .select("id", { count: "exact", head: true })
        .eq("workspace_id", workspaceId)
        .is("deleted_at", null)
        .eq("is_demo", false)
        .eq("is_archived", false)
        .gt("unread_count", 0);
      if (!cancelled && !error) setUnread(count ?? 0);
    };
    // Bursts of message updates arrive together; refetch once per burst.
    const schedule = () => {
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => void refresh(), 400);
    };

    void refresh();
    const channel = supabase
      .channel(`inbox-unread-${workspaceId}-${Date.now().toString(36)}`)
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "conversations",
          filter: `workspace_id=eq.${workspaceId}`,
        },
        schedule,
      )
      .subscribe();
    const appState = AppState.addEventListener("change", (s) => {
      if (s === "active") schedule();
    });

    return () => {
      cancelled = true;
      if (timer) clearTimeout(timer);
      appState.remove();
      void supabase.removeChannel(channel);
    };
  }, [workspaceId, signedIn, setUnread]);
}
