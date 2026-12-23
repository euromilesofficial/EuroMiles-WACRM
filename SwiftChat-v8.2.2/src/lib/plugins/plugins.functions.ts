/**
 * Plugin marketplace — server functions.
 * Public reads (catalog) use a publishable-key client; per-workspace
 * reads/installs go through requireSupabaseAuth and RLS.
 */
import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { createClient } from "@supabase/supabase-js";
import { z } from "zod";
import { sanitizeSearchTerm } from "@/lib/api/postgrest-filters";
import { sbAny } from "@/lib/supabase/untyped";

function publicClient() {
  const key = process.env.SUPABASE_PUBLISHABLE_KEY!;
  return createClient(process.env.SUPABASE_URL!, key, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: {
      fetch: (input: any, init: any) => {
        const h = new Headers(init?.headers);
        if (key.startsWith("sb_") && h.get("Authorization") === `Bearer ${key}`)
          h.delete("Authorization");
        h.set("apikey", key);
        return fetch(input, { ...init, headers: h });
      },
    },
  });
}

async function activeWorkspaceId(supabase: any, userId: string): Promise<string> {
  const { data } = await supabase
    .from("workspace_members")
    .select("workspace_id")
    .eq("user_id", userId)
    .order("created_at", { ascending: true })
    .limit(1)
    .maybeSingle();
  if (!data?.workspace_id) throw new Error("No workspace for user");
  return data.workspace_id as string;
}

/** Public catalog listing — filters, sort, categories. */
export const listPluginCatalog = createServerFn({ method: "GET" })
  .validator(
    (
      input:
        | { category?: string; search?: string; sort?: "top" | "new" | "rated"; limit?: number }
        | undefined,
    ) =>
      z
        .object({
          category: z.string().optional(),
          search: z.string().optional(),
          sort: z.enum(["top", "new", "rated"]).optional(),
          limit: z.number().int().min(1).max(100).optional(),
        })
        .parse(input ?? {}),
  )
  .handler(async ({ data }) => {
    const client = publicClient();
    let q = sbAny(client)
      .from("plugins")
      .select("*")
      .eq("is_public", true)
      .eq("status", "published");
    if (data.category) q = q.eq("category", data.category);
    if (data.search) q = q.ilike("name", `%${sanitizeSearchTerm(data.search)}%`);
    if (data.sort === "new") q = q.order("created_at", { ascending: false });
    else if (data.sort === "rated") q = q.order("rating_avg", { ascending: false });
    else
      q = q.order("is_featured", { ascending: false }).order("install_count", { ascending: false });
    const { data: rows, error } = await q.limit(data.limit ?? 60);
    if (error) throw error;
    return { plugins: rows ?? [] };
  });

export const getPluginBySlug = createServerFn({ method: "GET" })
  .validator((input: { slug: string }) => z.object({ slug: z.string().min(1) }).parse(input))
  .handler(async ({ data }) => {
    const client = publicClient();
    const [{ data: plugin }, { data: versions }, { data: reviews }] = await Promise.all([
      sbAny(client).from("plugins").select("*").eq("slug", data.slug).maybeSingle(),
      sbAny(client)
        .from("plugin_versions")
        .select("*")
        .eq(
          "plugin_id",
          (await sbAny(client).from("plugins").select("id").eq("slug", data.slug).maybeSingle())
            .data?.id ?? "00000000-0000-0000-0000-000000000000",
        )
        .order("published_at", { ascending: false })
        .limit(20),
      sbAny(client)
        .from("plugin_reviews")
        .select("*")
        .eq(
          "plugin_id",
          (await sbAny(client).from("plugins").select("id").eq("slug", data.slug).maybeSingle())
            .data?.id ?? "00000000-0000-0000-0000-000000000000",
        )
        .order("created_at", { ascending: false })
        .limit(20),
    ]);
    if (!plugin) throw new Error("Plugin not found");
    return { plugin, versions: versions ?? [], reviews: reviews ?? [] };
  });

type ConflictManifest = { conflicts?: string[]; provides?: string[] } | null;

/**
 * Refuses an install that clashes with a plugin already active in the
 * workspace. A release declares clashes in its manifest:
 *   conflicts: ["other-plugin-slug"]  — never run together
 *   provides:  ["live-chat"]          — one plugin per capability
 * Both directions are checked, so either plugin can declare the clash.
 */
async function assertNoPluginConflict(
  supabase: any,
  workspaceId: string,
  pluginId: string,
  manifest: unknown,
) {
  const [{ data: self }, { data: others, error }] = await Promise.all([
    supabase.from("plugins").select("slug").eq("id", pluginId).maybeSingle(),
    supabase
      .from("plugin_installations")
      .select(
        "plugin_id, plugins(slug, name), plugin_versions!plugin_installations_version_id_fkey(manifest)",
      )
      .eq("workspace_id", workspaceId)
      .eq("status", "active")
      .neq("plugin_id", pluginId),
  ]);
  if (error) throw error;
  const mine = (manifest ?? {}) as ConflictManifest;
  const myConflicts = new Set(mine?.conflicts ?? []);
  const myProvides = new Set(mine?.provides ?? []);
  for (const row of (others ?? []) as Array<{
    plugins: { slug: string; name: string } | null;
    plugin_versions: { manifest: ConflictManifest } | null;
  }>) {
    const other = row.plugins;
    if (!other) continue;
    const theirs = row.plugin_versions?.manifest ?? {};
    const shared = (theirs?.provides ?? []).find((p) => myProvides.has(p));
    if (
      myConflicts.has(other.slug) ||
      (self?.slug && (theirs?.conflicts ?? []).includes(self.slug)) ||
      shared
    ) {
      throw new Error(
        shared
          ? `"${other.name}" already provides ${shared} in this workspace. Remove it in Plugin Management before installing this plugin.`
          : `This plugin cannot run together with "${other.name}". Remove "${other.name}" in Plugin Management first.`,
      );
    }
  }
}

/** Whether the caller's active workspace holds an active license for a plugin. */
export const hasPluginLicense = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .validator((input: { pluginId: string }) =>
    z.object({ pluginId: z.string().uuid() }).parse(input),
  )
  .handler(async ({ data, context }) => {
    const workspaceId = await activeWorkspaceId(context.supabase, context.userId);
    const { supabaseAdmin } = await import("@/lib/demo/admin-write-guard.server");
    const { data: licenses } = await sbAny(supabaseAdmin)
      .from("plugin_licenses")
      .select("expires_at")
      .eq("plugin_id", data.pluginId)
      .eq("customer_workspace_id", workspaceId)
      .eq("status", "active");
    return {
      licensed: (licenses ?? []).some(
        (l: { expires_at: string | null }) =>
          !l.expires_at || new Date(l.expires_at).getTime() > Date.now(),
      ),
    };
  });

/** Install a plugin into the caller's active workspace. */
export const installPlugin = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((input: { pluginId: string; versionId?: string; grantedPermissions?: string[] }) =>
    z
      .object({
        pluginId: z.string().uuid(),
        versionId: z.string().uuid().optional(),
        grantedPermissions: z.array(z.string()).optional(),
      })
      .parse(input),
  )
  .handler(async ({ data, context }) => {
    const workspaceId = await activeWorkspaceId(context.supabase, context.userId);
    const { data: plugin, error: pluginError } = await context.supabase
      .from("plugins")
      .select("id, status, is_public")
      .eq("id", data.pluginId)
      .maybeSingle();
    if (pluginError) throw pluginError;
    if (!plugin || plugin.status !== "published" || !plugin.is_public) {
      throw new Error("This plugin is not available for installation.");
    }

    let versionQuery = context.supabase
      .from("plugin_versions")
      .select("id, entry_url, permissions, manifest")
      .eq("plugin_id", data.pluginId)
      .eq("is_stable", true);
    versionQuery = data.versionId
      ? versionQuery.eq("id", data.versionId)
      : versionQuery.order("published_at", { ascending: false }).limit(1);
    const { data: version, error: versionError } = await versionQuery.maybeSingle();
    if (versionError) throw versionError;
    if (!version?.entry_url) {
      throw new Error(
        "This plugin has no installable release yet. Ask its publisher to publish one.",
      );
    }

    // Workspace membership was verified above. The service client reads the
    // license because another member may have purchased it for this workspace.
    const { supabaseAdmin } = await import("@/lib/demo/admin-write-guard.server");
    const { data: licenses, error: licenseError } = await sbAny(supabaseAdmin)
      .from("plugin_licenses")
      .select("id, expires_at")
      .eq("plugin_id", data.pluginId)
      .eq("customer_workspace_id", workspaceId)
      .eq("status", "active");
    if (licenseError) throw licenseError;
    const hasLicense = (licenses ?? []).some(
      (license: { expires_at: string | null }) =>
        !license.expires_at || new Date(license.expires_at).getTime() > Date.now(),
    );
    if (!hasLicense)
      throw new Error("Get a license for this workspace before installing this plugin.");

    await assertNoPluginConflict(context.supabase, workspaceId, data.pluginId, version.manifest);

    const allowed = new Set((version.permissions ?? []) as string[]);
    if ((data.grantedPermissions ?? []).some((permission) => !allowed.has(permission))) {
      throw new Error("The requested permissions are not part of this plugin release.");
    }
    const { data: row, error } = await context.supabase
      .from("plugin_installations")
      .upsert(
        {
          workspace_id: workspaceId,
          plugin_id: data.pluginId,
          version_id: version.id,
          installed_by: context.userId,
          status: "active",
          granted_permissions: data.grantedPermissions ?? [],
        },
        { onConflict: "workspace_id,plugin_id" },
      )
      .select("*")
      .single();
    if (error) throw error;
    return { installation: row };
  });

export const uninstallPlugin = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((input: { pluginId: string }) =>
    z.object({ pluginId: z.string().uuid() }).parse(input),
  )
  .handler(async ({ data, context }) => {
    const workspaceId = await activeWorkspaceId(context.supabase, context.userId);
    const { error } = await context.supabase
      .from("plugin_installations")
      .update({ status: "uninstalled" })
      .eq("workspace_id", workspaceId)
      .eq("plugin_id", data.pluginId);
    if (error) throw error;
    return { ok: true };
  });

export const listMyInstalledPlugins = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const workspaceId = await activeWorkspaceId(context.supabase, context.userId);
    const { data, error } = await context.supabase
      .from("plugin_installations")
      .select("*, plugins(*), plugin_versions!plugin_installations_version_id_fkey(*)")
      .eq("workspace_id", workspaceId)
      .neq("status", "uninstalled")
      .order("installed_at", { ascending: false });
    if (error) throw error;
    return { installations: data ?? [] };
  });

export interface PublisherPluginVersion {
  id: string;
  plugin_id: string;
  version: string;
  changelog: string | null;
  manifest: Record<string, unknown>;
  entry_url: string | null;
  permissions: string[];
  min_app_version: string | null;
  is_stable: boolean;
  published_at: string;
  created_at: string;
}

export interface PublisherPlugin {
  id: string;
  slug: string;
  name: string;
  tagline: string | null;
  description: string | null;
  category: string;
  tags: string[];
  icon_url: string | null;
  banner_url: string | null;
  homepage_url: string | null;
  repo_url: string | null;
  publisher_id: string;
  pricing_model: "free" | "one_time" | "subscription" | "freemium";
  price_cents: number;
  currency: string;
  is_public: boolean;
  is_verified: boolean;
  is_featured: boolean;
  install_count: number;
  rating_avg: number;
  rating_count: number;
  status: "draft" | "pending_review" | "published" | "rejected" | "archived";
  created_at: string;
  updated_at: string;
  plugin_versions?: PublisherPluginVersion[];
}

const optionalHttpsOrUrl = z
  .union([z.string().trim().url(), z.literal(""), z.null()])
  .optional()
  .transform((v) => (v ? v : null));

/** Publisher — my plugins */
export const listMyPlugins = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<{ plugins: PublisherPlugin[] }> => {
    const { data, error } = await context.supabase
      .from("plugins")
      .select("*, plugin_versions(*)")
      .eq("publisher_id", context.userId)
      .order("updated_at", { ascending: false });
    if (error) throw error;
    const plugins = ((data ?? []) as unknown as PublisherPlugin[]).map((plugin) => ({
      ...plugin,
      plugin_versions: [...(plugin.plugin_versions ?? [])].sort((a, b) =>
        (b.published_at || b.created_at).localeCompare(a.published_at || a.created_at),
      ),
    }));
    return { plugins };
  });

export const upsertMyPlugin = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((input: unknown) =>
    z
      .object({
        id: z.string().uuid().optional(),
        slug: z
          .string()
          .min(2)
          .max(80)
          .regex(/^[a-z0-9-]+$/),
        name: z.string().trim().min(2).max(120),
        tagline: z
          .string()
          .trim()
          .max(200)
          .optional()
          .nullable()
          .transform((v) => (v ? v : null)),
        description: z
          .string()
          .trim()
          .max(4000)
          .optional()
          .nullable()
          .transform((v) => (v ? v : null)),
        category: z.string().min(2).max(40).default("other"),
        tags: z.array(z.string()).default([]),
        icon_url: optionalHttpsOrUrl,
        banner_url: optionalHttpsOrUrl,
        homepage_url: optionalHttpsOrUrl,
        repo_url: optionalHttpsOrUrl,
        pricing_model: z.enum(["free", "one_time", "subscription", "freemium"]).default("free"),
        price_cents: z.number().int().min(0).default(0),
      })
      .parse(input),
  )
  .handler(async ({ data, context }) => {
    const { id, ...fields } = data;
    const normalizedPriceCents = fields.pricing_model === "free" ? 0 : fields.price_cents;

    if (id) {
      const { data: existing, error: fetchError } = await context.supabase
        .from("plugins")
        .select("id, publisher_id, status")
        .eq("id", id)
        .maybeSingle();
      if (fetchError) throw fetchError;
      if (!existing || existing.publisher_id !== context.userId) throw new Error("Forbidden");

      const updateFields = {
        ...(existing.status === "draft" ? { slug: fields.slug } : {}),
        name: fields.name,
        tagline: fields.tagline ?? null,
        description: fields.description ?? null,
        category: fields.category,
        tags: fields.tags,
        icon_url: fields.icon_url ?? null,
        banner_url: fields.banner_url ?? null,
        homepage_url: fields.homepage_url ?? null,
        repo_url: fields.repo_url ?? null,
        pricing_model: fields.pricing_model,
        price_cents: normalizedPriceCents,
      };
      const { data: updated, error } = await context.supabase
        .from("plugins")
        .update(updateFields)
        .eq("id", id)
        .eq("publisher_id", context.userId)
        .select("*")
        .single();
      if (error) throw error;
      return { plugin: updated };
    }

    const row = {
      ...fields,
      price_cents: normalizedPriceCents,
      publisher_id: context.userId,
      status: "draft",
      is_public: false,
    };
    const { data: saved, error } = await context.supabase
      .from("plugins")
      .insert(row)
      .select("*")
      .single();
    if (error) throw error;
    return { plugin: saved };
  });

export const deleteMyPlugin = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((input: { pluginId: string }) =>
    z.object({ pluginId: z.string().uuid() }).parse(input),
  )
  .handler(async ({ data, context }) => {
    const { data: existing, error: fetchError } = await context.supabase
      .from("plugins")
      .select("id, publisher_id, status, install_count")
      .eq("id", data.pluginId)
      .maybeSingle();
    if (fetchError) throw fetchError;
    if (!existing || existing.publisher_id !== context.userId) throw new Error("Forbidden");
    if (existing.status === "published" || (existing.install_count ?? 0) > 0) {
      throw new Error("Only unpublished plugins without active installs can be deleted.");
    }
    const { error } = await context.supabase
      .from("plugins")
      .delete()
      .eq("id", data.pluginId)
      .eq("publisher_id", context.userId);
    if (error) throw error;
    return { ok: true };
  });

export const publishPluginVersion = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((input: unknown) =>
    z
      .object({
        pluginId: z.string().uuid(),
        version: z.string().regex(/^\d+\.\d+\.\d+([+\-][\w.]+)?$/),
        changelog: z.string().max(4000).optional(),
        manifest: z.record(z.unknown()).default({}),
        entry_url: z
          .string()
          .url()
          .refine((url) => new URL(url).protocol === "https:", "Plugin code must use HTTPS"),
        permissions: z.array(z.string()).default([]),
        min_app_version: z.string().optional(),
        is_stable: z.boolean().default(true),
      })
      .parse(input),
  )
  .handler(async ({ data, context }) => {
    // Verify caller owns the plugin (RLS also enforces).
    const { data: plugin } = await context.supabase
      .from("plugins")
      .select("publisher_id, status")
      .eq("id", data.pluginId)
      .maybeSingle();
    if (!plugin || plugin.publisher_id !== context.userId) throw new Error("Forbidden");
    const { data: version, error } = await context.supabase
      .from("plugin_versions")
      .insert({
        plugin_id: data.pluginId,
        version: data.version,
        changelog: data.changelog,
        manifest: data.manifest as any,
        entry_url: data.entry_url,
        permissions: data.permissions,
        min_app_version: data.min_app_version,
        is_stable: data.is_stable,
      })
      .select("*")
      .maybeSingle();
    if (error) throw error;
    if (plugin.status !== "published") {
      const { data: queued, error: reviewError } = await context.supabase
        .from("plugins")
        .update({ status: "pending_review", is_public: false })
        .eq("id", data.pluginId)
        .eq("publisher_id", context.userId)
        .select("id")
        .maybeSingle();
      if (reviewError || !queued)
        throw reviewError ?? new Error("Could not submit plugin for review");
    }
    return { version };
  });

export const reviewPlugin = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((input: unknown) =>
    z
      .object({
        pluginId: z.string().uuid(),
        rating: z.number().int().min(1).max(5),
        title: z.string().max(120).optional(),
        body: z.string().max(2000).optional(),
      })
      .parse(input),
  )
  .handler(async ({ data, context }) => {
    const workspaceId = await activeWorkspaceId(context.supabase, context.userId).catch(() => null);
    const { error } = await context.supabase.from("plugin_reviews").upsert(
      {
        plugin_id: data.pluginId,
        reviewer_id: context.userId,
        workspace_id: workspaceId,
        rating: data.rating,
        title: data.title,
        body: data.body,
      },
      { onConflict: "plugin_id,reviewer_id" },
    );
    if (error) throw error;
    return { ok: true };
  });

/**
 * Slugs of the plugins actively installed in a workspace — the input to
 * plugin install gating (applyPluginGates). Members only.
 */
export const listInstalledPluginSlugs = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .validator((input: unknown) =>
    z.object({ workspaceId: z.string().uuid().nullable().optional() }).parse(input ?? {}),
  )
  .handler(async ({ data, context }) => {
    const workspaceId =
      data.workspaceId ?? (await activeWorkspaceId(context.supabase, context.userId));
    const { data: member } = await sbAny(context.supabase)
      .from("workspace_members")
      .select("workspace_id")
      .eq("workspace_id", workspaceId)
      .eq("user_id", context.userId)
      .maybeSingle();
    if (!member) throw new Error("You do not have access to this workspace");
    const { data: rows, error } = await sbAny(context.supabase)
      .from("plugin_installations")
      .select("plugins(slug)")
      .eq("workspace_id", workspaceId)
      .eq("status", "active");
    if (error) throw error;
    const slugs = ((rows ?? []) as Array<{ plugins: { slug?: string } | null }>)
      .map((r) => r.plugins?.slug)
      .filter((slug): slug is string => Boolean(slug));
    return { slugs };
  });
