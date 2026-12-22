import { test } from "node:test";
import assert from "node:assert/strict";
import { compilePatterns, matchesExpression, matchesPatterns, findL1Issues } from "../../public/js/core/matcher.js";
import { loadFixture } from "../fixtures/helpers.js";

const { expressions } = loadFixture("expressions.json");
const { rules } = loadFixture("l1_transfer.json");

test("fixture expressions: every positive matches, every negative does not", () => {
  for (const e of expressions) {
    for (const s of e.match.positive) assert.ok(matchesExpression(s, e), `${e.id} should match: ${s}`);
    for (const s of e.match.negative) assert.ok(!matchesExpression(s, e), `${e.id} should NOT match: ${s}`);
  }
});

test("fixture L1 rules: positives fire, negatives do not", () => {
  for (const r of rules) {
    for (const s of r.positive) assert.ok(findL1Issues(s, [r]).length === 1, `${r.id} should fire: ${s}`);
    for (const s of r.negative) assert.equal(findL1Issues(s, [r]).length, 0, `${r.id} should NOT fire: ${s}`);
  }
});

test("compilePatterns uses flag i and caches per array", () => {
  const patterns = ["\\bin seventh heaven\\b", "\\bfoo\\b"];
  const a = compilePatterns(patterns);
  assert.equal(a.length, 2);
  assert.ok(a.every((re) => re instanceof RegExp && re.flags === "i"));
  assert.equal(compilePatterns(patterns), a, "same array → same cached RegExp[]");
  patterns[1] = "\\bbar\\b"; // changed array is recompiled
  const b = compilePatterns(patterns);
  assert.notEqual(b, a);
  assert.equal(b[1].source, "\\bbar\\b");
});

test("compilePatterns: non-array → [], invalid regex → clear error", () => {
  assert.deepEqual(compilePatterns(undefined), []);
  assert.throws(() => compilePatterns(["(unclosed"]), /Invalid pattern/);
});

test("matchesExpression never throws on bad input", () => {
  assert.equal(matchesExpression("text", { match: { patterns: ["(unclosed"] } }), false);
  assert.equal(matchesExpression("text", null), false);
  assert.equal(matchesExpression("text", {}), false);
  assert.equal(matchesExpression(null, expressions[0]), false);
  assert.equal(matchesExpression("", expressions[0]), false);
});

test("matching works on normalized text (case, curly quotes, Turkish İ)", () => {
  const expr = { match: { patterns: ["\\bi'm in seventh heaven\\b"] } };
  assert.ok(matchesExpression("I'M IN SEVENTH HEAVEN", expr));
  assert.ok(matchesExpression("I’m   in seventh\nheaven", expr));
  assert.ok(matchesExpression("İ'm in seventh heaven!", expr), "Turkish keyboard capital İ");
  assert.ok(!matchesExpression("I'm in seventh heavenly", expr));
});

test("repeated calls give the same result (no global-flag lastIndex state)", () => {
  const e = expressions[0];
  for (let i = 0; i < 5; i++) assert.ok(matchesExpression("I'm in seventh heaven", e));
});

test("findL1Issues returns the original rule objects in order", () => {
  const hits = findL1Issues("I am agree, it was a child toy and we made a party.", rules);
  assert.deepEqual(hits.map((r) => r.id), ["t01", "t02", "t03"]);
  assert.equal(hits[0], rules[0]);
  assert.deepEqual(findL1Issues("All good here.", rules), []);
  assert.deepEqual(findL1Issues("x", null), []);
});

test("matchesPatterns helper", () => {
  assert.ok(matchesPatterns("Hello World", ["world"]));
  assert.ok(!matchesPatterns("Hello", []));
});
