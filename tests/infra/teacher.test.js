import { test } from "node:test";
import assert from "node:assert/strict";
import { createTeacherApi, PAGE_SIZE } from "../../public/js/firebase/teacher.js";
import { EVENT_FIELDS } from "../../public/js/firebase/firestore-backend.js";

function makeEvents(n, type = "quiz") {
  return Array.from({ length: n }, (_, i) => ({
    id: `evt-${type}-${String(i).padStart(8, "0")}`,
    student: "OGR-01", type, expression_id: "e01", phase: null, item_id: null, answer: "1",
    correct: true, auto_match: null, feedback: null, attempt_no: 1, ms: 10,
    ts: new Date(Date.UTC(2026, 11, 1) + i * 1000).toISOString(), v: "0.1.0",
    server_ts: { seconds: 1 }, junk: "x",
  }));
}

/** Basit sahte Firestore sorgu motoru: where(==), orderBy, limit, startAfter(docSnap). */
function makeFakeDb({ collections = {}, getDocsError = null, setDocError = null } = {}) {
  const calls = { getDocs: [], setDoc: [] };
  const fs = {
    collection: (db, name) => ({ name }),
    doc: (db, col, id) => ({ col, id }),
    where: (field, op, value) => ({ kind: "where", field, op, value }),
    orderBy: (field) => ({ kind: "orderBy", field }),
    limit: (n) => ({ kind: "limit", n }),
    startAfter: (snap) => ({ kind: "startAfter", snap }),
    query: (col, ...constraints) => ({ col, constraints }),
    getDocs: async (q) => {
      calls.getDocs.push(q);
      if (getDocsError) throw getDocsError;
      let rows = [...(collections[q.col.name] || [])];
      let lim = Infinity;
      let after = null;
      for (const c of q.constraints) {
        if (c.kind === "where") rows = rows.filter((r) => r[c.field] === c.value);
        if (c.kind === "orderBy") rows.sort((a, b) => (a[c.field] < b[c.field] ? -1 : a[c.field] > b[c.field] ? 1 : 0));
        if (c.kind === "limit") lim = c.n;
        if (c.kind === "startAfter") after = c.snap;
      }
      if (after) rows = rows.slice(rows.findIndex((r) => r === after._row) + 1);
      rows = rows.slice(0, lim);
      return { docs: rows.map((r) => ({ id: r.id ?? r.event_id, _row: r, data: () => ({ ...r }) })) };
    },
    setDoc: async (ref, data) => {
      calls.setDoc.push({ ref, data });
      if (setDocError) throw setDocError;
    },
  };
  return { fs, calls };
}

function makeAuth({ signedInEmail = null, signInError = null } = {}) {
  const auth = { currentUser: signedInEmail ? { email: signedInEmail } : null };
  const calls = [];
  const authFns = {
    signInWithEmailAndPassword: async (a, email, password) => {
      calls.push(["signIn", email, password]);
      if (signInError) throw signInError;
      a.currentUser = { email };
      return { user: { email } };
    },
    signOut: async (a) => { calls.push(["signOut"]); a.currentUser = null; },
    onAuthStateChanged: (a, cb) => { cb(a.currentUser); return () => calls.push(["unsub"]); },
  };
  return { auth, authFns, calls };
}

function codeErr(code) { const e = new Error(code); e.code = code; return e; }

test("signIn / currentEmail / signOut", async () => {
  const { auth, authFns, calls } = makeAuth();
  const { fs } = makeFakeDb();
  const api = createTeacherApi({ auth, db: {}, fs, authFns });
  assert.equal(api.currentEmail(), null);
  assert.equal(await api.signIn("  ogretmen@example.com ", "secret"), "ogretmen@example.com");
  assert.deepEqual(calls[0], ["signIn", "ogretmen@example.com", "secret"]);
  assert.equal(api.currentEmail(), "ogretmen@example.com");
  let seen;
  const unsub = api.onAuthChange((e) => { seen = e; });
  assert.equal(seen, "ogretmen@example.com");
  unsub();
  await api.signOut();
  assert.equal(api.currentEmail(), null);
});

test("signIn errors are Turkish and keep the code", async () => {
  const { auth, authFns } = makeAuth({ signInError: codeErr("auth/invalid-credential") });
  const api = createTeacherApi({ auth, db: {}, fs: makeFakeDb().fs, authFns });
  await assert.rejects(api.signIn("a@b.c", "x"), (e) => e.message === "E-posta veya şifre hatalı." && e.code === "auth/invalid-credential");
  await assert.rejects(api.signIn("", "x"), /E-posta adresini girin/);
  await assert.rejects(api.signIn("a@b.c", ""), /Şifre girin/);

  const net = makeAuth({ signInError: codeErr("auth/network-request-failed") });
  const api2 = createTeacherApi({ auth: net.auth, db: {}, fs: makeFakeDb().fs, authFns: net.authFns });
  await assert.rejects(api2.signIn("a@b.c", "x"), /İnternet bağlantısı yok/);

  const unk = makeAuth({ signInError: codeErr("auth/something-new") });
  const api3 = createTeacherApi({ auth: unk.auth, db: {}, fs: makeFakeDb().fs, authFns: unk.authFns });
  await assert.rejects(api3.signIn("a@b.c", "x"), /Giriş yapılamadı \(auth\/something-new\)/);
});

test("not configured → Turkish error", async () => {
  const api = createTeacherApi({ auth: null, db: null, fs: null, authFns: null });
  assert.equal(api.currentEmail(), null);
  await assert.rejects(api.signIn("a@b.c", "x"), /Firebase yapılandırılmamış/);
  await assert.rejects(api.fetchEvents(), /Firebase yapılandırılmamış/);
  let seen = "unset";
  api.onAuthChange((e) => { seen = e; });
  assert.equal(seen, null);
});

test("fetchEvents requires sign-in", async () => {
  const { auth, authFns } = makeAuth();
  const api = createTeacherApi({ auth, db: {}, fs: makeFakeDb().fs, authFns });
  await assert.rejects(api.fetchEvents(), /Önce öğretmen olarak giriş yapın/);
});

test("fetchEvents paginates (orderBy ts + limit 500 + startAfter) and returns contract fields only", async () => {
  const events = makeEvents(PAGE_SIZE * 2 + 3).reverse(); // ters sırada sakla; orderBy düzeltmeli
  const { fs, calls } = makeFakeDb({ collections: { events } });
  const { auth, authFns } = makeAuth({ signedInEmail: "t@x.com" });
  const api = createTeacherApi({ auth, db: {}, fs, authFns });
  const out = await api.fetchEvents();
  assert.equal(PAGE_SIZE, 500);
  assert.equal(out.length, 1003);
  assert.equal(calls.getDocs.length, 3);
  assert.deepEqual(Object.keys(out[0]).sort(), [...EVENT_FIELDS].sort());
  const sorted = out.map((e) => e.ts);
  assert.deepEqual(sorted, [...sorted].sort());
  assert.equal(new Set(out.map((e) => e.id)).size, 1003, "no duplicates across pages");
  const first = calls.getDocs[0].constraints;
  assert.ok(first.some((c) => c.kind === "orderBy" && c.field === "ts"));
  assert.ok(first.some((c) => c.kind === "limit" && c.n === 500));
  assert.ok(!first.some((c) => c.kind === "startAfter"));
  assert.ok(calls.getDocs[1].constraints.some((c) => c.kind === "startAfter"));
});

test("fetchEvents({ type }) filters with where(type == X) before orderBy", async () => {
  const { fs, calls } = makeFakeDb({ collections: { events: [...makeEvents(3, "quiz"), ...makeEvents(2, "test_b")] } });
  const { auth, authFns } = makeAuth({ signedInEmail: "t@x.com" });
  const api = createTeacherApi({ auth, db: {}, fs, authFns });
  const out = await api.fetchEvents({ type: "test_b" });
  assert.equal(out.length, 2);
  assert.ok(out.every((e) => e.type === "test_b"));
  const c = calls.getDocs[0].constraints;
  assert.equal(c[0].kind, "where");
  assert.deepEqual([c[0].field, c[0].op, c[0].value], ["type", "==", "test_b"]);
  assert.equal(c[1].kind, "orderBy");
});

test("Firestore errors are translated to Turkish", async () => {
  const { auth, authFns } = makeAuth({ signedInEmail: "t@x.com" });
  const denied = createTeacherApi({ auth, db: {}, fs: makeFakeDb({ getDocsError: codeErr("permission-denied") }).fs, authFns });
  await assert.rejects(denied.fetchEvents(), (e) => /yetkiniz yok/.test(e.message) && e.code === "permission-denied");
  const idx = createTeacherApi({ auth, db: {}, fs: makeFakeDb({ getDocsError: codeErr("failed-precondition") }).fs, authFns });
  await assert.rejects(idx.fetchEvents({ type: "quiz" }), /dizini eksik/);
});

test("fetchReviews / saveReview", async () => {
  const reviews = [
    { event_id: "evt-b", decision: "reject", note: "yanlış", ts: "2026-12-02T00:00:00.000Z", teacher: "t@x.com" },
    { event_id: "evt-a", decision: "approve", note: "", ts: "2026-12-01T00:00:00.000Z", teacher: "t@x.com", extra: 1 },
  ];
  const { fs, calls } = makeFakeDb({ collections: { reviews } });
  const { auth, authFns } = makeAuth({ signedInEmail: "t@x.com" });
  const api = createTeacherApi({ auth, db: {}, fs, authFns });
  const list = await api.fetchReviews();
  assert.deepEqual(list.map((r) => r.event_id), ["evt-a", "evt-b"]);
  assert.deepEqual(Object.keys(list[0]).sort(), ["decision", "event_id", "note", "teacher", "ts"]);

  const r = await api.saveReview("evt-1234567890abcdef", "approve", "doğru");
  assert.equal(calls.setDoc.length, 1);
  assert.deepEqual(calls.setDoc[0].ref, { col: "reviews", id: "evt-1234567890abcdef" });
  assert.deepEqual(calls.setDoc[0].data, r);
  assert.equal(r.teacher, "t@x.com");
  assert.equal(r.decision, "approve");
  assert.match(r.ts, /^\d{4}-\d{2}-\d{2}T/);

  await assert.rejects(api.saveReview("evt-1", "maybe", ""), /approve/);
  await assert.rejects(api.saveReview("bad id!", "approve", ""), /Geçersiz olay/);
  await assert.rejects(api.saveReview("evt-1", "approve", "x".repeat(2001)), /en fazla/);
  const r2 = await api.saveReview("evt-2", "reject");
  assert.equal(r2.note, "");
});
