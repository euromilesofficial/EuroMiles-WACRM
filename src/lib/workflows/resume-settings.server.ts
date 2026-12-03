/**
 * Server-side read of the workspace setting that decides whether a resumed
 * workflow suppresses the chatbot for that turn.
 *
 * Server-only: needs a Supabase client. The decision logic itself lives in
 * `resume-settings.ts` so it stays testable without a database.
 */
import { sbAny } from "@/lib/supabase/untyped";
import type { SupabaseLike } from "./engine.server";
import { CHATBOT_SUPPRESSION_DEFAULT, parseResumeSuppressesChatbot } from "./resume-settings";

/**
 * Resolves `workspaces.preferences.automation_resume_suppresses_chatbot`.
 *
 * Any failure (missing row, RLS surprise, malformed JSON) resolves to the
 * documented default instead of breaking message ingestion.
 */
export async function workspaceSuppressesChatbotOnResume(
  supabase: SupabaseLike,
  workspaceId: string,
): Promise<boolean> {
  if (!workspaceId) return CHATBOT_SUPPRESSION_DEFAULT;
  try {
    const { data, error } = await sbAny(supabase)
      .from("workspaces")
      .select("preferences")
      .eq("id", workspaceId)
      .maybeSingle();
    if (error) return CHATBOT_SUPPRESSION_DEFAULT;
    return parseResumeSuppressesChatbot((data as { preferences?: unknown } | null)?.preferences);
  } catch {
    return CHATBOT_SUPPRESSION_DEFAULT;
  }
}
