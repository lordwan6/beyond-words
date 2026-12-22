import { test } from "node:test";
import assert from "node:assert/strict";
import { createStore, limitFeedback, MAX_SYNC_ATTEMPTS } from "../../public/js/core/store.js";
import { fakeStorage, fakeClock } from "../fixtures/helpers.js";

const FIELDS = [
  "id", "student", "type", "expression_id", "phase", "item_id", "answer",
  "correct", "auto_match", "feedback", "attempt_no", "ms", "ts", "v",
];

function newStore(opts = {}) {
  const storage = opts.storage ?? fakeStorage();
  const store = createStore({ storage, now: fakeClock(), appVersion: "1.0.0", ...opts });
  return { store, storage };
}

/** Backend that records calls; decide(id) → true (ok) / false (failed). */
function fakeBackend(decide = () => true, { delayMs = 0 } = {}) {
  const calls = [];
  return {
    calls,
    async saveEvents(events) {
      calls.push(events.map((e) => e.id));
      if (delayMs) await new Promise((r) => setTimeout(r, delayMs));
      const ok = [];
      const failed = [];
      for (const e of events) (decide(e) ? ok : failed).push(e.id);
      return { ok, failed };
    },
  };
}

test("setStudent / getStudent / clearStudent", () => {
  const { store, storage } = newStore();
  assert.equal(store.getStudent(), null);
  assert.equal(store.setStudent(" ogr-07 "), "OGR-07");
  assert.equal(store.getStudent(), "OGR-07");
  assert.equal(JSON.parse(storage.getItem("bw:student")), "OGR-07");
  assert.throws(() => store.setStudent("x"), /Invalid student code/);
  assert.equal(store.getStudent(), "OGR-07", "invalid code does not replace the current one");
  store.clearStudent();
  assert.equal(store.getStudent(), null);
  assert.equal(storage.getItem("bw:student"), null);
});

test("log() throws when no student is set", () => {
  const { store } = newStore();
  assert.throws(() => store.log({ type: "session_start" }), /No student/);
});

test("log() fills id, student, ts, v and null defaults for every field", () => {
  const { store } = newStore();
  store.setStudent("OGR-07");
  const e = store.log({ type: "card_view", expression_id: "e01", student: "HACK", id: "x", extra: 1 });
  assert.deepEqual(Object.keys(e), FIELDS, "all contract fields, in order, nothing else");
  assert.match(e.id, /^[A-Za-z0-9-]{16,40}$/);
  assert.equal(e.student, "OGR-07", "student cannot be overridden");
  assert.equal(e.type, "card_view");
  assert.equal(e.expression_id, "e01");
  for (const f of ["phase", "item_id", "answer", "correct", "auto_match", "feedback", "attempt_no", "ms"]) {
    assert.equal(e[f], null, `${f} defaults to null`);
  }
  assert.equal(e.ts, "2026-03-01T09:00:00.000Z");
  assert.equal(e.v, "1.0.0");
});

test("log() validates types", () => {
  const { store } = newStore();
  store.setStudent("OGR-07");
  assert.throws(() => store.log({ type: "nope" }), TypeError);
  assert.throws(() => store.log({}), TypeError);
  assert.throws(() => store.log(null), TypeError);
  assert.throws(() => store.log({ type: "test_a", phase: "mid" }), TypeError);
  assert.throws(() => store.log({ type: "quiz", correct: "yes" }), TypeError);
  assert.throws(() => store.log({ type: "quiz", auto_match: 1 }), TypeError);
  assert.throws(() => store.log({ type: "quiz", expression_id: 5 }), TypeError);
  assert.throws(() => store.log({ type: "quiz", attempt_no: 0 }), TypeError);
  assert.throws(() => store.log({ type: "quiz", attempt_no: 1.5 }), TypeError);
  assert.throws(() => store.log({ type: "quiz", ms: "12" }), TypeError);
  assert.throws(() => store.log({ type: "quiz", answer: {} }), TypeError);
  assert.throws(() => store.log({ type: "sentence", feedback: "not json" }), TypeError);
  assert.equal(store.events().length, 0, "nothing saved after errors");
});

test("log() cleans values: numeric answer, ms rounding, long answer", () => {
  const { store } = newStore();
  store.setStudent("OGR-07");
  const q = store.log({ type: "quiz", expression_id: "e01", answer: 2, correct: false, attempt_no: 3, ms: 1234.6 });
  assert.equal(q.answer, "2");
  assert.equal(q.ms, 1235);
  assert.equal(q.attempt_no, 3);
  assert.equal(store.log({ type: "quiz", ms: -5 }).ms, 0);
  const long = store.log({ type: "sentence", answer: "a".repeat(1500) });
  assert.equal(long.answer.length, 1000);
});

test("feedback: object is stringified; too long feedback is shortened to valid JSON <= 6000", () => {
  const { store } = newStore();
  store.setStudent("OGR-07");
  const small = store.log({ type: "sentence", feedback: { verdict: "correct", message_tr: "Harika!" } });
  assert.deepEqual(JSON.parse(small.feedback), { verdict: "correct", message_tr: "Harika!" });

  const huge = {
    source: "rule",
    verdict: "almost",
    message_tr: "ş".repeat(5000),
    better_version: "b".repeat(3000),
    l1_transfer: Array.from({ length: 30 }, () => ({ rule_id: null, wrong: "w".repeat(300), correct: "c".repeat(300), explanation_tr: "e".repeat(300) })),
  };
  const e = store.log({ type: "sentence", feedback: huge });
  assert.ok(e.feedback.length <= 6000);
  const back = JSON.parse(e.feedback);
  assert.equal(back.verdict, "almost", "short fields survive");
  assert.equal(back.source, "rule");
  assert.ok(back.message_tr.endsWith("…"));

  // JSON string input that is short enough stays exactly the same
  const s = JSON.stringify({ verdict: "correct", source: "rule" });
  assert.equal(store.log({ type: "sentence", feedback: s }).feedback, s);
});

test("limitFeedback edge cases", () => {
  assert.equal(limitFeedback(null), null);
  assert.equal(limitFeedback(undefined), null);
  assert.throws(() => limitFeedback(42), TypeError);
  const longString = JSON.stringify({ a: "x".repeat(7000) });
  const out = limitFeedback(longString);
  assert.ok(out.length <= 6000);
  assert.ok(JSON.parse(out).a.length < 7000);
  // a giant array of tiny items is cut too
  const many = limitFeedback({ items: Array.from({ length: 5000 }, (_, i) => i) });
  assert.ok(many.length <= 6000);
  JSON.parse(many);
});

test("persistence round-trip through storage", () => {
  const storage = fakeStorage();
  const a = newStore({ storage }).store;
  a.setStudent("OGR-07");
  const e1 = a.log({ type: "session_start" });
  const e2 = a.log({ type: "quiz", expression_id: "e02", answer: "1", correct: true });

  const keys = [...storage.data.keys()];
  assert.ok(keys.every((k) => k.startsWith("bw:")), "all keys start with bw:");

  const b = newStore({ storage }).store;
  assert.equal(b.getStudent(), "OGR-07");
  assert.deepEqual(b.events(), [e1, e2]);
  assert.equal(b.unsyncedCount(), 2);
});

test("events(filter) returns copies and filters by object or function", () => {
  const { store } = newStore();
  store.setStudent("OGR-07");
  store.log({ type: "card_view", expression_id: "e01" });
  store.log({ type: "quiz", expression_id: "e01", correct: true });
  store.setStudent("OGR-08");
  store.log({ type: "card_view", expression_id: "e02" });

  assert.equal(store.events().length, 3);
  assert.equal(store.events({ student: "OGR-07" }).length, 2);
  assert.equal(store.events({ student: "OGR-07", type: "quiz" }).length, 1);
  assert.equal(store.events({ type: "card_view", expression_id: undefined }).length, 2, "undefined values are ignored");
  assert.equal(store.events((e) => e.expression_id === "e02").length, 1);

  const copy = store.events()[0];
  copy.type = "changed";
  assert.equal(store.events()[0].type, "card_view", "changing a copy does not change the store");
});

test("corrupt storage data does not crash and is kept as a backup", () => {
  const storage = fakeStorage();
  storage.setItem("bw:events", "{broken");
  const { store } = newStore({ storage });
  assert.deepEqual(store.events(), []);
  assert.equal(storage.getItem("bw:events:corrupt"), "{broken");
  store.setStudent("OGR-07");
  store.log({ type: "session_start" });
  assert.equal(JSON.parse(storage.getItem("bw:events")).length, 1);
});

test("quota error: store keeps working in memory", () => {
  const storage = fakeStorage({ quotaChars: 1500 });
  const { store } = newStore({ storage });
  store.setStudent("OGR-07");
  for (let i = 0; i < 20; i++) store.log({ type: "card_view", expression_id: "e01" });
  assert.equal(store.events().length, 20, "all events still in memory");
  assert.equal(store.syncInfo().storageOk, false);
  assert.equal(store.unsyncedCount(), 20);
});

test("full disk: synced events are saved with compacted feedback (verdict kept)", async () => {
  const storage = fakeStorage({ quotaChars: 10000 });
  const { store } = newStore({ storage, backend: fakeBackend() });
  store.setStudent("OGR-07");
  const fb = { source: "rule", verdict: "correct", message_tr: "ç".repeat(2500) };
  for (let i = 0; i < 3; i++) store.log({ type: "sentence", expression_id: "e01", feedback: fb });
  await store.sync(); // now all 3 are in the cloud
  store.log({ type: "sentence", expression_id: "e02", feedback: fb }); // 4 full feedbacks do not fit
  assert.equal(store.syncInfo().storageOk, true, "compacted copy fits");
  assert.equal(store.events()[0].feedback.length > 2500, true, "memory keeps the full feedback");
  const saved = JSON.parse(storage.getItem("bw:events"));
  assert.equal(saved.length, 4);
  assert.deepEqual(JSON.parse(saved[0].feedback), { verdict: "correct", source: "rule", compacted: true });
  assert.ok(saved[3].feedback.length > 2500, "the unsynced event keeps its full feedback");
});

test("storage that throws on every call (e.g. blocked) → memory only", () => {
  const bad = {
    getItem() { throw new Error("SecurityError"); },
    setItem() { throw new Error("SecurityError"); },
    removeItem() { throw new Error("SecurityError"); },
  };
  const { store } = newStore({ storage: bad });
  store.setStudent("OGR-07");
  store.log({ type: "session_start" });
  store.clearStudent();
  assert.equal(store.events().length, 1);
  const mem = createStore({ storage: null, now: fakeClock() });
  mem.setStudent("OGR-07");
  mem.log({ type: "session_start" });
  assert.equal(mem.syncInfo().storageOk, false);
});

test("sync: no backend → no-op", async () => {
  const { store } = newStore();
  store.setStudent("OGR-07");
  store.log({ type: "session_start" });
  assert.deepEqual(await store.sync(), { sent: 0, failed: 0 });
  assert.equal(store.unsyncedCount(), 1);
});

test("sync: success marks events synced (state kept outside the event)", async () => {
  const backend = fakeBackend();
  const { store, storage } = newStore({ backend });
  store.setStudent("OGR-07");
  store.log({ type: "session_start" });
  store.log({ type: "card_view", expression_id: "e01" });
  assert.deepEqual(await store.sync(), { sent: 2, failed: 0 });
  assert.equal(store.unsyncedCount(), 0);
  assert.equal(store.syncInfo().synced, 2);
  assert.ok(!("synced" in store.events()[0]), "event object has no sync fields");
  assert.deepEqual(await store.sync(), { sent: 0, failed: 0 }, "nothing left to send");
  assert.equal(backend.calls.length, 1);
  // sync state persists
  const again = newStore({ storage }).store;
  assert.equal(again.unsyncedCount(), 0);
});

test("sync: batches of at most 400", async () => {
  const backend = fakeBackend();
  const { store } = newStore({ backend, storage: null });
  store.setStudent("OGR-07");
  for (let i = 0; i < 950; i++) store.log({ type: "card_view", expression_id: "e01" });
  const r = await store.sync();
  assert.deepEqual(r, { sent: 950, failed: 0 });
  assert.deepEqual(backend.calls.map((c) => c.length), [400, 400, 150]);
});

test("sync: partial failure, retries, dead after 5 failed attempts", async () => {
  let poisonId = null;
  const backend = fakeBackend((e) => e.id !== poisonId);
  const { store, storage } = newStore({ backend });
  store.setStudent("OGR-07");
  poisonId = store.log({ type: "session_start" }).id;
  store.log({ type: "card_view", expression_id: "e01" });

  assert.deepEqual(await store.sync(), { sent: 1, failed: 1 });
  assert.equal(store.unsyncedCount(), 1);
  for (let i = 2; i <= MAX_SYNC_ATTEMPTS; i++) {
    store.log({ type: "card_view", expression_id: "e01" }); // a good event, so the backend is "reachable"
    const r = await store.sync();
    assert.deepEqual(r, { sent: 1, failed: 1 });
  }
  const info = store.syncInfo();
  assert.equal(info.dead, 1);
  assert.equal(info.unsynced, 0);
  assert.equal(store.unsyncedCount(), 0);
  // dead events are not sent again
  const callsBefore = backend.calls.length;
  await store.sync();
  assert.equal(backend.calls.length, callsBefore);
  // events are still stored locally (nothing is deleted)
  assert.equal(store.events().length, 1 + MAX_SYNC_ATTEMPTS);
  // retryDead gives them another chance
  assert.equal(store.retryDead(), 1);
  assert.equal(store.unsyncedCount(), 1);
  assert.equal(newStore({ storage }).store.unsyncedCount(), 1, "retryDead is saved");
});

test("sync: total failure (offline) never kills events", async () => {
  const backend = fakeBackend(() => false);
  const { store } = newStore({ backend });
  store.setStudent("OGR-07");
  store.log({ type: "session_start" });
  for (let i = 0; i < 10; i++) assert.deepEqual(await store.sync(), { sent: 0, failed: 1 });
  assert.equal(store.syncInfo().dead, 0);
  assert.equal(store.unsyncedCount(), 1);
  store.setBackend(fakeBackend());
  assert.deepEqual(await store.sync(), { sent: 1, failed: 0 });
});

test("sync: backend that throws or returns garbage → never throws", async () => {
  const { store } = newStore();
  store.setStudent("OGR-07");
  store.log({ type: "session_start" });
  store.setBackend({ saveEvents: async () => { throw new Error("boom"); } });
  assert.deepEqual(await store.sync(), { sent: 0, failed: 1 });
  store.setBackend({ saveEvents: () => { throw new Error("sync boom"); } });
  assert.deepEqual(await store.sync(), { sent: 0, failed: 1 });
  store.setBackend({ saveEvents: async () => "nonsense" });
  assert.deepEqual(await store.sync(), { sent: 0, failed: 1 });
  store.setBackend({ saveEvents: async () => ({ ok: null }) });
  assert.deepEqual(await store.sync(), { sent: 0, failed: 1 });
  store.setBackend({});
  assert.deepEqual(await store.sync(), { sent: 0, failed: 0 });
  assert.equal(store.unsyncedCount(), 1);
});

test("sync: concurrent calls share one in-flight promise", async () => {
  const backend = fakeBackend(() => true, { delayMs: 20 });
  const { store } = newStore({ backend });
  store.setStudent("OGR-07");
  store.log({ type: "session_start" });
  const p1 = store.sync();
  const p2 = store.sync();
  assert.equal(p1, p2);
  const [r1, r2] = await Promise.all([p1, p2]);
  assert.deepEqual(r1, { sent: 1, failed: 0 });
  assert.equal(r1, r2);
  assert.equal(backend.calls.length, 1, "backend called once");
  // after it finishes a new sync can start
  store.log({ type: "card_view", expression_id: "e01" });
  const p3 = store.sync();
  assert.notEqual(p3, p1);
  assert.deepEqual(await p3, { sent: 1, failed: 0 });
});

test("events logged during a sync are sent next time", async () => {
  const backend = fakeBackend(() => true, { delayMs: 10 });
  const { store } = newStore({ backend });
  store.setStudent("OGR-07");
  store.log({ type: "session_start" });
  const p = store.sync();
  store.log({ type: "card_view", expression_id: "e01" });
  assert.deepEqual(await p, { sent: 1, failed: 0 });
  assert.equal(store.unsyncedCount(), 1);
  assert.deepEqual(await store.sync(), { sent: 1, failed: 0 });
});

test("backend receives copies (changing them does not change the store)", async () => {
  const backend = {
    async saveEvents(events) {
      for (const e of events) e.type = "mutated";
      return { ok: events.map((e) => e.id), failed: [] };
    },
  };
  const { store } = newStore({ backend });
  store.setStudent("OGR-07");
  store.log({ type: "session_start" });
  await store.sync();
  assert.equal(store.events()[0].type, "session_start");
});

test("two stores on the same storage (two tabs) do not lose each other's events", () => {
  const storage = fakeStorage();
  const tab1 = newStore({ storage }).store;
  const tab2 = newStore({ storage }).store;
  tab1.setStudent("OGR-07");
  tab2.setStudent("OGR-07");
  tab1.log({ type: "card_view", expression_id: "e01" });
  tab2.log({ type: "card_view", expression_id: "e02" });
  tab1.log({ type: "card_view", expression_id: "e03" });
  const saved = JSON.parse(storage.getItem("bw:events"));
  assert.equal(saved.length, 3);
});

test("injected makeId: bad or repeating ids fall back to a safe id", () => {
  const { store } = newStore({ makeId: () => "same-id-1234567890" });
  store.setStudent("OGR-07");
  const a = store.log({ type: "session_start" });
  const b = store.log({ type: "session_start" });
  assert.equal(a.id, "same-id-1234567890");
  assert.notEqual(b.id, a.id);
  const { store: s2 } = newStore({ makeId: () => "bad id!" });
  s2.setStudent("OGR-07");
  assert.match(s2.log({ type: "session_start" }).id, /^[A-Za-z0-9-]{16,40}$/);
});
