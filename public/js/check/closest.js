// closest.js — öğrenci ifadeyi tam tutturamadıysa neresinin farklı olduğunu bulur.
// Örnek: "once on blue moon"  →  "on" değil "in" olmalı, "a" eksik.
//
// Kalıp yazımı (data/guide.json → forms):  "once* in a blue* moon*",  "take* {poss} time*"
//   *       → (kelimenin yanına konur: "break*|broke") ifadenin belkemiği; bu kelimeler (yazım hatasıyla da olsa) cümlede yoksa eşleşme sayılmaz
//   {poss}  → my, your, his… kelimelerinden herhangi biri
//   a|b     → kelimelerden herhangi biri

import { tokenize, looksLike, capitalize } from "./text.js";

const SLOTS = {
  poss: ["my", "your", "his", "her", "our", "their"],
  obj: ["me", "us", "you", "him", "her", "them"],
  be: ["is", "was", "are", "were"],
};
/** Yanlış yazılmış zamirden doğru biçimi tahmin eder: "take you time" → "your". */
const SLOT_FIX = {
  poss: { i: "my", me: "my", mine: "my", you: "your", yours: "your", he: "his", him: "his", she: "her", we: "our", us: "our", they: "their", them: "their" },
  obj: { i: "me", my: "me", your: "you", he: "him", his: "him", she: "her", we: "us", our: "us", they: "them", their: "them" },
  be: { am: "is", be: "is", s: "is" },
};
/** Bir küçük kelime ancak kendi türünden birinin yerine yazılmış sayılır: "on" / "over" olur, "is" / "a" olmaz. */
const CLASSES = [
  "a an the one", "of in on at to for from with by over under above below about up down into out off", "and or with", "no not",
  "my your his her our their mine yours i me you he him she we us they them it the a", "is was are were am be s",
].map((s) => new Set(s.split(" ")));
const sameClass = (part, word) => part.slot ? CLASSES[part.slot === "be" ? 5 : 4].has(word) : CLASSES.some((c) => c.has(word) && part.any.some((w) => c.has(w)));

const parsed = new Map();
function parseForm(form) {
  if (!parsed.has(form)) {
    parsed.set(form, form.split(" ").map((raw) => {
      const anchor = raw.includes("*");
      const word = raw.replace("*", "");
      const slot = /^\{(\w+)\}$/.exec(word);
      return slot ? { slot: slot[1], any: SLOTS[slot[1]], anchor } : { any: word.split("|"), anchor };
    }));
  }
  return parsed.get(form);
}

/** Bir kelimeyi kalıptaki yerine koymanın bedeli. 0 = aynı, Infinity = olmaz. */
function wordCost(part, word) {
  if (part.any.includes(word)) return 0;
  if (!part.slot && part.any.some((w) => looksLike(word, w))) return 0.5;
  if (part.anchor) return Infinity;
  return sameClass(part, word) ? 1 : Infinity;
}

function align(parts, tokens) {
  const m = parts.length, n = tokens.length;
  const cost = Array.from({ length: m + 1 }, () => new Array(n + 1).fill(Infinity));
  const from = Array.from({ length: m + 1 }, () => new Array(n + 1).fill(null));
  for (let j = 0; j <= n; j++) cost[0][j] = 0; // kalıp cümlenin herhangi bir yerinde başlayabilir
  for (let i = 1; i <= m; i++) {
    const part = parts[i - 1];
    for (let j = 0; j <= n; j++) {
      const tries = []; // eşitlikte ilk sıradaki kazanır: "on the moon"da "on" fazlalık değil, "over" yerine yazılmıştır
      if (j > 0) tries.push([cost[i - 1][j - 1] + wordCost(part, tokens[j - 1].lower), "word"]);
      if (!part.anchor) tries.push([cost[i - 1][j] + 1, "missing"]);
      if (j > 0 && i < m) tries.push([cost[i][j - 1] + 1, "extra"]);
      for (const [c, how] of tries) if (c < cost[i][j]) { cost[i][j] = c; from[i][j] = how; }
    }
  }
  let end = 0;
  for (let j = 1; j <= n; j++) if (cost[m][j] < cost[m][end]) end = j;
  if (!(cost[m][end] < Infinity)) return null;
  const steps = [];
  for (let i = m, j = end; i > 0;) {
    const how = from[i][j];
    if (how === "missing") { steps.unshift({ how, part: parts[i - 1] }); i--; }
    else if (how === "extra") { steps.unshift({ how, token: tokens[j - 1] }); j--; }
    else { steps.unshift({ how, part: parts[i - 1], token: tokens[j - 1] }); i--; j--; }
  }
  return { cost: cost[m][end], steps };
}

/**
 * Cümlede ifadeye en çok benzeyen yeri bulur.
 * @param {string} text   cleanText'ten geçmiş cümle
 * @param {string[]} forms kalıplar
 * @returns {null | { exact: boolean, words: Array<{t: string, k: "same"|"del"|"add"}>, notes: string[], corrected: string }}
 *   exact: kelimelerin hepsi doğru sırada var (yani sorun ifadenin etrafında)
 */
export function findClosest(text, forms) {
  const tokens = tokenize(text);
  let best = null;
  for (const form of forms || []) {
    const parts = parseForm(form);
    const hit = align(parts, tokens);
    const limit = parts.length <= 2 ? 0.5 : parts.length === 3 ? 1 : 2;
    if (hit && hit.cost <= limit && (!best || hit.cost < best.cost)) best = hit;
  }
  if (!best) return null;

  const words = [], notes = [], fixed = [];
  const add = (t, k) => words.push({ t, k });
  for (const { how, part, token } of best.steps) {
    if (how === "extra") { add(token.text, "del"); notes.push(`“${token.text}” fazla.`); continue; }
    if (how === "missing") { const w = part.any[0]; add(w, "add"); fixed.push(w); notes.push(`“${w}” eksik.`); continue; }
    if (part.any.includes(token.lower)) { add(token.text, "same"); fixed.push(token.text); continue; }
    const right = part.slot ? SLOT_FIX[part.slot]?.[token.lower] || part.any[0]
      : part.any.reduce((a, b) => (looksLike(token.lower, b) && !looksLike(token.lower, a) ? b : a));
    add(token.text, "del"); add(right, "add"); fixed.push(right);
    notes.push(`“${token.text}” değil “${right}”.`);
  }
  const used = best.steps.filter((s) => s.token).map((s) => s.token);
  const start = used[0].start, end = used[used.length - 1].end;
  let phrase = fixed.join(" ");
  if (/^\p{Lu}/u.test(text.slice(start, end))) phrase = capitalize(phrase);
  return { exact: best.cost === 0, words, notes, corrected: text.slice(0, start) + phrase + text.slice(end) };
}
