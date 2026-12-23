/**
 * Split a long plain-text message into parts that each fit a provider's
 * per-message limit (e.g. WhatsApp's 4096 characters), so the composer can
 * send them as consecutive messages instead of the provider rejecting the lot.
 *
 * Break preference, always inside the limit and never in the first half of the
 * window (so parts stay reasonably full): blank line → newline → sentence end
 * → space → hard cut. Surrogate pairs are never cut in half.
 */
export function splitMessageText(text: string, limit: number): string[] {
  const input = text.trim();
  if (!Number.isFinite(limit) || limit < 1 || input.length <= limit) return input ? [input] : [];

  const parts: string[] = [];
  let rest = input;

  while (rest.length > limit) {
    const window = rest.slice(0, limit);
    const floor = Math.floor(limit / 2);

    let cut = window.lastIndexOf("\n\n");
    if (cut < floor) cut = window.lastIndexOf("\n");
    if (cut < floor) {
      // Last sentence terminator (Latin or Devanagari/Bengali danda) followed by whitespace.
      const sentence = /[.!?।॥]\s/g;
      let m: RegExpExecArray | null;
      let last = -1;
      while ((m = sentence.exec(window))) last = m.index + 1;
      cut = last;
    }
    if (cut < floor) cut = window.lastIndexOf(" ");
    if (cut < floor) {
      cut = limit;
      // Don't split a surrogate pair (emoji, rare scripts).
      const code = rest.charCodeAt(cut - 1);
      if (code >= 0xd800 && code <= 0xdbff) cut -= 1;
    }

    const part = rest.slice(0, cut).trimEnd();
    if (part) parts.push(part);
    rest = rest.slice(cut).trimStart();
  }

  if (rest) parts.push(rest);
  return parts;
}
