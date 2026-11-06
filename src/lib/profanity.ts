export const STRIKE_LIMIT = 3;

/** Lowercase, unify apostrophes and remove punctuation separators. */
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
  for (const raw of words) {
    const w = normalizeText(raw);
    if (!w) continue;
    const letters = w.replace(/[ ']/g, "").split("").map((c) => c.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));
    const pattern = new RegExp(`(?:^|[^\\p{L}\\p{N}])${letters.join("[ ']*")}(?=$|[^\\p{L}\\p{N}])`, "u");
    if (pattern.test(t)) return raw;
  }
  return null;
}

export function isCommentBlocked(strikes: number): boolean {
  return strikes >= STRIKE_LIMIT;
}
