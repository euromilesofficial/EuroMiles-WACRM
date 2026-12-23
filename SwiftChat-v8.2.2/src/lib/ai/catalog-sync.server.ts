import { sbAny } from "@/lib/supabase/untyped";
import { appChatModelDetails, appChatModelIds } from "./model-kind";
import { invalidateAIConfigCache } from "./complete.functions";

type ExistingModelRow = {
  id: string;
  model_id: string;
  display_name?: string | null;
  enabled?: boolean;
  is_default?: boolean;
  sort_order?: number | null;
};

/**
 * Ensures managed OpenAI/Gemini provider rows in `ai_models` match the current
 * `APP_CHAT_MODELS` catalog (removing retired model rows and upserting missing
 * current models). Returns `true` if any database write occurred.
 */
export async function syncManagedProviderModels(
  providerId: string,
  kind: string,
  preloadedRows?: ExistingModelRow[],
): Promise<boolean> {
  const allowed = appChatModelIds(kind);
  if (!allowed || allowed.length === 0) return false;

  const { supabaseAdmin } = await import("@/lib/demo/admin-write-guard.server");
  const adminDb = sbAny(supabaseAdmin);

  let rows = preloadedRows;
  if (!rows) {
    const { data } = await adminDb
      .from("ai_models")
      .select("id, model_id, display_name, enabled, is_default, sort_order")
      .eq("provider_id", providerId);
    rows = (data ?? []) as ExistingModelRow[];
  }

  // Respect existing model rows (including live-synced or admin-configured models);
  // only auto-seed the curated default catalog when a provider has no models yet.
  if (rows.length > 0) return false;

  const allowedSet = new Set(allowed);
  const staleIds = rows.filter((row) => !allowedSet.has(row.model_id)).map((row) => row.id);
  const byId = new Map(rows.map((row) => [row.model_id, row]));
  const existingDefault = rows.find(
    (row) => row.is_default && row.enabled !== false && allowedSet.has(row.model_id),
  )?.model_id;
  const defaultModel = existingDefault ?? allowed[0]!;

  const needsUpsert = allowed.some((modelId, index) => {
    const row = byId.get(modelId);
    if (!row) return true;
    const expectedName = appChatModelDetails(modelId);
    const label = expectedName ? `${expectedName.label} · ${expectedName.tier}` : modelId;
    return (
      row.display_name !== label ||
      row.enabled === false ||
      Boolean(row.is_default) !== (modelId === defaultModel) ||
      row.sort_order !== index * 10
    );
  });

  if (staleIds.length === 0 && !needsUpsert) return false;

  if (staleIds.length > 0) {
    const { error } = await adminDb.from("ai_models").delete().in("id", staleIds);
    if (error) throw new Error(error.message);
  }

  if (needsUpsert) {
    const upsertRows = allowed.map((modelId, index) => {
      const details = appChatModelDetails(modelId);
      return {
        provider_id: providerId,
        model_id: modelId,
        display_name: details ? `${details.label} · ${details.tier}` : modelId,
        capabilities: { chat: true },
        input_cost_per_1k: details?.inputCostPer1k ?? 0,
        output_cost_per_1k: details?.outputCostPer1k ?? 0,
        enabled: true,
        is_default: modelId === defaultModel,
        sort_order: index * 10,
      };
    });
    const { error } = await adminDb
      .from("ai_models")
      .upsert(upsertRows, { onConflict: "provider_id,model_id" });
    if (error) throw new Error(error.message);
  }

  invalidateAIConfigCache();
  return true;
}
