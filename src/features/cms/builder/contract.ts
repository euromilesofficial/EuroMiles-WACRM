/**
 * AI builder contract — shared constants between the agent loop
 * (ai-agent/agent.ts), the SSE route, and the client.
 * Ports app/Services/PageBuilderAi/PageBuilderAiContract.php (Mailpurse).
 * See MAILPURSE_CMS_CATALOG.md §2.1 for the source-side behavior this
 * mirrors exactly (tool names, event names, guardrails).
 */

export const BUILDER_OPERATIONS = ["page", "section", "iteration"] as const;
export type BuilderOperation = (typeof BUILDER_OPERATIONS)[number];

export const AGENT_TURN_ACTIONS = ["think", "tool_call", "finalize", "ask_clarification"] as const;
export type AgentTurnAction = (typeof AGENT_TURN_ACTIONS)[number];

export const TOOL_NAMES = [
  "find_element",
  "create_section",
  "create_page",
  "update_section",
  "insert_column",
  "update_column",
  "remove_column",
  "insert_element",
  "update_element",
  "remove_element",
  "get_style_presets",
  "ask_clarification",
  "finalize",
] as const;
export type ToolName = (typeof TOOL_NAMES)[number];

export const SSE_EVENT_NAMES = [
  "agent.start",
  "think",
  "narrate",
  "plan",
  "tool_call",
  "tool_result",
  "section_ready",
  "page_ready",
  "clarification",
  "done",
  "error",
] as const;
export type SseEventName = (typeof SSE_EVENT_NAMES)[number];

export const MAX_AGENT_ROUNDS = 30;
export const MAX_CONSECUTIVE_THINK = 8;
export const MAX_TOKENS_PER_ROUND = 6000;
export const MIN_PAGE_SECTIONS = 3;
export const MAX_FINALIZE_NUDGES = 2;
export const PROTOCOL_VERSION = 2;

export const TOOL_STEP_LABELS: Record<ToolName, string> = {
  find_element: "Finding best matching elements",
  create_section: "Building section…",
  create_page: "Assembling the page…",
  update_section: "Updating section…",
  insert_column: "Adding a column…",
  update_column: "Updating column…",
  remove_column: "Removing column…",
  insert_element: "Adding an element…",
  update_element: "Updating element…",
  remove_element: "Removing an element…",
  get_style_presets: "Loading style presets…",
  ask_clarification: "Asking a clarifying question…",
  finalize: "Finishing up…",
};

export interface SseEvent {
  event: SseEventName;
  data: Record<string, unknown>;
}

export function formatSseEvent(event: SseEvent): string {
  return `data: ${JSON.stringify(event)}\n\n`;
}
