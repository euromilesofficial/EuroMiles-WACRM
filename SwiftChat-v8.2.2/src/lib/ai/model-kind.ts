const NON_CHAT_MODEL_PATTERN =
  /moderation|realtime|embedding|tts|whisper|dall-e|image|audio|transcribe|speech|imagen|veo|lyria|aqa|babbage|davinci|sora|robotics|computer-use/i;

/** Whether a discovered model is a reasonable candidate for chat/completions. */
export function isChatModelId(modelId: string): boolean {
  return modelId.trim().length > 0 && !NON_CHAT_MODEL_PATTERN.test(modelId);
}

const CHAT_MODEL_PATTERN =
  /^(?:gpt-|chatgpt-|o\d|claude|gemini|deepseek-chat|grok|mistral|llama|qwen)/i;

export function pickChatModelId(
  models: Array<{ model_id: string; is_default?: boolean }>,
): string | undefined {
  const candidates = models.filter((model) => isChatModelId(model.model_id));
  return (
    candidates.find((model) => model.is_default && CHAT_MODEL_PATTERN.test(model.model_id)) ??
    candidates.find((model) => CHAT_MODEL_PATTERN.test(model.model_id)) ??
    candidates.find((model) => model.is_default) ??
    candidates[0]
  )?.model_id;
}

// These are the text chat models used by SwiftChat's AI features. Keep this small:
// provider /models endpoints also return moderation, speech and image models.
export const APP_CHAT_MODELS: Partial<Record<string, readonly string[]>> = {
  // Current stable text models only. Order is the app preference: economical
  // default first, then balanced and flagship options.
  openai: [
    "gpt-6-luna",
    "gpt-5.6-luna",
    "gpt-6.1-terra",
    "gpt-6.2-sol",
    "gpt-5.6-sol",
    "gpt-6.2-astra",
  ],
  gemini: [
    "gemini-4-hydrogen",
    "gemini-3.8-flash",
    "gemini-4-neon",
    "gemini-4-argon",
    "gemini-4-carbon",
  ],
};

export type AppChatModelTier = "Budget" | "Balanced" | "Premium";

const APP_CHAT_MODEL_DETAILS: Record<
  string,
  { label: string; tier: AppChatModelTier; inputCostPer1k: number; outputCostPer1k: number }
> = {
  "gpt-6-luna": {
    label: "GPT-6 Luna",
    tier: "Budget",
    inputCostPer1k: 0.0001,
    outputCostPer1k: 0.0005,
  },
  "gpt-5.6-luna": {
    label: "GPT-5.6 Luna",
    tier: "Budget",
    inputCostPer1k: 0.0002,
    outputCostPer1k: 0.0012,
  },
  "gpt-6.1-terra": {
    label: "GPT-6.1 Terra",
    tier: "Balanced",
    inputCostPer1k: 0.001,
    outputCostPer1k: 0.005,
  },
  "gpt-6-sol": {
    label: "GPT-6 Sol",
    tier: "Balanced",
    inputCostPer1k: 0.002,
    outputCostPer1k: 0.01,
  },
  "gpt-6.2-sol": {
    label: "GPT-6.2 Sol",
    tier: "Balanced",
    inputCostPer1k: 0.002,
    outputCostPer1k: 0.01,
  },
  "gpt-5.6-sol": {
    label: "GPT-5.6 Sol",
    tier: "Premium",
    inputCostPer1k: 0.004,
    outputCostPer1k: 0.02,
  },
  "gpt-6-astra": {
    label: "GPT-6 Astra",
    tier: "Premium",
    inputCostPer1k: 0.01,
    outputCostPer1k: 0.05,
  },
  "gpt-6.2-astra": {
    label: "GPT-6.2 Astra",
    tier: "Premium",
    inputCostPer1k: 0.008,
    outputCostPer1k: 0.04,
  },
  "gemini-4-hydrogen": {
    label: "Gemini 4 Hydrogen",
    tier: "Budget",
    inputCostPer1k: 0.0015,
    outputCostPer1k: 0.0075,
  },
  "gemini-3.8-flash": {
    label: "Gemini 3.8 Flash",
    tier: "Budget",
    inputCostPer1k: 0.00075,
    outputCostPer1k: 0.00375,
  },
  "gemini-4-neon": {
    label: "Gemini 4 Neon",
    tier: "Balanced",
    inputCostPer1k: 0.003,
    outputCostPer1k: 0.015,
  },
  "gemini-4-argon": {
    label: "Gemini 4 Argon",
    tier: "Balanced",
    inputCostPer1k: 0.002,
    outputCostPer1k: 0.01,
  },
  "gemini-4-carbon": {
    label: "Gemini 4 Carbon",
    tier: "Premium",
    inputCostPer1k: 0.004,
    outputCostPer1k: 0.02,
  },
};

export function appChatModelDetails(modelId: string) {
  return APP_CHAT_MODEL_DETAILS[modelId];
}

export function appChatModelDisplayLabel(modelId: string): string {
  const details = APP_CHAT_MODEL_DETAILS[modelId];
  return details ? `${details.label} · ${details.tier}` : modelId;
}

export function appChatModelIds(kind: string): readonly string[] | undefined {
  return APP_CHAT_MODELS[kind];
}

export function providerChatModelId(
  kind: string,
  models: Array<{ model_id: string; is_default?: boolean }>,
): string | undefined {
  const allowed = appChatModelIds(kind);
  const allowedMatches = allowed ? models.filter((model) => allowed.includes(model.model_id)) : [];
  const chatModels =
    allowedMatches.length > 0
      ? allowedMatches
      : models.filter((model) => isChatModelId(model.model_id));
  return pickChatModelId(chatModels);
}

/**
 * Filter and rank discovered models for `syncPlatformProviderModels`.
 * Live provider discovery keeps all returned chat-capable models (up to 50)
 * instead of discarding real vendor models outside `APP_CHAT_MODELS`.
 */
export function selectDiscoveredChatModels<T extends { id: string; name?: string }>(
  kind: string,
  discovered: readonly T[],
  source: "provider" | "catalog",
): T[] {
  const unique: T[] = [];
  const seen = new Set<string>();
  for (const item of discovered) {
    const id = item.id.trim();
    if (!id || seen.has(id) || !isChatModelId(id)) continue;
    seen.add(id);
    unique.push({ ...item, id });
  }

  const allowed = appChatModelIds(kind);
  if (source === "catalog") {
    const filtered = allowed ? unique.filter((m) => allowed.includes(m.id)) : unique.slice(0, 10);
    return allowed
      ? filtered.sort((a, b) => allowed.indexOf(a.id) - allowed.indexOf(b.id))
      : filtered;
  }

  const chatMatched = kind === "openai" ? unique.filter((m) => CHAT_MODEL_PATTERN.test(m.id)) : [];
  const pool = chatMatched.length > 0 ? chatMatched : unique;
  if (!allowed) return pool.slice(0, 50);

  return [...pool]
    .sort((a, b) => {
      const ia = allowed.indexOf(a.id);
      const ib = allowed.indexOf(b.id);
      if (ia !== -1 && ib !== -1) return ia - ib;
      if (ia !== -1) return -1;
      if (ib !== -1) return 1;
      return 0;
    })
    .slice(0, 50);
}

export type AutoProviderCandidate = {
  credentialSource?: string | null;
  credential_source?: string | null;
  isDefault?: boolean | null;
  is_default?: boolean | null;
  priority?: number | null;
};

/**
 * Matches backend Auto provider resolution: tenant BYOK ('workspace') beats
 * platform keys, then explicit `isDefault`, then lower numeric `priority`.
 */
export function sortAutoProviders<T extends AutoProviderCandidate>(providers: readonly T[]): T[] {
  return [...providers].sort((a, b) => {
    const aWorkspace = (a.credentialSource ?? a.credential_source) === "workspace" ? 1 : 0;
    const bWorkspace = (b.credentialSource ?? b.credential_source) === "workspace" ? 1 : 0;
    if (aWorkspace !== bWorkspace) return bWorkspace - aWorkspace;
    const aDef = (a.isDefault ?? a.is_default) ? 1 : 0;
    const bDef = (b.isDefault ?? b.is_default) ? 1 : 0;
    if (aDef !== bDef) return bDef - aDef;
    return (a.priority ?? 100) - (b.priority ?? 100);
  });
}

export function pickAutoProvider<T extends AutoProviderCandidate>(
  providers: readonly T[],
): T | undefined {
  return sortAutoProviders(providers)[0];
}

const PROVIDER_KIND_LABELS: Record<string, string> = {
  openai: "OpenAI",
  gemini: "Gemini",
  anthropic: "Anthropic",
  deepseek: "DeepSeek",
  grok: "Grok",
  openrouter: "OpenRouter",
  ollama: "Ollama",
  lmstudio: "LM Studio",
  custom_openai: "Custom OpenAI",
};

export function formatProviderOptionLabel(provider: { name: string; kind: string }): string {
  const vendor = PROVIDER_KIND_LABELS[provider.kind] ?? provider.kind;
  const lowerName = provider.name.toLowerCase();
  if (lowerName.includes(vendor.toLowerCase()) || lowerName.includes(provider.kind.toLowerCase())) {
    return provider.name;
  }
  return `${provider.name} (${vendor})`;
}
