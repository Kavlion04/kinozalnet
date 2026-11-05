export const STRIKE_LIMIT = 3;

/** Lowercase, unify apostrophes / Cyrillic-Latin look-alikes and drop separators like "s.o.k". */
export function normalizeText(s: string): string {
  return s
    .toLowerCase()
    .replace(/[‘’ʻʼ`´]/g, "'")
    .replace(/[^\p{L}\p{N}' ]+/gu, "")
    .replace(/\s+/g, " ")
    .trim();
}

/** Returns the first banned word found in the text, or null. */
export function findBannedWord(text: string, words: string[]): string | null {
  const t = normalizeText(text);
  const squashed = t.replace(/[ ']/g, "");
  for (const raw of words) {
    const w = normalizeText(raw);
    if (!w) continue;
    if (t.includes(w) || squashed.includes(w.replace(/[ ']/g, ""))) return raw;
  }
  return null;
}
