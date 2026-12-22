import { test } from "node:test";
import assert from "node:assert/strict";
import { normalize } from "../../public/js/core/normalize.js";

test("curly and odd apostrophes become '", () => {
  assert.equal(normalize("I’m"), "i'm");
  assert.equal(normalize("‘hi’"), "'hi'");
  assert.equal(normalize("Iʼm"), "i'm");
  assert.equal(normalize("I´m"), "i'm");
  assert.equal(normalize("I`m"), "i'm");
});

test("curly double quotes become \"", () => {
  assert.equal(normalize("“Hello”"), '"hello"');
});

test("lowercase, whitespace collapse and trim", () => {
  assert.equal(normalize("  I'M   IN\tSEVENTH\n\nHEAVEN  "), "i'm in seventh heaven");
  assert.equal(normalize("a  b"), "a b"); // non-breaking spaces
  assert.equal(normalize("   "), "");
});

test("Unicode NFC: decomposed letters are composed", () => {
  assert.equal(normalize("café"), "café");
  assert.equal(normalize("café"), normalize("café"));
});

test("Turkish capital İ becomes plain i (not i + combining dot)", () => {
  // plain JS: "İ".toLowerCase() === "i̇" (2 chars) — normalize fixes it
  assert.equal("İ".toLowerCase(), "i̇");
  assert.equal(normalize("İ'M IN SEVENTH HEAVEN"), "i'm in seventh heaven");
  assert.equal(normalize("İ’m all ears"), "i'm all ears");
  // decomposed form I + U+0307 gives the same result
  assert.equal(normalize("İ'm"), "i'm");
});

test("Turkish dotless ı becomes i; ASCII I stays i", () => {
  assert.equal(normalize("thınk"), "think");
  assert.equal(normalize("I THINK"), "i think");
});

test("null, undefined and numbers", () => {
  assert.equal(normalize(null), "");
  assert.equal(normalize(undefined), "");
  assert.equal(normalize(42), "42");
});

test("other Turkish letters are kept (lowercased)", () => {
  assert.equal(normalize("ŞÇĞÜÖ"), "şçğüö");
});
