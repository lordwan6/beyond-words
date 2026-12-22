// ids.js — öğrenci kodu, rastgele id ve tekrar üretilebilir (seeded) rastgele sayı.

const STUDENT_RE = /^[A-Z0-9-]{3,20}$/;
const ID_CHARS = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789"; // 62
const ID_LENGTH = 20;

/**
 * Clean a student code typed by the student: trim + uppercase + validate.
 * Example: " ogr-07 " → "OGR-07". Invalid input → null.
 *
 * @param {unknown} raw
 * @returns {string|null}
 */
export function normalizeStudentCode(raw) {
  if (typeof raw !== "string") return null;
  const code = raw.trim().toUpperCase();
  return STUDENT_RE.test(code) ? code : null;
}

/**
 * Make a random id: 20 characters from [A-Za-z0-9].
 * Uses crypto.getRandomValues when available (browsers and Node 24 have it);
 * only if it is missing, the given rng (or Math.random) is used.
 *
 * @param {() => number} [rng] fallback random generator returning [0,1)
 * @returns {string}
 */
export function makeId(rng) {
  const c = globalThis.crypto;
  let out = "";
  if (c && typeof c.getRandomValues === "function") {
    while (out.length < ID_LENGTH) {
      const bytes = c.getRandomValues(new Uint8Array(32));
      for (const b of bytes) {
        // 248 = 4 * 62 → ignore bytes >= 248 so every character is equally likely
        if (b < 248 && out.length < ID_LENGTH) out += ID_CHARS[b % 62];
      }
    }
    return out;
  }
  const random = typeof rng === "function" ? rng : Math.random;
  while (out.length < ID_LENGTH) out += ID_CHARS[Math.floor(random() * 62) % 62];
  return out;
}

/**
 * Deterministic random number generator from a string seed.
 * Same seed → same sequence (used to shuffle test items the same way after a reload).
 * Algorithm: xmur3 string hash → mulberry32 generator.
 *
 * @param {string} seedString
 * @returns {() => number} function returning numbers in [0, 1)
 */
export function seededRng(seedString) {
  // xmur3: turn the string into a 32-bit seed
  const str = String(seedString);
  let h = 1779033703 ^ str.length;
  for (let i = 0; i < str.length; i++) {
    h = Math.imul(h ^ str.charCodeAt(i), 3432918353);
    h = (h << 13) | (h >>> 19);
  }
  h = Math.imul(h ^ (h >>> 16), 2246822507);
  h = Math.imul(h ^ (h >>> 13), 3266489909);
  let a = (h ^= h >>> 16) >>> 0;

  // mulberry32: fast 32-bit generator
  return function rng() {
    a = (a + 0x6d2b79f5) | 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Shuffle a copy of an array (Fisher–Yates) with the given rng.
 * @template T
 * @param {T[]} array
 * @param {() => number} [rng]
 * @returns {T[]} new shuffled array (input is not changed)
 */
export function shuffle(array, rng = Math.random) {
  const a = Array.isArray(array) ? array.slice() : [];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}
