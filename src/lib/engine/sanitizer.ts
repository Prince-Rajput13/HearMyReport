/**
 * Medical Text & Speech Sanitizer:
 * Pre-processes text before display and TTS synthesis.
 * Strips markdown asterisks (*, **), headers (#), backticks, bullet symbols,
 * converts bullet lists into clean natural sentences, and collapses repeated whitespace.
 */
export function sanitizeMedicalText(text: string): string {
  if (!text) return "";

  const lines = text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  if (lines.length === 0) return "";

  const cleaned = lines.map((line, idx) => {
    let t = line
      // Strip markdown headers
      .replace(/^#{1,6}\s+/, "")
      // Strip bullet points: *, -, •, +, and numbered bullets 1., 2.
      .replace(/^[\*\-•\+]\s+/, "")
      .replace(/^\d+[\.\)]\s+/, "")
      // Strip bold & italic markers
      .replace(/\*\*([^*]+)\*\*/g, "$1")
      .replace(/\*([^*]+)\*/g, "$1")
      .replace(/__([^_]+)__/g, "$1")
      .replace(/_([^_]+)_/g, "$1")
      // Strip remaining stray asterisks and backticks
      .replace(/\*/g, "")
      .replace(/`([^`]+)`/g, "$1")
      .replace(/`/g, "")
      .trim();

    // If multi-line list, ensure clean sentence separation between items
    if (lines.length > 1 && idx < lines.length - 1 && !/[.!?:]$/.test(t)) {
      t += ".";
    }

    return t;
  });

  return cleaned
    .join(" ")
    .replace(/\s+/g, " ")
    .replace(/\s+([.,!?:])/g, "$1")
    .trim();
}

/**
 * Splits multi-test / multi-sentence answer into discrete items for quiet UI list display
 */
export function parseAnswerList(text: string): string[] {
  if (!text) return [];
  const sanitized = sanitizeMedicalText(text);

  // If text contains multiple distinct sentences or lines
  const sentences = sanitized
    .split(/(?<=[.!?])\s+/)
    .map((s) => s.trim())
    .filter((s) => s.length > 0);

  return sentences.length > 1 ? sentences : [sanitized];
}
