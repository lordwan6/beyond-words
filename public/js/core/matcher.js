// matcher.js — bir cümlede ifadenin (veya L1 hatasının) geçip geçmediğini bulur.
// Patterns are regex strings applied to normalize(text) with the "i" flag (contracts §2).

import { normalize } from "./normalize.js";

// Cache: each patterns array is compiled only once.
// WeakMap key = the array itself; we also keep a copy of the strings so that
// a changed array is recompiled instead of using stale regexes.
const cache = new WeakMap();

/**
 * Compile an array of regex strings into RegExp objects (flag "i").
 * The result is cached per array, so calling it again is cheap.
 * Throws an Error with a clear message if a pattern is not a valid regex.
 *
 * @param {string[]} patterns
 * @returns {RegExp[]}
 */
export function compilePatterns(patterns) {
  if (!Array.isArray(patterns)) return [];
  const cached = cache.get(patterns);
  if (cached && sameStrings(cached.sources, patterns)) return cached.regexes;

  const regexes = patterns.map((p) => {
    try {
      return new RegExp(String(p), "i");
    } catch (err) {
      throw new Error(`Invalid pattern ${JSON.stringify(p)}: ${err.message}`);
    }
  });
  cache.set(patterns, { sources: patterns.slice(), regexes });
  return regexes;
}

function sameStrings(a, b) {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return false;
  return true;
}

/**
 * True if ANY of the patterns finds a match in the normalized text.
 * Never throws: an invalid pattern list counts as "no match".
 *
 * @param {string} text
 * @param {string[]} patterns
 * @returns {boolean}
 */
export function matchesPatterns(text, patterns) {
  let regexes;
  try {
    regexes = compilePatterns(patterns);
  } catch {
    return false;
  }
  const t = normalize(text);
  if (!t) return false;
  return regexes.some((re) => re.test(t));
}

/**
 * Does the text contain the expression? Uses expression.match.patterns.
 *
 * @param {string} text student text
 * @param {{match?: {patterns?: string[]}}} expression
 * @returns {boolean}
 */
export function matchesExpression(text, expression) {
  const patterns = expression && expression.match && expression.match.patterns;
  return matchesPatterns(text, patterns);
}

/**
 * Return every L1 (Turkish word-for-word) rule that fires on the text.
 * The returned items are the original rule objects (do not modify them).
 *
 * @param {string} text
 * @param {Array<{patterns: string[]}>} l1Rules
 * @returns {Array<object>} matching rules, in the original order
 */
export function findL1Issues(text, l1Rules) {
  if (!Array.isArray(l1Rules)) return [];
  return l1Rules.filter((rule) => rule && matchesPatterns(text, rule.patterns));
}
