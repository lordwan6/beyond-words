// Checks the REAL content files in public/data with the JS matcher.
// Skipped (not failed) when a file is missing or not valid JSON yet.
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { compilePatterns, matchesExpression, findL1Issues } from "../../public/js/core/matcher.js";

const root = join(dirname(fileURLToPath(import.meta.url)), "..", "..");

function tryLoad(rel) {
  const path = join(root, rel);
  if (!existsSync(path)) return { reason: `${rel} not found` };
  try {
    return { data: JSON.parse(readFileSync(path, "utf8")) };
  } catch (err) {
    return { reason: `${rel} is not valid JSON (${err.message})` };
  }
}

const ex = tryLoad("public/data/expressions.json");
const l1 = tryLoad("public/data/l1_transfer.json");
const tst = tryLoad("public/data/test.json");
const expressions = ex.data && Array.isArray(ex.data.expressions) ? ex.data.expressions : null;
const rules = l1.data && Array.isArray(l1.data.rules) ? l1.data.rules : null;

/** Fail once with a list of every problem (easier to fix content than one error at a time). */
function assertNoProblems(problems) {
  assert.equal(problems.length, 0, `\n${problems.length} problem(s):\n- ${problems.join("\n- ")}`);
}

// Forbidden regex features (contracts §2): lookbehind, named groups, \p{..}, inline flags, backreferences
const FORBIDDEN = [
  [/\(\?<[=!]/, "lookbehind"],
  [/\(\?P?<[A-Za-z]/, "named group"],
  [/\\[pP]\{/, "\\p{...}"],
  [/\(\?[a-zA-Z]+[):]/, "inline flag"],
  [/\\[1-9]|\\k</, "backreference"],
];

function patternProblems(owner, patterns) {
  const out = [];
  if (!Array.isArray(patterns) || patterns.length === 0) return [`${owner}: no patterns`];
  for (const p of patterns) {
    for (const [re, name] of FORBIDDEN) if (re.test(p)) out.push(`${owner}: pattern ${JSON.stringify(p)} uses ${name}`);
  }
  try {
    compilePatterns(patterns);
  } catch (err) {
    out.push(`${owner}: ${err.message}`);
  }
  return out;
}

test("real expressions: patterns are valid and portable", (t) => {
  if (!expressions) return t.skip(ex.reason || "expressions.json has no expressions array");
  const problems = [];
  for (const e of expressions) problems.push(...patternProblems(e.id, e.match && e.match.patterns));
  assertNoProblems(problems);
});

test("real expressions: positive examples match, negative examples do not", (t) => {
  if (!expressions) return t.skip(ex.reason || "expressions.json has no expressions array");
  const problems = [];
  for (const e of expressions) {
    const m = e.match || {};
    for (const s of m.positive || []) if (!matchesExpression(s, e)) problems.push(`${e.id} positive does NOT match: ${s}`);
    for (const s of m.negative || []) if (matchesExpression(s, e)) problems.push(`${e.id} negative DOES match: ${s}`);
    if ((m.positive || []).length < 3) problems.push(`${e.id}: fewer than 3 positive examples`);
    if ((m.negative || []).length < 2) problems.push(`${e.id}: fewer than 2 negative examples`);
  }
  assertNoProblems(problems);
});

test("real expressions: canonical text and at least one dialogue line match", (t) => {
  if (!expressions) return t.skip(ex.reason || "expressions.json has no expressions array");
  const problems = [];
  for (const e of expressions) {
    if (!matchesExpression(e.text, e)) problems.push(`${e.id} canonical text does not match: ${e.text}`);
    const lines = Array.isArray(e.dialogue) ? e.dialogue : [];
    if (!lines.some((l) => matchesExpression(l.text, e))) problems.push(`${e.id}: no dialogue line matches the expression`);
  }
  assertNoProblems(problems);
});

test("real expressions: practice situations do not contain the expression", (t) => {
  if (!expressions) return t.skip(ex.reason || "expressions.json has no expressions array");
  const problems = [];
  for (const e of expressions) {
    for (const p of e.practice || []) {
      if (matchesExpression(p.situation_en, e)) problems.push(`${p.id}: situation_en contains the expression`);
    }
  }
  assertNoProblems(problems);
});

test("real test.json: part B situations do not contain their expression", (t) => {
  if (!expressions) return t.skip(ex.reason || "expressions.json has no expressions array");
  if (!tst.data || !Array.isArray(tst.data.part_b)) return t.skip(tst.reason || "test.json has no part_b");
  const byId = new Map(expressions.map((e) => [e.id, e]));
  const problems = [];
  for (const item of tst.data.part_b) {
    const e = byId.get(item.expression_id);
    if (!e) problems.push(`${item.id}: unknown expression_id ${item.expression_id}`);
    else if (matchesExpression(item.situation_en, e)) problems.push(`${item.id}: situation_en contains the expression`);
  }
  assertNoProblems(problems);
});

test("real L1 rules: patterns valid, positives fire, negatives do not", (t) => {
  if (!rules) return t.skip(l1.reason || "l1_transfer.json has no rules array");
  const problems = [];
  for (const r of rules) {
    problems.push(...patternProblems(r.id, r.patterns));
    for (const s of r.positive || []) if (findL1Issues(s, [r]).length === 0) problems.push(`${r.id} positive does NOT fire: ${s}`);
    for (const s of r.negative || []) if (findL1Issues(s, [r]).length > 0) problems.push(`${r.id} negative DOES fire: ${s}`);
  }
  assertNoProblems(problems);
});

test("real L1 rules never fire on correct content (canonical texts and dialogue lines)", (t) => {
  if (!expressions) return t.skip(ex.reason || "expressions.json has no expressions array");
  if (!rules) return t.skip(l1.reason || "l1_transfer.json has no rules array");
  const validRules = rules.filter((r) => patternProblems(r.id, r.patterns).length === 0);
  const problems = [];
  for (const e of expressions) {
    const texts = [e.text, ...(Array.isArray(e.dialogue) ? e.dialogue.map((l) => l.text) : [])];
    for (const s of texts) {
      for (const r of findL1Issues(s, validRules)) problems.push(`${r.id} fires on ${e.id}: ${s}`);
    }
  }
  assertNoProblems(problems);
});

test("real L1 rules: expression_id points to an existing expression", (t) => {
  if (!expressions) return t.skip(ex.reason || "expressions.json has no expressions array");
  if (!rules) return t.skip(l1.reason || "l1_transfer.json has no rules array");
  const ids = new Set(expressions.map((e) => e.id));
  const problems = rules
    .filter((r) => r.expression_id !== null && r.expression_id !== undefined && !ids.has(r.expression_id))
    .map((r) => `${r.id}: unknown expression_id ${r.expression_id}`);
  assertNoProblems(problems);
});
