/**
 * Site-wide design tokens — wires reference/design-system.ts (zero callers
 * before this) to a real, workspace-scoped table (cms_design_tokens, see
 * migration 00000000000008 for why a dedicated table instead of the
 * shared `settings` table).
 */
import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { z } from "zod";
import { DEFAULT_DESIGN_TOKENS, type CmsDesignTokens } from "../reference/design-system";

/* eslint-disable @typescript-eslint/no-explicit-any */
type Any = any;

export const getDesignTokens = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .validator((v) => z.object({ workspaceId: z.string().uuid() }).parse(v))
  .handler(async ({ data, context }): Promise<CmsDesignTokens> => {
    const supabase = context.supabase as Any;
    const { data: row, error } = await supabase.from("cms_design_tokens").select("tokens").eq("workspace_id", data.workspaceId).maybeSingle();
    if (error) throw error;
    return (row?.tokens as CmsDesignTokens) ?? DEFAULT_DESIGN_TOKENS;
  });

const tokensSchema = z.object({
  colors: z.object({
    primary: z.string(),
    accent: z.string(),
    neutral: z.string(),
    success: z.string().optional(),
    warning: z.string().optional(),
    danger: z.string().optional(),
    info: z.string().optional(),
  }),
  typography: z.object({
    headingFont: z.string(),
    bodyFont: z.string(),
    scale: z.object({ h1: z.string(), h2: z.string(), h3: z.string(), body: z.string(), small: z.string() }),
  }),
  spacing: z.object({ unit: z.number() }),
  radius: z.object({ default: z.enum(["none", "sm", "md", "lg", "full"]) }),
});

export const saveDesignTokens = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((v) => z.object({ workspaceId: z.string().uuid(), tokens: tokensSchema }).parse(v))
  .handler(async ({ data, context }) => {
    const supabase = context.supabase as Any;
    const { data: row, error } = await supabase
      .from("cms_design_tokens")
      .upsert({ workspace_id: data.workspaceId, tokens: data.tokens, updated_at: new Date().toISOString() })
      .select()
      .single();
    if (error) throw error;
    return row;
  });

/** Builds the :root CSS custom-property block applied site-wide — radius/colors/fonts. */
export function tokensToCssVariables(tokens: CmsDesignTokens): string {
  const radiusMap: Record<CmsDesignTokens["radius"]["default"], string> = { none: "0px", sm: "4px", md: "8px", lg: "16px", full: "9999px" };
  return `:root {
  --cms-color-primary: ${tokens.colors.primary};
  --cms-color-accent: ${tokens.colors.accent};
  --cms-color-neutral: ${tokens.colors.neutral};
  --cms-font-heading: '${tokens.typography.headingFont}', sans-serif;
  --cms-font-body: '${tokens.typography.bodyFont}', sans-serif;
  --cms-spacing-unit: ${tokens.spacing.unit}px;
  --cms-radius: ${radiusMap[tokens.radius.default]};
}`;
}
