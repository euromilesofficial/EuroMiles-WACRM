/**
 * WhatsApp bold is a SINGLE asterisk on each side (*bold*). Models habitually
 * emit Markdown `**bold**`, which WhatsApp shows literally. Convert it on the
 * full accumulated text (never per streamed chunk, a marker can be split).
 */
export function toWhatsAppBold(text: string): string {
  return text.replace(/\*\*(?=\S)([^*\n]+?)(?<=\S)\*\*/g, "*$1*");
}
