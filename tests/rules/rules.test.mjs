// Firestore kurallarını gerçek emülatörde, uygulamanın kendi backend/teacher modülleriyle dener.
// Çalıştırma (bu klasörde, Java 21+ gerekir): npm install  →  npm test
import { test, before, after, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { pathToFileURL, fileURLToPath } from "node:url";
import { initializeTestEnvironment, assertSucceeds, assertFails } from "@firebase/rules-unit-testing";
import * as fs from "firebase/firestore";

const ROOT = process.env.BW_ROOT || fileURLToPath(new URL("../..", import.meta.url)).replace(/[\\/]$/, "");

const mod = (p) => import(pathToFileURL(`${ROOT}/${p}`).href);
const { createFirestoreBackend } = await mod("public/js/firebase/firestore-backend.js");
const { createTeacherApi } = await mod("public/js/firebase/teacher.js");
const { createStore } = await mod("public/js/core/store.js");

// Öğretmen adresi firestore.rules içindeki teacherEmails() listesinden okunur (ilk adres).
const RULES = readFileSync(`${ROOT}/firestore.rules`, "utf8");
const TEACHER = (RULES.match(/function teacherEmails\(\)\s*\{\s*return\s*\[\s*"([^"]+)"/) || [])[1];
if (!TEACHER) throw new Error("firestore.rules içinde öğretmen e-postası bulunamadı");
const upperFirst = (e) => e.charAt(0).toUpperCase() + e.slice(1, e.indexOf("@")) + e.slice(e.indexOf("@")).toUpperCase();
let env;

function memoryStorage() {
  const m = new Map();
  return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k) };
}

/** Uygulamanın kendi store'u ile gerçek olay kayıtları üretir. */
function realEvents() {
  const store = createStore({ storage: memoryStorage(), appVersion: "0.1.0" });
  store.setStudent("OGR-07");
  store.log({ type: "session_start" });
  store.log({ type: "card_view", expression_id: "e24" });
  store.log({ type: "quiz", expression_id: "e24", answer: "1", correct: true });
  store.log({ type: "sentence", expression_id: "e24", item_id: "e24p1", answer: "I was over the moon!", correct: true,
    auto_match: true, feedback: JSON.stringify({ source: "rule", verdict: "correct" }), attempt_no: 1 });
  store.log({ type: "test_a", expression_id: "e05", phase: "pre", item_id: "ta05", answer: "0", correct: true });
  store.log({ type: "test_b", expression_id: "e11", phase: "pre", item_id: "tb11", answer: "Once in a blue moon.", auto_match: true });
  store.log({ type: "survey", item_id: "sus01", answer: "4" });
  return store.events();
}

const studentDb = () => env.unauthenticatedContext().firestore();
const teacherDb = (email = TEACHER) => env.authenticatedContext("teacher-uid", { email, email_verified: true }).firestore();
const strangerDb = () => env.authenticatedContext("stranger-uid", { email: "baskasi@example.com", email_verified: true }).firestore();

function docFor(e, overrides = {}) {
  const d = { ...e, server_ts: fs.serverTimestamp(), ...overrides };
  for (const k of Object.keys(overrides)) if (overrides[k] === undefined) delete d[k];
  return d;
}

before(async () => {
  env = await initializeTestEnvironment({
    projectId: "demo-beyond-words",
    firestore: { rules: RULES, host: "127.0.0.1", port: 8080 },
  });
});
after(async () => { await env?.cleanup(); });
beforeEach(async () => { await env.clearFirestore(); });

test("kurallar derleniyor ve öğrenci geçerli olayları yazabiliyor (uygulamanın backend'i ile)", async () => {
  const backend = createFirestoreBackend({ db: studentDb(), fs });
  const events = realEvents();
  const res = await backend.saveEvents(events);
  assert.deepEqual(res.failed, []);
  assert.equal(res.ok.length, events.length);
});

test("aynı olayın tekrar gönderilmesi kabul ediliyor (yalnızca server_ts değişir)", async () => {
  const backend = createFirestoreBackend({ db: studentDb(), fs });
  const events = realEvents();
  await backend.saveEvents(events);
  const again = await backend.saveEvents(events);
  assert.deepEqual(again.failed, []);
  assert.equal(again.ok.length, events.length);
});

test("kaydedilmiş bir olayın içeriği değiştirilemiyor", async () => {
  const db = studentDb();
  const [e] = realEvents().filter((x) => x.type === "test_a");
  await assertSucceeds(fs.setDoc(fs.doc(db, "events", e.id), docFor(e)));
  await assertFails(fs.setDoc(fs.doc(db, "events", e.id), docFor(e, { answer: "3", correct: false })));
});

test("kurala uymayan olaylar reddediliyor", async () => {
  const db = studentDb();
  const e = realEvents().find((x) => x.type === "sentence");
  const bad = {
    "fazladan alan": { hacker: true },
    "eksik alan": { ms: undefined },
    "küçük harf öğrenci kodu": { student: "ogr-07" },
    "bilinmeyen tür": { type: "admin" },
    "bilinmeyen aşama": { phase: "final" },
    "1000 karakterden uzun cevap": { answer: "a".repeat(1001) },
    "6000 karakterden uzun geri bildirim": { feedback: "x".repeat(6001) },
    "correct metin": { correct: "true" },
    "attempt_no sıfır": { attempt_no: 0 },
    "istemci saatiyle server_ts": { server_ts: fs.Timestamp.now() },
  };
  for (const [name, overrides] of Object.entries(bad)) {
    await assertFails(fs.setDoc(fs.doc(db, "events", e.id), docFor(e, overrides))).catch((err) => {
      throw new Error(`"${name}" kabul edildi ama reddedilmeliydi: ${err.message}`);
    });
  }
  // Belge kimliği ile id alanı farklı
  await assertFails(fs.setDoc(fs.doc(db, "events", "ABCDEFGHIJKLMNOPQRST"), docFor(e)));
  // Sınır değerler kabul edilmeli
  await assertSucceeds(fs.setDoc(fs.doc(db, "events", e.id), docFor(e, { answer: "a".repeat(1000), feedback: "x".repeat(6000) })));
});

test("toplu yazmada tek bozuk olay diğerlerini engellemiyor", async () => {
  const backend = createFirestoreBackend({ db: studentDb(), fs });
  const events = realEvents();
  const broken = { ...events[0], id: "BROKENEVENT000000001", student: "kotu kod!" };
  const res = await backend.saveEvents([...events, broken]);
  assert.deepEqual(res.failed, [broken.id]);
  assert.equal(res.ok.length, events.length);
});

test("öğrenci ve başka hesaplar hiçbir olayı okuyamıyor, kimse silemiyor", async () => {
  const [e] = realEvents();
  await env.withSecurityRulesDisabled(async (ctx) => {
    await fs.setDoc(fs.doc(ctx.firestore(), "events", e.id), { ...e, server_ts: fs.serverTimestamp() });
  });
  for (const db of [studentDb(), strangerDb()]) {
    await assertFails(fs.getDoc(fs.doc(db, "events", e.id)));
    await assertFails(fs.getDocs(fs.collection(db, "events")));
  }
  await assertFails(fs.deleteDoc(fs.doc(studentDb(), "events", e.id)));
  await assertFails(fs.deleteDoc(fs.doc(teacherDb(), "events", e.id)));
});

test("öğretmen panelindeki sorgular çalışıyor (büyük harfli e-posta da öğretmen sayılıyor)", async () => {
  const events = realEvents();
  await createFirestoreBackend({ db: studentDb(), fs }).saveEvents(events);
  for (const email of [TEACHER, upperFirst(TEACHER)]) {
    const api = createTeacherApi({ auth: { currentUser: { email } }, db: teacherDb(email), fs, authFns: {} });
    const all = await api.fetchEvents();
    assert.equal(all.length, events.length);
    const onlyB = await api.fetchEvents({ type: "test_b" });
    assert.equal(onlyB.length, 1);
    assert.equal(onlyB[0].answer, "Once in a blue moon.");
  }
  const strangerApi = createTeacherApi({ auth: { currentUser: { email: "baskasi@example.com" } }, db: strangerDb(), fs, authFns: {} });
  await assert.rejects(strangerApi.fetchEvents());
});

test("değerlendirmeleri (onay/ret) yalnızca öğretmen yazıp okuyabiliyor", async () => {
  const api = createTeacherApi({ auth: { currentUser: { email: TEACHER } }, db: teacherDb(), fs, authFns: {} });
  await api.saveReview("EVENT0000000000000001", "approve", "güzel");
  await api.saveReview("EVENT0000000000000001", "reject", "fikrimi değiştirdim"); // güncelleme
  const reviews = await api.fetchReviews();
  assert.equal(reviews.length, 1);
  assert.equal(reviews[0].decision, "reject");

  const review = { event_id: "EVENT0000000000000002", decision: "approve", note: "", ts: new Date().toISOString(), teacher: TEACHER };
  await assertFails(fs.setDoc(fs.doc(studentDb(), "reviews", review.event_id), review));
  await assertFails(fs.setDoc(fs.doc(strangerDb(), "reviews", review.event_id), { ...review, teacher: "baskasi@example.com" }));
  await assertFails(fs.setDoc(fs.doc(teacherDb(), "reviews", review.event_id), { ...review, teacher: "sahte@example.com" }));
  await assertFails(fs.setDoc(fs.doc(teacherDb(), "reviews", review.event_id), { ...review, decision: "maybe" }));
  await assertFails(fs.getDocs(fs.collection(studentDb(), "reviews")));
});

test("tanımsız koleksiyonlara kimse yazamıyor", async () => {
  await assertFails(fs.setDoc(fs.doc(studentDb(), "students", "OGR-07"), { name: "x" }));
  await assertFails(fs.setDoc(fs.doc(teacherDb(), "settings", "main"), { open: true }));
});
