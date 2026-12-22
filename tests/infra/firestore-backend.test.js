import { test } from "node:test";
import assert from "node:assert/strict";
import { createFirestoreBackend, toFirestoreDoc, EVENT_FIELDS, BATCH_SIZE } from "../../public/js/firebase/firestore-backend.js";

const SERVER_TS = Object.freeze({ __serverTimestamp: true });

function makeEvent(n, extra = {}) {
  return {
    id: `evt-${String(n).padStart(12, "0")}`,
    student: "OGR-07",
    type: "quiz",
    expression_id: "e01",
    phase: null,
    item_id: null,
    answer: "2",
    correct: true,
    auto_match: null,
    feedback: null,
    attempt_no: 1,
    ms: 1200,
    ts: "2026-12-16T10:00:00.000Z",
    v: "0.1.0",
    ...extra,
  };
}

/** Sahte Firestore: failBatch(ops) / failDoc(id) bir hata döndürürse o işlem reddedilir. */
function makeFakeFs({ failBatch = () => null, failDoc = () => null, hangBatch = false, hangDoc = false } = {}) {
  const written = new Map();
  const calls = { batches: 0, batchSizes: [], setDoc: 0 };
  const fs = {
    doc: (db, col, id) => ({ col, id }),
    serverTimestamp: () => SERVER_TS,
    writeBatch: () => {
      const ops = [];
      return {
        set: (ref, data) => { ops.push({ ref, data }); },
        commit: () => {
          calls.batches++;
          calls.batchSizes.push(ops.length);
          if (hangBatch) return new Promise(() => {});
          const err = failBatch(ops);
          if (err) return Promise.reject(err);
          for (const o of ops) written.set(o.ref.id, { col: o.ref.col, data: o.data });
          return Promise.resolve();
        },
      };
    },
    setDoc: (ref, data) => {
      calls.setDoc++;
      if (hangDoc) return new Promise(() => {});
      const err = failDoc(ref.id, data);
      if (err) return Promise.reject(err);
      written.set(ref.id, { col: ref.col, data });
      return Promise.resolve();
    },
  };
  return { fs, written, calls };
}

function fbError(code) {
  const e = new Error(`fake ${code}`);
  e.code = code;
  return e;
}

test("batch success: all ok, one batch, collection 'events', doc id = event.id, server_ts added", async () => {
  const { fs, written, calls } = makeFakeFs();
  const backend = createFirestoreBackend({ db: {}, fs });
  const events = [makeEvent(1), makeEvent(2), makeEvent(3)];
  const res = await backend.saveEvents(events);
  assert.deepEqual(res, { ok: events.map((e) => e.id), failed: [] });
  assert.equal(calls.batches, 1);
  assert.equal(calls.setDoc, 0);
  for (const e of events) {
    const w = written.get(e.id);
    assert.equal(w.col, "events");
    assert.equal(w.data.id, e.id);
    assert.equal(w.data.server_ts, SERVER_TS);
  }
});

test("splits into batches of at most 400", async () => {
  const { fs, calls } = makeFakeFs();
  const backend = createFirestoreBackend({ db: {}, fs });
  const events = Array.from({ length: 401 }, (_, i) => makeEvent(i));
  const res = await backend.saveEvents(events);
  assert.equal(BATCH_SIZE, 400);
  assert.equal(res.ok.length, 401);
  assert.deepEqual(calls.batchSizes, [400, 1]);
});

test("batch failure → per-doc fallback with mixed results", async () => {
  const badId = makeEvent(2).id;
  const { fs, written, calls } = makeFakeFs({
    failBatch: () => fbError("permission-denied"),
    failDoc: (id) => (id === badId ? fbError("permission-denied") : null),
  });
  const backend = createFirestoreBackend({ db: {}, fs });
  const events = [makeEvent(1), makeEvent(2), makeEvent(3)];
  const res = await backend.saveEvents(events);
  assert.deepEqual(res.ok.sort(), [makeEvent(1).id, makeEvent(3).id].sort());
  assert.deepEqual(res.failed, [badId]);
  assert.equal(calls.setDoc, 3);
  assert.ok(!written.has(badId));
  assert.equal(written.get(makeEvent(1).id).data.server_ts, SERVER_TS);
});

test("strips non-contract fields and fills missing fields with null", async () => {
  const { fs, written } = makeFakeFs();
  const backend = createFirestoreBackend({ db: {}, fs });
  const e = makeEvent(1, { secret: "x", synced: true, _local: 1 });
  delete e.item_id;
  e.ms = undefined;
  await backend.saveEvents([e]);
  const data = written.get(e.id).data;
  assert.deepEqual(Object.keys(data).sort(), [...EVENT_FIELDS, "server_ts"].sort());
  assert.equal(data.item_id, null);
  assert.equal(data.ms, null);
  assert.ok(!("secret" in data));
});

test("toFirestoreDoc: rounds numbers, stringifies object feedback", () => {
  const d = toFirestoreDoc(makeEvent(1, { ms: 12.6, attempt_no: 2.0, feedback: { verdict: "correct" } }), () => SERVER_TS);
  assert.equal(d.ms, 13);
  assert.equal(d.attempt_no, 2);
  assert.equal(d.feedback, '{"verdict":"correct"}');
  const d2 = toFirestoreDoc(makeEvent(1, { ms: NaN }), () => SERVER_TS);
  assert.equal(d2.ms, null);
});

test("connection errors (unavailable) → everything failed, no per-doc storm", async () => {
  const { fs, calls } = makeFakeFs({ failBatch: () => fbError("unavailable") });
  const backend = createFirestoreBackend({ db: {}, fs });
  const events = Array.from({ length: 450 }, (_, i) => makeEvent(i));
  const res = await backend.saveEvents(events);
  assert.equal(res.ok.length, 0);
  assert.equal(res.failed.length, 450);
  assert.equal(calls.batches, 1);
  assert.equal(calls.setDoc, 0);
});

test("hanging commit (offline) → times out, all failed", async () => {
  const { fs } = makeFakeFs({ hangBatch: true });
  const backend = createFirestoreBackend({ db: {}, fs, timeoutMs: 30 });
  const res = await backend.saveEvents([makeEvent(1), makeEvent(2)]);
  assert.deepEqual(res, { ok: [], failed: [makeEvent(1).id, makeEvent(2).id] });
});

test("hanging per-doc writes time out individually", async () => {
  const { fs } = makeFakeFs({ failBatch: () => fbError("invalid-argument"), hangDoc: true });
  const backend = createFirestoreBackend({ db: {}, fs, timeoutMs: 30 });
  const res = await backend.saveEvents([makeEvent(1)]);
  assert.deepEqual(res, { ok: [], failed: [makeEvent(1).id] });
});

test("never throws: sync throws, bad input, missing ids", async () => {
  const throwingFs = {
    doc: () => { throw new Error("boom"); },
    serverTimestamp: () => SERVER_TS,
    writeBatch: () => { throw new Error("boom"); },
    setDoc: () => { throw new Error("boom"); },
  };
  const backend = createFirestoreBackend({ db: {}, fs: throwingFs });
  const res = await backend.saveEvents([makeEvent(1)]);
  assert.deepEqual(res, { ok: [], failed: [makeEvent(1).id] });

  const ok = createFirestoreBackend({ db: {}, fs: makeFakeFs().fs });
  assert.deepEqual(await ok.saveEvents(null), { ok: [], failed: [] });
  assert.deepEqual(await ok.saveEvents(undefined), { ok: [], failed: [] });
  const mixed = await ok.saveEvents([null, { id: 5 }, makeEvent(1)]);
  assert.deepEqual(mixed.ok, [makeEvent(1).id]);
  assert.deepEqual(mixed.failed, ["5"]);

  const noDeps = createFirestoreBackend({});
  assert.deepEqual(await noDeps.saveEvents([makeEvent(1)]), { ok: [], failed: [makeEvent(1).id] });
});

test("duplicate ids in one call are written once", async () => {
  const { fs, calls } = makeFakeFs();
  const backend = createFirestoreBackend({ db: {}, fs });
  const res = await backend.saveEvents([makeEvent(1), makeEvent(1)]);
  assert.deepEqual(res.ok, [makeEvent(1).id]);
  assert.deepEqual(calls.batchSizes, [1]);
});

test("navigator.onLine === false → all failed without calling Firestore", async () => {
  const desc = Object.getOwnPropertyDescriptor(globalThis, "navigator");
  Object.defineProperty(globalThis, "navigator", { value: { onLine: false }, configurable: true, writable: true });
  try {
    const { fs, calls } = makeFakeFs();
    const backend = createFirestoreBackend({ db: {}, fs });
    const res = await backend.saveEvents([makeEvent(1)]);
    assert.deepEqual(res, { ok: [], failed: [makeEvent(1).id] });
    assert.equal(calls.batches, 0);
  } finally {
    if (desc) Object.defineProperty(globalThis, "navigator", desc);
    else delete globalThis.navigator;
  }
});
