# Multi-Provider AI Model Connections (BYOAI): Review, Audit, Build

Date: 2026-12-01. Input: "WACRM Workflow Builder — Multi-Provider AI Agent Architecture" (a proposal, pasted in conversation).

## 1. Review
The proposal is right on the core decisions:
- Users bring their own provider account; WACRM routes model calls through an adapter layer.
- A workflow stores a connection and model reference, never a provider key.
- Model compatibility is checked per capability, not assumed.
- Fallback is limited to compatible models and never repeats completed actions.
- Subscription-based access is offered only where the provider officially allows it.

Weaknesses in the document:
- It mixes proposal text with scraped page artifacts (logo images from third-party sites, a "OpenAPI" slip, an "OpenNode" question). None of that belongs in the spec. This build uses no logos.
- Some claims were time-sensitive and are no longer exact. Checked on 2026-12-01 against public reporting (sources below).
- It omits data protection: which customer data may go to a third-party model, provider training terms, and data residency. These are launch blockers for an enterprise product.

## 2. Audit of the claims (checked against public sources)
| Claim in proposal | Finding | Action in the build |
|---|---|---|
| OpenAI: a ChatGPT Plus/Pro plan can be used in other apps | Accurate. "Sign in with ChatGPT" plan usage applies to Plus and Pro, only in partner apps that OpenAI approves. Go and free users can sign in, but not use the plan. Each partner is approved separately. | Listed as "requires OpenAI partner approval". Not connectable. |
| Claude Pro: no API allowance | Accurate. Pro is not eligible for monthly API credits. | Pro is not offered as an API source. |
| Claude Max/Ultra/Team: API credits | Accurate, with conditions the proposal omits: credits go to a linked Console organization, cannot pay for interactive Claude Code, expire each billing cycle, and requests stop at zero. Plan names changed on 2026-10-30 (Max 5x → Max, Max 20x → Ultra). | Note in UI and docs. Subscription credits are not treated as a general allowance. |
| Google AI Pro/Ultra does not give Gemini API access | Not verified in this pass. Treat as unverified. | Note states consumer plans do not give API access. Re-check before launch. |
| OpenRouter is OpenAI-compatible | Plausible and consistent with its public API design, not re-verified here. | Included as a provider. Re-check endpoints before launch. |
| "OpenNode" | Unclear. Probably OpenRouter or OpenAI. | Not included. Asked user to clarify. |

Sources checked: nerdschalk.com, swarmz.net, tokenpost.com, thenewstack.io (Sign in with ChatGPT, Sept–Oct 2026); elephas.app, aiagentswatch.com, qcode.cc, ssdnodes.com, swapbiswas.com (Claude API credits, Oct–Nov 2026). Secondary reporting, not the provider help pages. Re-verify against official pages before any commercial claim.

## 3. What was built (front-end, simulated)
- `src/aiProviders.ts`: provider catalog (OpenAI, Anthropic, Google, OpenRouter, Ollama, OpenAI-compatible endpoint), a model capability registry (tool calling, structured output, streaming, image input), connection type, and `usableModels()` which returns only connected, enabled and capable models.
- `src/model.ts`: `aiConnections` in app state, upsert and remove actions, and a migration for saved data created before this feature (existing agents attach to the seeded connection).
- `src/agent.ts`: agents store `connectionId` and `model`. `validateAgent(a, conns)` blocks when the connection is missing or disconnected, when the model is not enabled on it, or when the model lacks a capability the agent uses (tools, structured output).
- `src/screens/AiModels.tsx`: Connections → AI Models. Connection list with status, scope, key last-4, default and fallback model, timeout. Connect drawer with provider, scope, key or endpoint, enabled models with capability tags, default and fallback, timeout, Test, Save, Rotate, Disconnect, Remove. Test is simulated and sends nothing.
- `src/screens/AgentModal.tsx`: Model tab picks a connection, then a model enabled on it. Capability chips show what the agent needs. Fallback lists only other usable models. Connected Nodes shows the real connection.
- Security rules enforced in the UI: the full key is never stored (last 4 characters only); custom endpoints must be https; localhost and private addresses are blocked; the drawer states that keys go to the server vault in production.

## 4. Verification
- `tests/ai.py`: a disconnected provider blocks agent save; plain http and localhost endpoints are rejected; https is accepted. Passes.
- Existing suites still pass: acceptance (10 pass, 0 fail), interaction (19/19), route sweep (no errors, no dead links), unsaved-changes guard (`tests/guard.py`, 6/6).

## 5. Gaps and recommendations (not built yet)
Blocking for production:
1. **Data protection:** a per-connection data policy (which workflow data may leave WACRM), a DPA check, and provider training-opt-out evidence before a connection can be saved for Workspace scope.
2. **Server vault and proxy:** keys must be stored encrypted server-side, and every provider call must go through the server. The browser must never call a provider directly. This build has no server.
3. **Real adapters:** each provider needs its own request, error and rate-limit mapping, plus contract tests. None is live.
4. **Cost and quota:** per-connection monthly budget, provider quota warnings and usage metering. Current costs are estimates only.
5. **Model deprecation:** the registry needs a source of truth and a deprecation warning. A workflow pinned to a retired model must be flagged, not silently switched.
6. **Audit:** log which connection and model ran each step, without content, and retain it per policy.

Recommended:
7. Add Azure OpenAI, Amazon Bedrock and Vertex AI as separate adapters (listed in the proposal, not in the build).
8. Make the fallback policy explicit per workflow and show it in the publish preflight.
9. Add per-task model selection for AI Flow Builder (currently uses the workspace default connection).
10. Re-verify all subscription claims on the official provider pages before any sales or marketing use, and keep the copy in the UI matching those pages.
11. Clarify "OpenNode" with the user.

## 6. Decisions
- Subscription sign-in is not connectable in this product. It needs a provider partnership.
- Claude subscription credits are shown as a Console-organization balance, not as WACRM's own allowance.
- Keys are never persisted in the browser, even in this prototype.
