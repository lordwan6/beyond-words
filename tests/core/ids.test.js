import { test } from "node:test";
import assert from "node:assert/strict";
import { normalizeStudentCode, makeId, seededRng, shuffle } from "../../public/js/core/ids.js";

test("normalizeStudentCode trims, uppercases and validates", () => {
  assert.equal(normalizeStudentCode(" ogr-07 "), "OGR-07");
  assert.equal(normalizeStudentCode("ABC"), "ABC");
  assert.equal(normalizeStudentCode("AB"), null, "too short");
  assert.equal(normalizeStudentCode("A".repeat(21)), null, "too long");
  assert.equal(normalizeStudentCode("OGR 07"), null, "inner space");
  assert.equal(normalizeStudentCode("ÖĞR-07"), null, "Turkish letters not allowed");
  assert.equal(normalizeStudentCode("ogr_07"), null);
  assert.equal(normalizeStudentCode(null), null);
  assert.equal(normalizeStudentCode(123), null);
});

test("makeId: 20 chars, [A-Za-z0-9], unique", () => {
  const seen = new Set();
  for (let i = 0; i < 2000; i++) {
    const id = makeId();
    assert.match(id, /^[A-Za-z0-9]{20}$/);
    seen.add(id);
  }
  assert.equal(seen.size, 2000);
});

test("makeId falls back to rng when crypto is missing", () => {
  const desc = Object.getOwnPropertyDescriptor(globalThis, "crypto");
  if (!desc || !desc.configurable) return; // cannot simulate here
  Object.defineProperty(globalThis, "crypto", { value: undefined, configurable: true, writable: true });
  try {
    const a = makeId(seededRng("x"));
    const b = makeId(seededRng("x"));
    assert.match(a, /^[A-Za-z0-9]{20}$/);
    assert.equal(a, b, "same seeded rng → same id");
    assert.match(makeId(), /^[A-Za-z0-9]{20}$/, "Math.random fallback");
  } finally {
    Object.defineProperty(globalThis, "crypto", desc);
  }
  assert.ok(globalThis.crypto.getRandomValues, "crypto restored");
});

test("seededRng is deterministic and in [0,1)", () => {
  const a = seededRng("OGR-07:pre:A");
  const b = seededRng("OGR-07:pre:A");
  const c = seededRng("OGR-07:post:A");
  const seqA = Array.from({ length: 100 }, a);
  const seqB = Array.from({ length: 100 }, b);
  const seqC = Array.from({ length: 100 }, c);
  assert.deepEqual(seqA, seqB);
  assert.notDeepEqual(seqA, seqC);
  assert.ok(seqA.every((x) => x >= 0 && x < 1));
  // rough uniformity check
  const mean = seqA.reduce((s, x) => s + x, 0) / seqA.length;
  assert.ok(mean > 0.35 && mean < 0.65);
});

test("shuffle returns a new permutation and does not mutate", () => {
  const arr = [1, 2, 3, 4, 5, 6];
  const out = shuffle(arr, seededRng("s"));
  assert.deepEqual(arr, [1, 2, 3, 4, 5, 6]);
  assert.deepEqual([...out].sort(), arr);
  assert.deepEqual(shuffle(arr, seededRng("s")), out);
  assert.deepEqual(shuffle(null), []);
});
