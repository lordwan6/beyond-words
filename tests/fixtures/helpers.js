// Shared helpers for the core tests (not a test file itself).
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { createContent } from "../../public/js/core/content.js";

const here = dirname(fileURLToPath(import.meta.url));

/** Read a fixture JSON file from tests/fixtures. */
export function loadFixture(name) {
  return JSON.parse(readFileSync(join(here, name), "utf8"));
}

/** Content object built from all fixtures. */
export function fixtureContent() {
  return createContent({
    expressions: loadFixture("expressions.json"),
    l1: loadFixture("l1_transfer.json"),
    test: loadFixture("test.json"),
    sus: loadFixture("sus.json"),
  });
}

/** In-memory localStorage replacement. Options let tests simulate a full disk. */
export function fakeStorage({ quotaChars = Infinity } = {}) {
  const data = new Map();
  return {
    data,
    getItem: (k) => (data.has(k) ? data.get(k) : null),
    setItem(k, v) {
      const s = String(v);
      let total = s.length;
      for (const [key, val] of data) if (key !== k) total += val.length;
      if (total > quotaChars) {
        const err = new Error("The quota has been exceeded.");
        err.name = "QuotaExceededError";
        throw err;
      }
      data.set(k, s);
    },
    removeItem: (k) => {
      data.delete(k);
    },
  };
}

/** Clock that moves forward 1 second on every call. */
export function fakeClock(start = "2026-03-01T09:00:00.000Z") {
  let t = Date.parse(start);
  return () => {
    const d = new Date(t);
    t += 1000;
    return d;
  };
}
