/**
 * Workspace-level behaviour for resumed workflow runs.
 *
 * Pure and dependency-free so both the webhook (server) and the settings UI
 * (client) can import it, and so the decision can be unit-tested without a
 * database.
 *
 * The setting lives in `workspaces.preferences` under
 * `automation_resume_suppresses_chatbot`, alongside the other workspace
 * preferences. Reading it never throws and always falls back to the documented
 * default.
 */

/** `workspaces.preferences` key. */
export const CHATBOT_SUPPRESSION_PREF_KEY = "automation_resume_suppresses_chatbot";

/**
 * Default when the workspace has not chosen: a reply that resumes a parked
 * workflow **suppresses** the chatbot for that turn.
 *
 * Rationale: a parked `ask_question` / `wait_for_reply` node is itself the
 * thing answering the customer. Letting the chatbot answer as well sent two
 * different replies to one message. Workspaces that deliberately run the
 * chatbot *alongside* automations can turn this off.
 */
export const CHATBOT_SUPPRESSION_DEFAULT = true;

/**
 * Reads the preference out of a raw `workspaces.preferences` value.
 * Anything unrecognised (missing, null, a string, a JSON blob with the wrong
 * type) resolves to the default rather than throwing.
 */
export function parseResumeSuppressesChatbot(preferences: unknown): boolean {
  if (!preferences || typeof preferences !== "object" || Array.isArray(preferences)) {
    return CHATBOT_SUPPRESSION_DEFAULT;
  }
  const value = (preferences as Record<string, unknown>)[CHATBOT_SUPPRESSION_PREF_KEY];
  if (typeof value === "boolean") return value;
  return CHATBOT_SUPPRESSION_DEFAULT;
}

/**
 * Whether the chatbot should be skipped for an inbound message.
 * Only a message that actually resumed a parked run is ever suppressed, and
 * only when the workspace has left the default in place.
 */
export function shouldSkipChatbotAfterResume(resumed: boolean, suppressesChatbot: boolean): boolean {
  return resumed && suppressesChatbot;
}
