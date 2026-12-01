/* AI Model Connections (BYOAI) and the model capability registry.
   Design rules (docs/AI-PROVIDERS.md):
   - A workflow stores a connection id and a model id, never a provider key.
   - Keys are never kept in the browser. This build keeps only the last 4 characters for display.
   - A model is offered only if its connection is connected AND the model supports what the agent needs.
   - Subscription-based sign-in is listed as "requires provider approval" and is not connectable. */

export type ProviderId = "openai" | "anthropic" | "google" | "openrouter" | "ollama" | "custom";
export type Capability = "tools" | "structured" | "streaming" | "multimodal";
export type AuthMode = "api_key" | "custom_endpoint" | "plan_link";

export interface ProviderInfo {
  id: ProviderId;
  name: string;
  blurb: string;
  auth: AuthMode[];
  /** Shown as a note when plan_link is not available to WACRM. */
  planNote?: string;
}

export interface ModelInfo {
  id: string;
  label: string;          // "Provider · Model", used in the UI
  provider: ProviderId;
  caps: Capability[];
  contextK: number;       // context window in thousands of tokens (informational)
  perCallUsd: number;     // estimate only, shown as an estimate
}

export const PROVIDERS: ProviderInfo[] = [
  { id: "openai", name: "OpenAI", blurb: "GPT models with tool calling and structured outputs", auth: ["api_key"],
    planNote: "Using a ChatGPT Plus or Pro plan is only possible in OpenAI partner apps that OpenAI approves. WACRM is not a partner, so it is not offered." },
  { id: "anthropic", name: "Anthropic", blurb: "Claude models. API billing is separate from a Claude plan", auth: ["api_key"],
    planNote: "Claude Max and Team plans include monthly API credits in a linked Console organization. Pro plans do not. Credits cannot pay for interactive Claude Code." },
  { id: "google", name: "Google", blurb: "Gemini models through the Gemini API", auth: ["api_key"],
    planNote: "Consumer Google AI plans do not give Gemini API access. Use a Gemini API key with its own quota and billing." },
  { id: "openrouter", name: "OpenRouter", blurb: "One key for models from several providers", auth: ["api_key"] },
  { id: "ollama", name: "Ollama (local)", blurb: "Models on your own server. Reached through an approved gateway only", auth: ["custom_endpoint"] },
  { id: "custom", name: "OpenAI-compatible endpoint", blurb: "An endpoint you control. The host must be on the approved list", auth: ["custom_endpoint"] }
];

export const MODELS: ModelInfo[] = [
  { id: "gpt-4o", label: "OpenAI · GPT-4o", provider: "openai", caps: ["tools", "structured", "streaming", "multimodal"], contextK: 128, perCallUsd: 0.02 },
  { id: "gpt-4o-mini", label: "OpenAI · GPT-4o mini", provider: "openai", caps: ["tools", "structured", "streaming"], contextK: 128, perCallUsd: 0.004 },
  { id: "claude-sonnet", label: "Anthropic · Claude Sonnet", provider: "anthropic", caps: ["tools", "structured", "streaming", "multimodal"], contextK: 200, perCallUsd: 0.018 },
  { id: "gemini-flash", label: "Google · Gemini 2.0 Flash", provider: "google", caps: ["tools", "structured", "streaming", "multimodal"], contextK: 1000, perCallUsd: 0.006 },
  { id: "openrouter-auto", label: "OpenRouter · Auto routing", provider: "openrouter", caps: ["tools", "streaming"], contextK: 128, perCallUsd: 0.01 },
  { id: "llama-local", label: "Ollama · Llama 3 (local)", provider: "ollama", caps: ["streaming"], contextK: 8, perCallUsd: 0 }
];

export const MODEL_BY_ID: Record<string, ModelInfo> = Object.fromEntries(MODELS.map((m) => [m.id, m]));
export const PROVIDER_BY_ID: Record<ProviderId, ProviderInfo> = Object.fromEntries(PROVIDERS.map((p) => [p.id, p])) as Record<ProviderId, ProviderInfo>;

export const CAP_LABEL: Record<Capability, string> = { tools: "Tool calling", structured: "Structured output", streaming: "Streaming", multimodal: "Image input" };

export interface AiConnection {
  id: string;
  provider: ProviderId;
  name: string;
  scope: "Personal" | "Workspace";
  status: "Connected" | "Not connected" | "Error";
  keyLast4: string;         // display only; the full key is never stored
  models: string[];         // model ids enabled for workflows
  defaultModel: string;
  fallbackModel: string;    // "" for none; used once, only on rate limit or timeout
  timeoutSec: number;
  lastTested: string;       // label, e.g. "Simulated test passed · 12:04"
  simulated: true;          // every connection in this build is simulated
}

/* What an agent needs from its model. */
export interface ModelNeeds { tools: boolean; structured: boolean }

export function modelSupports(m: ModelInfo, needs: ModelNeeds): { ok: boolean; missing: Capability[] } {
  const missing: Capability[] = [];
  if (needs.tools && !m.caps.includes("tools")) missing.push("tools");
  if (needs.structured && !m.caps.includes("structured")) missing.push("structured");
  return { ok: missing.length === 0, missing };
}

/* Models a workflow may use right now: connected, enabled on the connection, and capable enough. */
export function usableModels(conns: AiConnection[], needs: ModelNeeds): { conn: AiConnection; model: ModelInfo; ok: boolean; missing: Capability[] }[] {
  const out: { conn: AiConnection; model: ModelInfo; ok: boolean; missing: Capability[] }[] = [];
  for (const c of conns) {
    if (c.status !== "Connected") continue;
    for (const id of c.models) {
      const m = MODEL_BY_ID[id];
      if (!m || m.provider !== c.provider) continue;
      const s = modelSupports(m, needs);
      out.push({ conn: c, model: m, ok: s.ok, missing: s.missing });
    }
  }
  return out;
}

export function maskKey(key: string): string { return key.trim().slice(-4); }

export const SEED_AI_CONNECTIONS: AiConnection[] = [
  { id: "ai1", provider: "openai", name: "OpenAI · Sales team", scope: "Workspace", status: "Connected", keyLast4: "x7Qa", models: ["gpt-4o", "gpt-4o-mini"], defaultModel: "gpt-4o", fallbackModel: "gpt-4o-mini", timeoutSec: 120, lastTested: "Simulated test passed", simulated: true }
];
