// normalize.js — metni karşılaştırmaya hazırlar (contracts §2).
// Pure module: no DOM, no browser globals. Works in Node and in the browser.

/**
 * Normalize a text before pattern matching (contracts §2):
 *   1. Unicode NFC
 *   2. curly / odd apostrophes (’ ‘ ʼ ´ `) → '   and   “ ” → "
 *   3. lowercase
 *   4. collapse every whitespace run to one space, trim
 *
 * Turkish keyboard note (small, documented addition to step 3):
 * JavaScript's (and Python's) toLowerCase turns the Turkish capital "İ" into
 * TWO characters: "i" + U+0307 (combining dot above). A Turkish student who
 * types "İ'm over the moon" would then NOT match the pattern "i'm".
 * So after lowercasing we also:
 *   - remove a combining dot above (U+0307) that follows "i"  ("i̇" → "i")
 *   - turn the dotless "ı" into "i" (English never uses "ı")
 * Python side must do the same: s.replace("i̇", "i").replace("ı", "i")
 *
 * @param {unknown} text any value; null/undefined → ""
 * @returns {string} normalized text
 */
export function normalize(text) {
  if (text === null || text === undefined) return "";
  let s = String(text).normalize("NFC");
  s = s.replace(/[’‘ʼ´`]/g, "'"); // ’ ‘ ʼ ´ `
  s = s.replace(/[“”]/g, '"'); // “ ”
  s = s.toLowerCase();
  s = s.replace(/i̇/g, "i").replace(/ı/g, "i"); // Turkish İ / ı (see above)
  s = s.replace(/\s+/g, " ").trim();
  return s;
}
