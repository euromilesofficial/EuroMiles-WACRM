/**
 * Super Admin — Platform Global Search & Search Analytics Governance.
 *
 * 1. Instant cross-tenant search across Workspaces, Users, Contacts, Leads,
 *    Deals, Campaigns, Automations, Chatbots, Projects, and API Keys.
 * 2. Platform-wide search term telemetry (`search_history`): top search terms,
 *    zero-result search terms, and stale log pruning.
 * 3. Cross-tenant `saved_searches` moderation (unpin, unshare, delete).
 */
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import {
  escapeIlike,
  requireAdminRead,
  requireAdminWrite,
  resolveWorkspaceNameMap,
  safeAdminQuery,
  workspaceLabel,
} from "./server/operations-shared.server";

export type AdminSearchEntityScope =
  | "all"
  | "workspaces"
  | "users"
  | "contacts"
  | "leads"
  | "deals"
  | "campaigns"
  | "automations"
  | "chatbots"
  | "projects"
  | "api_keys";

export interface AdminGlobalSearchHit {
  id: string;
  entity: Exclude<AdminSearchEntityScope, "all">;
  title: string;
  subtitle: string | null;
  status: string | null;
  workspaceName: string | null;
  adminRoute: string;
}

export interface SearchTermStat {
  term: string;
  count: number;
  zeroResults: number;
  lastSearchedAt: string;
  scopes: string[];
}

export interface SavedSearchAdminRow {
  id: string;
  name: string;
  query: string;
  scope: string | null;
  workspaceId: string;
  workspaceName: string;
  isPinned: boolean;
  isShared: boolean;
  lastUsedAt: string | null;
  createdAt: string;
}

export interface SearchGovernanceOverview {
  kpis: {
    totalHistoryEvents: number;
    uniqueTerms: number;
    zeroResultEvents: number;
    savedSearchesCount: number;
    pinnedCount: number;
    sharedCount: number;
  };
  topTerms: SearchTermStat[];
  zeroResultTerms: SearchTermStat[];
  savedSearches: SavedSearchAdminRow[];
  tableNotices: string[];
}

export const runAdminGlobalSearch = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((v: unknown) =>
    z
      .object({
        query: z.string().trim().min(1).max(120),
        scope: z
          .enum([
            "all",
            "workspaces",
            "users",
            "contacts",
            "leads",
            "deals",
            "campaigns",
            "automations",
            "chatbots",
            "projects",
            "api_keys",
          ])
          .default("all"),
      })
      .parse(v),
  )
  .handler(
    async ({ data, context }): Promise<{ hits: AdminGlobalSearchHit[]; notices: string[] }> => {
      const admin = await requireAdminRead(context.supabase, context.userId);
      const notices: string[] = [];
      const safe = escapeIlike(data.query);
      if (!safe) return { hits: [], notices };
      const like = `%${safe}%`;
      const want = (s: Exclude<AdminSearchEntityScope, "all">) =>
        data.scope === "all" || data.scope === s;

      const [
        workspaces,
        profiles,
        contacts,
        leads,
        deals,
        campaigns,
        automations,
        chatbots,
        projects,
        apiKeys,
      ] = await Promise.all([
        want("workspaces")
          ? safeAdminQuery<{
              id: string;
              name: string;
              slug: string | null;
              status: string | null;
            }>(
              "workspaces",
              () =>
                admin
                  .from("workspaces")
                  .select("id, name, slug, status")
                  .or(`name.ilike.${like},slug.ilike.${like}`)
                  .limit(8),
              notices,
            )
          : Promise.resolve([]),
        want("users")
          ? safeAdminQuery<{ id: string; full_name: string | null; email: string | null }>(
              "profiles",
              () =>
                admin
                  .from("profiles")
                  .select("id, full_name, email")
                  .or(`full_name.ilike.${like},email.ilike.${like}`)
                  .limit(8),
              notices,
            )
          : Promise.resolve([]),
        want("contacts")
          ? safeAdminQuery<{
              id: string;
              full_name: string | null;
              email: string | null;
              phone: string | null;
              workspace_id: string | null;
            }>(
              "contacts",
              () =>
                admin
                  .from("contacts")
                  .select("id, full_name, email, phone, workspace_id")
                  .or(`full_name.ilike.${like},email.ilike.${like},phone.ilike.${like}`)
                  .limit(8),
              notices,
            )
          : Promise.resolve([]),
        want("leads")
          ? safeAdminQuery<{
              id: string;
              full_name: string | null;
              email: string | null;
              company_name: string | null;
              status: string;
              workspace_id: string | null;
            }>(
              "leads",
              () =>
                admin
                  .from("leads")
                  .select("id, full_name, email, company_name, status, workspace_id")
                  .or(`full_name.ilike.${like},email.ilike.${like},company_name.ilike.${like}`)
                  .limit(8),
              notices,
            )
          : Promise.resolve([]),
        want("deals")
          ? safeAdminQuery<{
              id: string;
              title: string;
              status: string;
              amount: number | null;
              currency: string | null;
              workspace_id: string | null;
            }>(
              "deals",
              () =>
                admin
                  .from("deals")
                  .select("id, title, status, amount, currency, workspace_id")
                  .ilike("title", like)
                  .limit(8),
              notices,
            )
          : Promise.resolve([]),
        want("campaigns")
          ? safeAdminQuery<{
              id: string;
              name: string;
              channel: string;
              status: string;
              workspace_id: string | null;
            }>(
              "campaigns",
              () =>
                admin
                  .from("campaigns")
                  .select("id, name, channel, status, workspace_id")
                  .ilike("name", like)
                  .limit(8),
              notices,
            )
          : Promise.resolve([]),
        want("automations")
          ? safeAdminQuery<{
              id: string;
              name: string;
              status: string;
              trigger_type: string | null;
              workspace_id: string | null;
            }>(
              "automations",
              () =>
                admin
                  .from("automations")
                  .select("id, name, status, trigger_type, workspace_id")
                  .ilike("name", like)
                  .limit(8),
              notices,
            )
          : Promise.resolve([]),
        want("chatbots")
          ? safeAdminQuery<{
              id: string;
              name: string;
              status: string;
              workspace_id: string | null;
            }>(
              "chatbots",
              () =>
                admin
                  .from("chatbots")
                  .select("id, name, status, workspace_id")
                  .ilike("name", like)
                  .limit(8),
              notices,
            )
          : Promise.resolve([]),
        want("projects")
          ? safeAdminQuery<{
              id: string;
              name: string;
              status: string;
              workspace_id: string | null;
            }>(
              "pm_projects",
              () =>
                admin
                  .from("pm_projects")
                  .select("id, name, status, workspace_id")
                  .ilike("name", like)
                  .limit(8),
              notices,
            )
          : Promise.resolve([]),
        want("api_keys")
          ? safeAdminQuery<{
              id: string;
              name: string;
              prefix: string;
              revoked_at: string | null;
            }>(
              "api_keys",
              () =>
                admin
                  .from("api_keys")
                  .select("id, name, prefix, revoked_at")
                  .or(`name.ilike.${like},prefix.ilike.${like}`)
                  .limit(8),
              notices,
            )
          : Promise.resolve([]),
      ]);

      const wsNames = await resolveWorkspaceNameMap(
        admin,
        [
          ...contacts.map((c) => c.workspace_id),
          ...leads.map((l) => l.workspace_id),
          ...deals.map((d) => d.workspace_id),
          ...campaigns.map((c) => c.workspace_id),
          ...automations.map((a) => a.workspace_id),
          ...chatbots.map((b) => b.workspace_id),
          ...projects.map((p) => p.workspace_id),
        ],
        notices,
      );

      const hits: AdminGlobalSearchHit[] = [
        ...workspaces.map((w) => ({
          id: w.id,
          entity: "workspaces" as const,
          title: w.name,
          subtitle: w.slug ? `/${w.slug}` : w.id,
          status: w.status ?? "active",
          workspaceName: w.name,
          adminRoute: "/admin/workspaces",
        })),
        ...profiles.map((u) => ({
          id: u.id,
          entity: "users" as const,
          title: u.full_name || u.email || u.id,
          subtitle: u.email,
          status: "user",
          workspaceName: null,
          adminRoute: "/admin/users",
        })),
        ...contacts.map((c) => ({
          id: c.id,
          entity: "contacts" as const,
          title: c.full_name || c.email || c.phone || c.id,
          subtitle: [c.email, c.phone].filter(Boolean).join(" · ") || null,
          status: null,
          workspaceName: workspaceLabel(wsNames, c.workspace_id),
          adminRoute: "/admin/crm",
        })),
        ...leads.map((l) => ({
          id: l.id,
          entity: "leads" as const,
          title: l.full_name || l.email || l.company_name || l.id,
          subtitle: [l.company_name, l.email].filter(Boolean).join(" · ") || null,
          status: l.status,
          workspaceName: workspaceLabel(wsNames, l.workspace_id),
          adminRoute: "/admin/crm",
        })),
        ...deals.map((d) => ({
          id: d.id,
          entity: "deals" as const,
          title: d.title,
          subtitle: `${d.currency || "USD"} ${Number(d.amount ?? 0).toLocaleString()}`,
          status: d.status,
          workspaceName: workspaceLabel(wsNames, d.workspace_id),
          adminRoute: "/admin/crm",
        })),
        ...campaigns.map((c) => ({
          id: c.id,
          entity: "campaigns" as const,
          title: c.name,
          subtitle: `Channel: ${c.channel}`,
          status: c.status,
          workspaceName: workspaceLabel(wsNames, c.workspace_id),
          adminRoute: "/admin/marketing",
        })),
        ...automations.map((a) => ({
          id: a.id,
          entity: "automations" as const,
          title: a.name,
          subtitle: a.trigger_type ? `Trigger: ${a.trigger_type}` : null,
          status: a.status,
          workspaceName: workspaceLabel(wsNames, a.workspace_id),
          adminRoute: "/admin/automation",
        })),
        ...chatbots.map((b) => ({
          id: b.id,
          entity: "chatbots" as const,
          title: b.name,
          subtitle: "AI Chatbot",
          status: b.status,
          workspaceName: workspaceLabel(wsNames, b.workspace_id),
          adminRoute: "/admin/automation",
        })),
        ...projects.map((p) => ({
          id: p.id,
          entity: "projects" as const,
          title: p.name,
          subtitle: "Project Management",
          status: p.status,
          workspaceName: workspaceLabel(wsNames, p.workspace_id),
          adminRoute: "/admin/projects",
        })),
        ...apiKeys.map((k) => ({
          id: k.id,
          entity: "api_keys" as const,
          title: k.name,
          subtitle: `Prefix: ${k.prefix}...`,
          status: k.revoked_at ? "revoked" : "active",
          workspaceName: null,
          adminRoute: "/admin/developer",
        })),
      ];

      return { hits, notices };
    },
  );

export const getSearchGovernanceOverview = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<SearchGovernanceOverview> => {
    const admin = await requireAdminRead(context.supabase, context.userId);
    const tableNotices: string[] = [];

    const [historyRows, savedRows] = await Promise.all([
      safeAdminQuery<{
        id: string;
        query: string;
        scope: string | null;
        result_count: number | null;
        created_at: string;
      }>(
        "search_history",
        () =>
          admin
            .from("search_history")
            .select("id, query, scope, result_count, created_at")
            .order("created_at", { ascending: false })
            .limit(1000),
        tableNotices,
      ),
      safeAdminQuery<{
        id: string;
        name: string;
        query: string;
        scope: string | null;
        workspace_id: string;
        is_pinned: boolean;
        is_shared: boolean;
        last_used_at: string | null;
        created_at: string;
      }>(
        "saved_searches",
        () =>
          admin
            .from("saved_searches")
            .select(
              "id, name, query, scope, workspace_id, is_pinned, is_shared, last_used_at, created_at",
            )
            .order("created_at", { ascending: false })
            .limit(300),
        tableNotices,
      ),
    ]);

    const wsMap = await resolveWorkspaceNameMap(
      admin,
      savedRows.map((r) => r.workspace_id),
      tableNotices,
    );

    const termMap = new Map<string, SearchTermStat>();
    let zeroResultEvents = 0;
    for (const row of historyRows) {
      const normalized = (row.query ?? "").trim().toLowerCase();
      if (!normalized) continue;
      const isZero = Number(row.result_count ?? 0) === 0;
      if (isZero) zeroResultEvents += 1;
      let stat = termMap.get(normalized);
      if (!stat) {
        stat = {
          term: row.query.trim(),
          count: 0,
          zeroResults: 0,
          lastSearchedAt: row.created_at,
          scopes: [],
        };
        termMap.set(normalized, stat);
      }
      stat.count += 1;
      if (isZero) stat.zeroResults += 1;
      if (row.scope && !stat.scopes.includes(row.scope)) stat.scopes.push(row.scope);
    }

    const allStats = Array.from(termMap.values());
    const topTerms = [...allStats].sort((a, b) => b.count - a.count).slice(0, 60);
    const zeroResultTerms = allStats
      .filter((s) => s.zeroResults > 0)
      .sort((a, b) => b.zeroResults - a.zeroResults)
      .slice(0, 60);

    const savedSearches: SavedSearchAdminRow[] = savedRows.map((r) => ({
      id: r.id,
      name: r.name,
      query: r.query,
      scope: r.scope,
      workspaceId: r.workspace_id,
      workspaceName: workspaceLabel(wsMap, r.workspace_id),
      isPinned: Boolean(r.is_pinned),
      isShared: Boolean(r.is_shared),
      lastUsedAt: r.last_used_at,
      createdAt: r.created_at,
    }));

    return {
      kpis: {
        totalHistoryEvents: historyRows.length,
        uniqueTerms: allStats.length,
        zeroResultEvents,
        savedSearchesCount: savedSearches.length,
        pinnedCount: savedSearches.filter((s) => s.isPinned).length,
        sharedCount: savedSearches.filter((s) => s.isShared).length,
      },
      topTerms,
      zeroResultTerms,
      savedSearches,
      tableNotices,
    };
  });

export const mutateSavedSearchAdmin = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((v: unknown) =>
    z
      .object({
        id: z.string().uuid(),
        action: z.enum(["pin", "unpin", "unshare", "delete"]),
      })
      .parse(v),
  )
  .handler(async ({ data, context }) => {
    const admin = await requireAdminWrite(context.supabase, context.userId);
    if (data.action === "delete") {
      const { error } = await admin.from("saved_searches").delete().eq("id", data.id);
      if (error) throw new Error(error.message);
      return { ok: true };
    }
    const patch =
      data.action === "pin"
        ? { is_pinned: true }
        : data.action === "unpin"
          ? { is_pinned: false }
          : { is_shared: false };
    const { error } = await admin
      .from("saved_searches")
      .update({ ...patch, updated_at: new Date().toISOString() })
      .eq("id", data.id);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

export const purgeSearchHistoryAdmin = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((v: unknown) => z.object({ olderThanDays: z.number().int().min(1).max(365) }).parse(v))
  .handler(async ({ data, context }) => {
    const admin = await requireAdminWrite(context.supabase, context.userId);
    const cutoff = new Date(Date.now() - data.olderThanDays * 86_400_000).toISOString();
    const { data: deleted, error } = await admin
      .from("search_history")
      .delete()
      .lt("created_at", cutoff)
      .select("id");
    if (error) throw new Error(error.message);
    return { removed: (deleted ?? []).length };
  });
