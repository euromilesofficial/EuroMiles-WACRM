/**
 * Super Admin — Customization, White-Label, Custom Fields & Themes Governance.
 *
 * Cross-tenant control plane for `white_label_configs` (custom domain verification,
 * emergency reset of unsafe custom CSS/JS), `custom_field_definitions`, `themes`,
 * and `crm_tags`.
 */
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import {
  requireAdminRead,
  requireAdminWrite,
  resolveWorkspaceNameMap,
  safeAdminQuery,
  workspaceLabel,
} from "./server/operations-shared.server";

export interface WhiteLabelAdminItem {
  id: string;
  workspaceId: string;
  workspaceName: string;
  brandName: string | null;
  customDomain: string | null;
  customDomainVerified: boolean;
  primaryColor: string | null;
  hasCustomCss: boolean;
  hasCustomJs: boolean;
  isActive: boolean;
  removePlatformBranding: boolean;
  updatedAt: string;
}

export interface CustomFieldAdminItem {
  id: string;
  workspaceId: string;
  workspaceName: string;
  entityType: string;
  key: string;
  label: string;
  fieldType: string;
  isRequired: boolean;
  isVisible: boolean;
  updatedAt: string;
}

export interface ThemeGovernanceItem {
  id: string;
  name: string;
  slug: string | null;
  publisherName: string | null;
  status: string;
  isPublic: boolean;
  isVerified: boolean;
  isFeatured: boolean;
  installCount: number;
  updatedAt: string;
}

export interface CustomizationAdminOverview {
  kpis: {
    whiteLabelCount: number;
    verifiedDomains: number;
    customCodeConfigs: number;
    customFieldsTotal: number;
    visibleFields: number;
    themesTotal: number;
    verifiedThemes: number;
    crmTagsTotal: number;
  };
  whiteLabels: WhiteLabelAdminItem[];
  customFields: CustomFieldAdminItem[];
  themes: ThemeGovernanceItem[];
  tableNotices: string[];
}

export const getCustomizationAdminOverview = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<CustomizationAdminOverview> => {
    const admin = await requireAdminRead(context.supabase, context.userId);
    const tableNotices: string[] = [];

    const [wlRows, fieldRows, themeRows, tagsRes] = await Promise.all([
      safeAdminQuery<{
        id: string;
        workspace_id: string;
        brand_name: string | null;
        custom_domain: string | null;
        custom_domain_verified: boolean | null;
        primary_color: string | null;
        custom_css: string | null;
        custom_js: string | null;
        is_active: boolean | null;
        remove_lovable_branding: boolean | null;
        updated_at: string;
      }>(
        "white_label_configs",
        () =>
          admin
            .from("white_label_configs")
            .select(
              "id, workspace_id, brand_name, custom_domain, custom_domain_verified, primary_color, custom_css, custom_js, is_active, remove_lovable_branding, updated_at",
            )
            .order("updated_at", { ascending: false })
            .limit(200),
        tableNotices,
      ),
      safeAdminQuery<{
        id: string;
        workspace_id: string;
        entity_type: string;
        key: string;
        label: string;
        field_type: string;
        is_required: boolean | null;
        is_visible: boolean | null;
        updated_at: string;
      }>(
        "custom_field_definitions",
        () =>
          admin
            .from("custom_field_definitions")
            .select(
              "id, workspace_id, entity_type, key, label, field_type, is_required, is_visible, updated_at",
            )
            .is("deleted_at", null)
            .order("updated_at", { ascending: false })
            .limit(250),
        tableNotices,
      ),
      safeAdminQuery<{
        id: string;
        name: string;
        slug: string | null;
        publisher_name: string | null;
        status: string;
        is_public: boolean | null;
        is_verified: boolean | null;
        is_featured: boolean | null;
        install_count: number | null;
        updated_at: string;
      }>(
        "themes",
        () =>
          admin
            .from("themes")
            .select(
              "id, name, slug, publisher_name, status, is_public, is_verified, is_featured, install_count, updated_at",
            )
            .order("install_count", { ascending: false })
            .limit(200),
        tableNotices,
      ),
      admin.from("crm_tags").select("id", { count: "exact", head: true }).is("deleted_at", null),
    ]);

    const wsMap = await resolveWorkspaceNameMap(
      admin,
      [...wlRows.map((w) => w.workspace_id), ...fieldRows.map((f) => f.workspace_id)],
      tableNotices,
    );

    const whiteLabels: WhiteLabelAdminItem[] = wlRows.map((w) => ({
      id: w.id,
      workspaceId: w.workspace_id,
      workspaceName: workspaceLabel(wsMap, w.workspace_id),
      brandName: w.brand_name,
      customDomain: w.custom_domain,
      customDomainVerified: Boolean(w.custom_domain_verified),
      primaryColor: w.primary_color,
      hasCustomCss: Boolean(w.custom_css?.trim()),
      hasCustomJs: Boolean(w.custom_js?.trim()),
      isActive: w.is_active !== false,
      removePlatformBranding: Boolean(w.remove_lovable_branding),
      updatedAt: w.updated_at,
    }));

    const customFields: CustomFieldAdminItem[] = fieldRows.map((f) => ({
      id: f.id,
      workspaceId: f.workspace_id,
      workspaceName: workspaceLabel(wsMap, f.workspace_id),
      entityType: f.entity_type,
      key: f.key,
      label: f.label,
      fieldType: f.field_type,
      isRequired: Boolean(f.is_required),
      isVisible: f.is_visible !== false,
      updatedAt: f.updated_at,
    }));

    const themes: ThemeGovernanceItem[] = themeRows.map((t) => ({
      id: t.id,
      name: t.name,
      slug: t.slug,
      publisherName: t.publisher_name,
      status: t.status,
      isPublic: Boolean(t.is_public),
      isVerified: Boolean(t.is_verified),
      isFeatured: Boolean(t.is_featured),
      installCount: Number(t.install_count ?? 0),
      updatedAt: t.updated_at,
    }));

    return {
      kpis: {
        whiteLabelCount: whiteLabels.length,
        verifiedDomains: whiteLabels.filter((w) => w.customDomain && w.customDomainVerified).length,
        customCodeConfigs: whiteLabels.filter((w) => w.hasCustomCss || w.hasCustomJs).length,
        customFieldsTotal: customFields.length,
        visibleFields: customFields.filter((f) => f.isVisible).length,
        themesTotal: themes.length,
        verifiedThemes: themes.filter((t) => t.isVerified).length,
        crmTagsTotal: tagsRes.count ?? 0,
      },
      whiteLabels,
      customFields,
      themes,
      tableNotices,
    };
  });

export const mutateCustomizationAdmin = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((v: unknown) =>
    z
      .object({
        entity: z.enum(["white_label", "custom_field", "theme"]),
        id: z.string().uuid(),
        action: z.string().min(1).max(40),
      })
      .parse(v),
  )
  .handler(async ({ data, context }) => {
    const admin = await requireAdminWrite(context.supabase, context.userId);
    const now = new Date().toISOString();

    if (data.entity === "white_label") {
      const patch =
        data.action === "verify_domain"
          ? { custom_domain_verified: true }
          : data.action === "unverify_domain"
            ? { custom_domain_verified: false }
            : data.action === "clear_custom_code"
              ? { custom_css: null, custom_js: null }
              : data.action === "activate"
                ? { is_active: true }
                : { is_active: false };
      const { error } = await admin
        .from("white_label_configs")
        .update({ ...patch, updated_at: now })
        .eq("id", data.id);
      if (error) throw new Error(error.message);
      return { ok: true };
    }

    if (data.entity === "custom_field") {
      const patch =
        data.action === "hide"
          ? { is_visible: false }
          : data.action === "show"
            ? { is_visible: true }
            : { deleted_at: now };
      const { error } = await admin
        .from("custom_field_definitions")
        .update({ ...patch, updated_at: now })
        .eq("id", data.id);
      if (error) throw new Error(error.message);
      return { ok: true };
    }

    // theme
    const patch =
      data.action === "verify"
        ? { is_verified: true, status: "approved", moderated_at: now, moderated_by: context.userId }
        : data.action === "unverify"
          ? { is_verified: false }
          : data.action === "feature"
            ? { is_featured: true }
            : data.action === "unfeature"
              ? { is_featured: false }
              : data.action === "public"
                ? { is_public: true }
                : { is_public: false };
    const { error } = await admin
      .from("themes")
      .update({ ...patch, updated_at: now })
      .eq("id", data.id);
    if (error) throw new Error(error.message);
    return { ok: true };
  });
