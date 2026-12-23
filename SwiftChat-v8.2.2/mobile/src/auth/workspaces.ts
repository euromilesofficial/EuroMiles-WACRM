/**
 * Workspace management — mirrors the web app's `workspaces` +
 * `workspace_members` tables. `has_role` continues to enforce access via RLS.
 */
import { supabase } from "@/api/supabase";
import { loadPrefs, savePrefs } from "./prefs";

export type Workspace = {
  id: string;
  name: string;
  slug: string | null;
  role: string | null;
  avatarUrl?: string | null;
  organizationId?: string | null;
  organizationName?: string | null;
  organizationLogoUrl?: string | null;
  lastActiveAt?: string | null;
};

type WorkspaceJoinRow = {
  role: string | null;
  last_active_at: string | null;
  workspaces: {
    id: string;
    name: string;
    slug: string | null;
    avatar_url?: string | null;
    organization_id?: string | null;
    organizations?: {
      id: string;
      name: string;
      logo_url?: string | null;
    } | null;
  } | null;
};

export async function listWorkspaces(userId: string): Promise<Workspace[]> {
  const { data, error } = await supabase
    .from("workspace_members")
    .select(
      "role, last_active_at, workspaces:workspace_id (id, name, slug, avatar_url, organization_id, organizations:organization_id (id, name, logo_url))",
    )
    .eq("user_id", userId);
  if (error) throw error;
  const rows = (data ?? []) as unknown as WorkspaceJoinRow[];
  return rows.flatMap((row) =>
    row.workspaces
      ? [
          {
            id: row.workspaces.id,
            name: row.workspaces.name,
            slug: row.workspaces.slug,
            role: row.role,
            avatarUrl: row.workspaces.avatar_url ?? null,
            organizationId: row.workspaces.organization_id ?? null,
            organizationName: row.workspaces.organizations?.name ?? null,
            organizationLogoUrl: row.workspaces.organizations?.logo_url ?? null,
            lastActiveAt: row.last_active_at,
          },
        ]
      : [],
  );
}

export function getActiveWorkspaceId(userId: string): string | null {
  return loadPrefs(userId).activeWorkspaceId;
}

/** Per-user settings row the web app writes on every workspace switch (src/lib/tenant/active-workspace-sync.ts). */
const ACTIVE_WORKSPACE_KEY = "active_workspace";

type ServerActive = { workspaceId: string; at: string };

async function readServerActiveWorkspace(userId: string): Promise<ServerActive | null> {
  const { data, error } = await supabase
    .from("settings")
    .select("value")
    .eq("scope", "user")
    .eq("user_id", userId)
    .eq("key", ACTIVE_WORKSPACE_KEY)
    .maybeSingle();
  if (error || !data) return null;
  const v = (data.value ?? {}) as { workspace_id?: unknown; at?: unknown };
  return typeof v.workspace_id === "string" && typeof v.at === "string"
    ? { workspaceId: v.workspace_id, at: v.at }
    : null;
}

async function writeServerActiveWorkspace(userId: string, workspaceId: string, at: string) {
  await supabase.from("settings").upsert(
    {
      scope: "user",
      user_id: userId,
      organization_id: null,
      workspace_id: null,
      key: ACTIVE_WORKSPACE_KEY,
      value: { workspace_id: workspaceId, at, source: "mobile" },
      updated_at: at,
    },
    { onConflict: "scope,organization_id,workspace_id,user_id,key" },
  );
}

export function setActiveWorkspace(userId: string, workspaceId: string | null, byUser = true) {
  const at = new Date().toISOString();
  savePrefs(userId, {
    activeWorkspaceId: workspaceId,
    workspacePickedByUser: byUser,
    ...(byUser ? { workspacePickedAt: at } : {}),
  });
  // A pick in the app is shared too, so it and the web's next switch compare by time.
  if (byUser && workspaceId)
    void writeServerActiveWorkspace(userId, workspaceId, at).catch(() => {});
}

/**
 * Make sure the app has an active workspace. Screens read it from the app store
 * (dashboard KPIs, analytics, AI) and CRM inserts need it, but nothing set it
 * unless the user opened the workspace picker, so those screens showed "—".
 * Order: the newest choice between the web (settings `active_workspace`, written on
 * every web switch) and a pick made in this app; else the membership most recently
 * active (workspace_members.last_active_at); else the first membership.
 * Runs on sign-in and whenever the app comes to the foreground.
 */
export async function ensureActiveWorkspace(userId: string): Promise<string | null> {
  const { useAppStore } = await import("@/stores/appStore");
  const [list, server] = await Promise.all([
    listWorkspaces(userId).catch(() => [] as Workspace[]),
    readServerActiveWorkspace(userId).catch(() => null),
  ]);
  if (!list.length) return useAppStore.getState().activeWorkspace;
  const ids = new Set(list.map((w) => w.id));
  const current = useAppStore.getState().activeWorkspace;
  const prefs = loadPrefs(userId);
  const saved = prefs.activeWorkspaceId;
  const localPick = prefs.workspacePickedByUser && saved && ids.has(saved) ? saved : null;
  const serverPick = server && ids.has(server.workspaceId) ? server : null;
  const recent = [...list].sort((a, b) =>
    (b.lastActiveAt ?? "").localeCompare(a.lastActiveAt ?? ""),
  )[0].id;
  const pick =
    serverPick && (!localPick || serverPick.at > (prefs.workspacePickedAt ?? ""))
      ? serverPick.workspaceId
      : (localPick ?? recent);
  if (pick !== current) useAppStore.getState().setActiveWorkspace(pick);
  if (pick !== saved) setActiveWorkspace(userId, pick, false);
  return pick;
}
