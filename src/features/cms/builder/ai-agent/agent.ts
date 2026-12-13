/**
 * AI builder agent loop. Ports app/Services/PageBuilderAi/PageBuilderAiAgent.php
 * (Mailpurse, 1,091 lines) at v1 scope — see UNIFIED_BUILD_SPEC_V2.md §5 for
 * what's deliberately deferred (the legacy screenshot fallback's separate
 * agent implementation; porting only its intent-gate concept is left as a
 * follow-up, not done here). What IS real and working: the per-turn JSON
 * protocol, in-memory workspace mutation, plan tracking, and the
 * finalize-guard against thin single-section "pages".
 */

import { generateText } from "ai";
import { createDirectGeminiProvider } from "@/lib/ai-gateway.server";
import type { BuilderDocument, Section, BuilderMode } from "../schema";
import { validateSection, generateId, emptyDocument } from "../schema";
import {
  MAX_AGENT_ROUNDS,
  MAX_CONSECUTIVE_THINK,
  MIN_PAGE_SECTIONS,
  MAX_FINALIZE_NUDGES,
  TOOL_STEP_LABELS,
  type SseEvent,
  type ToolName,
  type BuilderOperation,
} from "../contract";
import { buildSystemPrompt, summarizeSections, findElement } from "./tools";
import { STYLE_PRESETS } from "../style-presets";

export interface AgentTurn {
  action: "think" | "tool_call" | "finalize" | "ask_clarification";
  narration?: string;
  tool?: ToolName;
  args?: Record<string, unknown>;
  plan?: Array<{ title: string; status: "pending" | "in_progress" | "done" }>;
  question?: string;
  summary?: string;
}

export interface RunAgentOptions {
  apiKey: string;
  model?: string;
  mode: BuilderMode;
  operation: BuilderOperation;
  prompt: string;
  currentDocument: BuilderDocument;
  onEvent: (event: SseEvent) => void;
}

export interface AgentResult {
  document: BuilderDocument;
  rounds: number;
  finalNarration?: string;
}

/** Extracts a JSON object from a model turn's raw text — handles bare JSON, ```json fenced blocks, and a simple trailing-comma repair. Mirrors extractJson() (Mailpurse). */
export function extractJson(raw: string): AgentTurn | null {
  const fenced = raw.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidate = (fenced ? fenced[1] : raw).trim();
  const repaired = candidate.replace(/,\s*([}\]])/g, "$1");
  try {
    return JSON.parse(repaired) as AgentTurn;
  } catch {
    const braceMatch = repaired.match(/\{[\s\S]*\}/);
    if (!braceMatch) return null;
    try {
      return JSON.parse(braceMatch[0]) as AgentTurn;
    } catch {
      return null;
    }
  }
}

function findSection(doc: BuilderDocument, sectionId: string): Section | undefined {
  return doc.sections.find((s) => s.id === sectionId);
}

/** Executes one tool call against the in-memory workspace document, validating + assigning ids before committing, mirroring the Mailpurse agent's per-mutation validate-then-commit step. */
function executeTool(doc: BuilderDocument, mode: BuilderMode, tool: ToolName, args: Record<string, unknown>): { doc: BuilderDocument; sectionReady?: Section } {
  switch (tool) {
    case "create_section": {
      const raw = (args.section ?? {}) as Section;
      const section = validateSection({ ...raw, id: raw.id || generateId("sec") }, mode);
      return { doc: { ...doc, sections: [...doc.sections, section] }, sectionReady: section };
    }
    case "create_page": {
      const rawSections = (args.sections ?? []) as Section[];
      const sections = rawSections.map((s) => validateSection({ ...s, id: s.id || generateId("sec") }, mode));
      return { doc: { ...doc, sections } };
    }
    case "update_section": {
      const sectionId = String(args.section_id ?? "");
      const raw = (args.section ?? {}) as Section;
      const updated = validateSection({ ...raw, id: sectionId }, mode);
      return {
        doc: { ...doc, sections: doc.sections.map((s) => (s.id === sectionId ? updated : s)) },
        sectionReady: updated,
      };
    }
    case "insert_column": {
      const sectionId = String(args.section_id ?? "");
      const section = findSection(doc, sectionId);
      if (!section) return { doc };
      const column = { ...(args.column as Section["columns"][number]), id: generateId("col") };
      const updated = validateSection({ ...section, columns: [...section.columns, column] }, mode);
      return { doc: { ...doc, sections: doc.sections.map((s) => (s.id === sectionId ? updated : s)) }, sectionReady: updated };
    }
    case "update_column": {
      const sectionId = String(args.section_id ?? "");
      const columnId = String(args.column_id ?? "");
      const section = findSection(doc, sectionId);
      if (!section) return { doc };
      const updated = validateSection(
        { ...section, columns: section.columns.map((c) => (c.id === columnId ? { ...(args.column as typeof c), id: columnId } : c)) },
        mode,
      );
      return { doc: { ...doc, sections: doc.sections.map((s) => (s.id === sectionId ? updated : s)) }, sectionReady: updated };
    }
    case "remove_column": {
      const sectionId = String(args.section_id ?? "");
      const columnId = String(args.column_id ?? "");
      const section = findSection(doc, sectionId);
      if (!section) return { doc };
      const updated = { ...section, columns: section.columns.filter((c) => c.id !== columnId) };
      return { doc: { ...doc, sections: doc.sections.map((s) => (s.id === sectionId ? updated : s)) }, sectionReady: updated };
    }
    case "insert_element": {
      const sectionId = String(args.section_id ?? "");
      const columnId = String(args.column_id ?? "");
      const section = findSection(doc, sectionId);
      if (!section) return { doc };
      const widget = { ...(args.widget as Section["columns"][number]["widgets"][number]), id: generateId("w") };
      const updated = validateSection(
        { ...section, columns: section.columns.map((c) => (c.id === columnId ? { ...c, widgets: [...c.widgets, widget] } : c)) },
        mode,
      );
      return { doc: { ...doc, sections: doc.sections.map((s) => (s.id === sectionId ? updated : s)) }, sectionReady: updated };
    }
    case "update_element": {
      const sectionId = String(args.section_id ?? "");
      const columnId = String(args.column_id ?? "");
      const widgetId = String(args.widget_id ?? "");
      const section = findSection(doc, sectionId);
      if (!section) return { doc };
      const updated = validateSection(
        {
          ...section,
          columns: section.columns.map((c) =>
            c.id === columnId
              ? { ...c, widgets: c.widgets.map((w) => (w.id === widgetId ? { ...(args.widget as typeof w), id: widgetId } : w)) }
              : c,
          ),
        },
        mode,
      );
      return { doc: { ...doc, sections: doc.sections.map((s) => (s.id === sectionId ? updated : s)) }, sectionReady: updated };
    }
    case "remove_element": {
      const sectionId = String(args.section_id ?? "");
      const columnId = String(args.column_id ?? "");
      const widgetId = String(args.widget_id ?? "");
      const section = findSection(doc, sectionId);
      if (!section) return { doc };
      const updated = {
        ...section,
        columns: section.columns.map((c) => (c.id === columnId ? { ...c, widgets: c.widgets.filter((w) => w.id !== widgetId) } : c)),
      };
      return { doc: { ...doc, sections: doc.sections.map((s) => (s.id === sectionId ? updated : s)) }, sectionReady: updated };
    }
    default:
      return { doc };
  }
}

function wantsFullBuild(prompt: string): boolean {
  return /\b(landing page|homepage|home page|full page|whole page|entire page|build me a site|website|full email|whole email|newsletter template)\b/i.test(prompt);
}

/** Runs the agent loop for one request, emitting SSE events as it goes. */
export async function runAgent(options: RunAgentOptions): Promise<AgentResult> {
  const { apiKey, model, mode, operation, prompt, onEvent } = options;
  let doc: BuilderDocument = options.currentDocument ?? emptyDocument();
  let plan: Array<{ title: string; status: "pending" | "in_progress" | "done" }> = [];
  let lastEmittedPlanJson = "";

  const gateway = createDirectGeminiProvider(apiKey);
  const languageModel = gateway(model ?? "gemini-2.5-flash");

  onEvent({ event: "agent.start", data: { operation, mode } });

  const requireFullBuild = operation === "page" && wantsFullBuild(prompt);
  let consecutiveThinks = 0;
  let finalizeNudges = 0;
  let round = 0;
  let finalNarration: string | undefined;

  const conversation: string[] = [
    `User request: ${prompt}\n\nCurrent document sections:\n${summarizeSections(doc.sections, doc.meta as { title?: string; description?: string })}`,
  ];

  while (round < MAX_AGENT_ROUNDS) {
    round += 1;
    const systemPrompt = buildSystemPrompt(mode);
    const { text } = await generateText({
      model: languageModel,
      system: systemPrompt,
      prompt: conversation.join("\n\n---\n\n"),
    });

    const turn = extractJson(text);
    if (!turn) {
      conversation.push("Your last reply was not valid JSON. Reply again with exactly one JSON object as instructed.");
      continue;
    }

    if (turn.plan) {
      const merged = turn.plan.map((item) => {
        const existing = plan.find((p) => p.title === item.title);
        return existing ? { ...existing, status: item.status } : item;
      });
      plan = merged;
      const planJson = JSON.stringify(plan);
      if (planJson !== lastEmittedPlanJson) {
        onEvent({ event: "plan", data: { plan } });
        lastEmittedPlanJson = planJson;
      }
    }

    if (turn.action === "think") {
      consecutiveThinks += 1;
      onEvent({ event: "think", data: { narration: turn.narration ?? "Thinking…" } });
      if (consecutiveThinks >= MAX_CONSECUTIVE_THINK) {
        conversation.push("You've thought for too many turns in a row — take a tool_call or finalize action now.");
      } else {
        conversation.push(`(acknowledged — continue)`);
      }
      continue;
    }
    consecutiveThinks = 0;

    if (turn.action === "ask_clarification") {
      onEvent({ event: "clarification", data: { question: turn.question ?? "Could you clarify what you'd like built?" } });
      return { document: doc, rounds: round, finalNarration: turn.question };
    }

    if (turn.action === "tool_call" && turn.tool) {
      onEvent({
        event: "tool_call",
        data: { tool: turn.tool, label: TOOL_STEP_LABELS[turn.tool], narration: turn.narration },
      });

      if (turn.tool === "get_style_presets") {
        onEvent({ event: "tool_result", data: { tool: turn.tool, presets: STYLE_PRESETS } });
        conversation.push(`Tool result for get_style_presets: ${JSON.stringify(STYLE_PRESETS)}`);
        continue;
      }
      if (turn.tool === "find_element") {
        const widgetType = String((turn.args ?? {}).widget_type ?? "");
        const result = findElement(widgetType);
        onEvent({ event: "tool_result", data: { tool: turn.tool, result } });
        conversation.push(`Tool result for find_element: ${result}`);
        continue;
      }

      const { doc: nextDoc, sectionReady } = executeTool(doc, mode, turn.tool, turn.args ?? {});
      doc = nextDoc;
      onEvent({ event: "tool_result", data: { tool: turn.tool, ok: true } });
      if (sectionReady) {
        onEvent({ event: "section_ready", data: { section: sectionReady } });
        const matchingPlanItem = plan.find((p) => p.title === sectionReady.name);
        if (matchingPlanItem) matchingPlanItem.status = "done";
      }
      conversation.push(
        `Tool ${turn.tool} executed. Current document sections:\n${summarizeSections(doc.sections, doc.meta as { title?: string; description?: string })}`,
      );
      continue;
    }

    if (turn.action === "finalize") {
      const pendingCount = plan.filter((p) => p.status !== "done").length;
      if (requireFullBuild && doc.sections.length < MIN_PAGE_SECTIONS && finalizeNudges < MAX_FINALIZE_NUDGES) {
        finalizeNudges += 1;
        conversation.push(
          `You are not done yet — a full page/email needs at least ${MIN_PAGE_SECTIONS} sections (you have ${doc.sections.length}${
            pendingCount ? `, ${pendingCount} plan items still pending` : ""
          }). Keep building.`,
        );
        continue;
      }
      finalNarration = turn.summary ?? "Done.";
      onEvent({ event: "page_ready", data: { document: doc } });
      onEvent({ event: "done", data: { summary: finalNarration } });
      return { document: doc, rounds: round, finalNarration };
    }
  }

  onEvent({ event: "error", data: { message: `Agent stopped after ${MAX_AGENT_ROUNDS} rounds without finalizing.` } });
  return { document: doc, rounds: round, finalNarration: "Stopped — too many rounds." };
}
