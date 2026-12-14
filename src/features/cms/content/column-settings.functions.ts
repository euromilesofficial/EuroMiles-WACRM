/**
 * Customizable list-view columns, per user per page. Ports ElmapiCMS's
 * ColumnSetting (ELMAPICMS_FULL_CATALOG.md §2) — a personal UI preference,
 * not workspace-shared content, so cms_column_settings scopes rows to the
 * owning user only.
 */
import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { z } from "zod";

/* eslint-disable @typescript-eslint/no-explicit-any */
type Any = any;

const getColumnSettingsSchema = z.object({ page: z.string().min(1).max(200) });

export const getColumnSettings = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .validator((v) => getColumnSettingsSchema.parse(v))
  .handler(async ({ data, context }) => {
    const supabase = context.supabase as Any;
    const { data: row, error } = await supabase
      .from("cms_column_settings")
      .select("settings")
      .eq("user_id", context.userId)
      .eq("page", data.page)
      .maybeSingle();
    if (error) throw error;
    return (row?.settings as { columns?: string[] } | undefined) ?? { columns: null };
  });

const saveColumnSettingsSchema = z.object({
  page: z.string().min(1).max(200),
  columns: z.array(z.string().max(100)).max(50),
});

export const saveColumnSettings = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((v) => saveColumnSettingsSchema.parse(v))
  .handler(async ({ data, context }) => {
    const supabase = context.supabase as Any;
    const { error } = await supabase
      .from("cms_column_settings")
      .upsert(
        { user_id: context.userId, page: data.page, settings: { columns: data.columns }, updated_at: new Date().toISOString() },
        { onConflict: "user_id,page" },
      );
    if (error) throw error;
    return { ok: true };
  });
