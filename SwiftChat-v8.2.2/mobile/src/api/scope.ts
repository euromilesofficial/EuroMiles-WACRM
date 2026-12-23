import { useAppStore } from "@/stores/appStore";

/**
 * Limit a list query to the active workspace, like every list on the web.
 * Without it a user in several workspaces saw every membership's rows mixed
 * together, so counts and lists never matched the web.
 */
export function inActiveWorkspace<T>(query: T): T {
  const workspaceId = useAppStore.getState().activeWorkspace;
  return workspaceId
    ? (query as unknown as { eq: (col: string, v: string) => T }).eq("workspace_id", workspaceId)
    : query;
}
