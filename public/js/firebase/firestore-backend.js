// Firestore "backend" — store.js'in sync() fonksiyonunun kullandığı sözleşme (contracts §6):
//   saveEvents(events) -> Promise<{ ok: string[], failed: string[] }>   // asla hata fırlatmaz
//
// Olaylar "events" koleksiyonuna, belge kimliği = event.id olacak şekilde yazılır; sunucu zamanı
// (server_ts) eklenir. Önce toplu yazma (writeBatch, en fazla 400 belge) denenir; bir toplu yazma
// reddedilirse (ör. tek bir geçersiz belge yüzünden) belgeler tek tek yazılıp ayrı ayrı sınıflandırılır.
// Bağlantı yoksa / zaman aşımı olursa kalan her şey "failed" sayılır (bir sonraki sync'te tekrar denenir).

export const EVENT_FIELDS = Object.freeze([
  "id", "student", "type", "expression_id", "phase", "item_id", "answer",
  "correct", "auto_match", "feedback", "attempt_no", "ms", "ts", "v",
]);

export const BATCH_SIZE = 400;
const COLLECTION = "events";
// Bu hata kodlarında tek tek denemek anlamsız (bağlantı yok / kota dolu): kalan her şey failed.
const STOP_CODES = new Set(["unavailable", "deadline-exceeded", "resource-exhausted", "cancelled", "timeout"]);

class TimeoutError extends Error {
  constructor(ms) {
    super(`Firestore yazma işlemi ${ms} ms içinde tamamlanmadı`);
    this.code = "timeout";
  }
}

function withTimeout(promise, ms) {
  if (!ms || ms <= 0) return promise;
  let timer;
  const t = new Promise((_, reject) => { timer = setTimeout(() => reject(new TimeoutError(ms)), ms); });
  return Promise.race([promise, t]).finally(() => clearTimeout(timer));
}

function normalizeNumber(v) {
  if (typeof v !== "number") return v;
  return Number.isFinite(v) ? Math.round(v) : null;
}

/** Sadece sözleşme alanlarını alır; eksik/undefined alanlar null olur. */
export function toFirestoreDoc(event, serverTimestamp) {
  const out = {};
  for (const key of EVENT_FIELDS) {
    const val = event[key];
    out[key] = val === undefined ? null : val;
  }
  out.attempt_no = normalizeNumber(out.attempt_no);
  out.ms = normalizeNumber(out.ms);
  if (out.feedback !== null && typeof out.feedback === "object") {
    try { out.feedback = JSON.stringify(out.feedback); } catch { out.feedback = null; }
  }
  out.server_ts = serverTimestamp();
  return out;
}

function hasValidId(e) {
  return !!e && typeof e === "object" && typeof e.id === "string" && e.id.length > 0;
}

function isOffline() {
  const nav = globalThis.navigator;
  return !!nav && nav.onLine === false;
}

/**
 * @param {object} deps
 * @param {object} deps.db   Firestore örneği (initFirebase().db)
 * @param {object} deps.fs   initFirebase().fs (collection, doc, setDoc, writeBatch, serverTimestamp)
 * @param {number} [deps.timeoutMs=20000]  tek bir commit/setDoc için üst süre
 */
export function createFirestoreBackend({ db, fs, timeoutMs = 20000 } = {}) {
  const ref = (id) => fs.doc(db, COLLECTION, id);

  async function writeOne(event) {
    await withTimeout(fs.setDoc(ref(event.id), toFirestoreDoc(event, fs.serverTimestamp)), timeoutMs);
  }

  async function writeBatchOf(chunk) {
    const batch = fs.writeBatch(db);
    for (const e of chunk) batch.set(ref(e.id), toFirestoreDoc(e, fs.serverTimestamp));
    await withTimeout(batch.commit(), timeoutMs);
  }

  async function saveEvents(events) {
    const ok = [];
    const failed = [];
    try {
      const list = Array.isArray(events) ? events : [];
      const valid = [];
      const seen = new Set();
      for (const e of list) {
        if (!hasValidId(e)) {
          failed.push(e && e.id != null ? String(e.id) : "");
          continue;
        }
        if (seen.has(e.id)) continue; // aynı olay iki kez gönderilmez
        seen.add(e.id);
        valid.push(e);
      }
      if (!valid.length) return { ok, failed: failed.filter(Boolean) };
      if (!db || !fs || isOffline()) {
        for (const e of valid) failed.push(e.id);
        return { ok, failed: failed.filter(Boolean) };
      }

      for (let i = 0; i < valid.length; i += BATCH_SIZE) {
        const chunk = valid.slice(i, i + BATCH_SIZE);
        try {
          await writeBatchOf(chunk);
          for (const e of chunk) ok.push(e.id);
          continue;
        } catch (err) {
          if (STOP_CODES.has(err?.code)) {
            // Bağlantı / kota sorunu: bu ve sonraki tüm olaylar bir sonraki sync'e kalır.
            for (const e of valid.slice(i)) failed.push(e.id);
            break;
          }
        }
        // Toplu yazma reddedildi (ör. kurallara uymayan tek belge): tek tek dene.
        const results = await Promise.allSettled(chunk.map((e) => writeOne(e)));
        results.forEach((r, j) => (r.status === "fulfilled" ? ok : failed).push(chunk[j].id));
      }
    } catch (err) {
      // Beklenmeyen durum: henüz sınıflandırılmamış olaylar failed sayılır.
      try {
        const done = new Set([...ok, ...failed]);
        for (const e of Array.isArray(events) ? events : []) {
          if (hasValidId(e) && !done.has(e.id)) { failed.push(e.id); done.add(e.id); }
        }
      } catch { /* yoksay */ }
    }
    return { ok, failed: failed.filter(Boolean) };
  }

  return { saveEvents };
}
