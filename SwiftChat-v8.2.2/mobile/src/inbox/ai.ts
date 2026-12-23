/**
 * AI reply suggestion — reuses the shared AI Gateway via a server route.
 * Supports full options (action, tone, editMode, translate language,
 * customInstruction, draft) plus AbortSignal cancellation.
 * See src/routes/api/mobile/ai-reply.ts on the web side.
 */
import { supabase } from '@/api/supabase';
import { env } from '@/lib/env';

export type AiReplyAction =
  | 'generate'
  | 'shorten'
  | 'expand'
  | 'rephrase'
  | 'fix_grammar'
  | 'translate'
  | 'custom';

export type AiReplyTone = 'default' | 'friendly' | 'professional' | 'empathetic' | 'concise';
export type AiReplyEditMode = 'default' | 'shorten' | 'expand' | 'rephrase' | 'fix_grammar';

export interface SuggestReplyOptions {
  action?: AiReplyAction;
  tone?: AiReplyTone;
  editMode?: AiReplyEditMode;
  language?: string;
  customInstruction?: string;
  draft?: string;
  signal?: AbortSignal;
}

export async function suggestReply(
  conversationId: string,
  options: SuggestReplyOptions = {},
): Promise<string> {
  const { data: sess } = await supabase.auth.getSession();
  const token = sess.session?.access_token;
  const { signal, ...rest } = options;
  const res = await fetch(`${env.API_BASE_URL}/api/mobile/ai-reply`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    signal,
    body: JSON.stringify({ conversation_id: conversationId, ...rest }),
  });
  if (!res.ok) {
    const detail = (await res.text().catch(() => '')).slice(0, 200);
    throw new Error(`AI reply failed (${res.status})${detail ? `: ${detail}` : ''}`);
  }
  const json = (await res.json()) as { suggestion?: string };
  return json.suggestion ?? '';
}
