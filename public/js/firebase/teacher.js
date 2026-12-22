// Öğretmen API'si — yalnızca öğretmen (Firebase Auth e-posta/şifre) verileri okuyabilir.
// Firestore kuralları (firestore.rules) öğretmen e-postasını kontrol eder.
// Tüm hatalar Türkçe mesajlarla fırlatılır (arayüz doğrudan gösterebilir); err.code orijinal kodu taşır.

import { EVENT_FIELDS } from "./firestore-backend.js";

export const PAGE_SIZE = 500;
const MAX_PAGES = 400; // güvenlik sınırı: en fazla 200.000 belge
const DECISIONS = ["approve", "reject"];
const REVIEW_FIELDS = ["event_id", "decision", "note", "ts", "teacher"];
const NOTE_MAX = 2000;

const AUTH_MESSAGES = {
  "auth/invalid-credential": "E-posta veya şifre hatalı.",
  "auth/invalid-login-credentials": "E-posta veya şifre hatalı.",
  "auth/wrong-password": "E-posta veya şifre hatalı.",
  "auth/user-not-found": "E-posta veya şifre hatalı.",
  "auth/invalid-email": "Geçersiz e-posta adresi.",
  "auth/missing-password": "Şifre girin.",
  "auth/user-disabled": "Bu hesap devre dışı bırakılmış.",
  "auth/too-many-requests": "Çok fazla deneme yapıldı. Biraz bekleyip tekrar deneyin.",
  "auth/network-request-failed": "İnternet bağlantısı yok. Bağlantınızı kontrol edip tekrar deneyin.",
  "auth/operation-not-allowed": "E-posta/şifre ile giriş Firebase konsolunda etkin değil (docs/DEPLOY.md adım 4).",
  "auth/firebase-app-check-token-is-invalid": "App Check doğrulaması başarısız. Sayfayı yenileyip tekrar deneyin.",
};

const FIRESTORE_MESSAGES = {
  "permission-denied": "Bu verileri görme yetkiniz yok. E-posta adresiniz firestore.rules içindeki öğretmen listesinde mi?",
  "unauthenticated": "Oturumunuz kapanmış. Lütfen tekrar giriş yapın.",
  "unavailable": "Sunucuya ulaşılamadı. İnternet bağlantınızı kontrol edip tekrar deneyin.",
  "deadline-exceeded": "Sunucu zamanında cevap vermedi. Tekrar deneyin.",
  "resource-exhausted": "Günlük ücretsiz Firestore kotası doldu. Yarın tekrar deneyin.",
  "failed-precondition": "Firestore dizini eksik. Bilgisayarda `firebase deploy --only firestore:indexes` komutunu çalıştırın (birkaç dakika sürebilir).",
};

function fail(message, code, cause) {
  const err = new Error(message);
  if (code) err.code = code;
  if (cause) err.cause = cause;
  return err;
}

function authError(err) {
  const code = err?.code || "";
  return fail(AUTH_MESSAGES[code] || `Giriş yapılamadı (${code || err?.message || "bilinmeyen hata"}).`, code, err);
}

function dbError(err, action) {
  const code = err?.code || "";
  return fail(FIRESTORE_MESSAGES[code] || `${action} başarısız oldu (${code || err?.message || "bilinmeyen hata"}).`, code, err);
}

function pick(data, fields) {
  const out = {};
  for (const f of fields) out[f] = data?.[f] === undefined ? null : data[f];
  return out;
}

/**
 * @param {object} deps  initFirebase() sonucundan: { auth, db, fs, authFns }
 */
export function createTeacherApi({ auth, db, fs, authFns } = {}) {
  function requireReady() {
    if (!auth || !authFns || !db || !fs) {
      throw fail("Firebase yapılandırılmamış. Öğretmen paneli için çevrimiçi olmalı ve config.js doldurulmuş olmalı.", "not-configured");
    }
  }

  function currentEmail() {
    return auth?.currentUser?.email ?? null;
  }

  function requireTeacher() {
    requireReady();
    if (!auth.currentUser) throw fail("Önce öğretmen olarak giriş yapın.", "unauthenticated");
  }

  async function signIn(email, password) {
    requireReady();
    const e = typeof email === "string" ? email.trim() : "";
    if (!e) throw fail("E-posta adresini girin.", "auth/invalid-email");
    if (typeof password !== "string" || !password) throw fail("Şifre girin.", "auth/missing-password");
    try {
      const cred = await authFns.signInWithEmailAndPassword(auth, e, password);
      return cred?.user?.email ?? currentEmail() ?? e;
    } catch (err) {
      throw authError(err);
    }
  }

  async function signOut() {
    requireReady();
    try {
      await authFns.signOut(auth);
    } catch (err) {
      throw fail("Çıkış yapılamadı. Tekrar deneyin.", err?.code, err);
    }
  }

  /** Oturum değişikliklerini dinler: cb(email|null). Abonelikten çıkma fonksiyonu döner. */
  function onAuthChange(cb) {
    if (!auth || !authFns?.onAuthStateChanged) {
      cb(null);
      return () => {};
    }
    return authFns.onAuthStateChanged(auth, (user) => cb(user?.email ?? null));
  }

  async function fetchAll(collectionName, constraints, mapDoc, action) {
    const col = fs.collection(db, collectionName);
    const out = [];
    let last = null;
    for (let page = 0; page < MAX_PAGES; page++) {
      const parts = [...constraints, fs.limit(PAGE_SIZE)];
      if (last) parts.push(fs.startAfter(last));
      let snap;
      try {
        snap = await fs.getDocs(fs.query(col, ...parts));
      } catch (err) {
        throw dbError(err, action);
      }
      const docs = snap?.docs || [];
      for (const d of docs) out.push(mapDoc(d));
      if (docs.length < PAGE_SIZE) break;
      last = docs[docs.length - 1];
    }
    return out;
  }

  /** Tüm olayları zaman sırasıyla (ts) getirir. { type } verilirse sadece o türdeki olaylar. */
  async function fetchEvents({ type } = {}) {
    requireTeacher();
    const constraints = [];
    if (type) constraints.push(fs.where("type", "==", type));
    constraints.push(fs.orderBy("ts"));
    return fetchAll("events", constraints, (d) => pick(d.data(), EVENT_FIELDS), "Olaylar okunurken işlem");
  }

  async function fetchReviews() {
    requireTeacher();
    return fetchAll("reviews", [fs.orderBy("ts")], (d) => pick(d.data(), REVIEW_FIELDS), "Değerlendirmeler okunurken işlem");
  }

  /** Bir olay için onay/ret kaydeder (olay başına tek kayıt; tekrar kaydetmek günceller). */
  async function saveReview(eventId, decision, note = "") {
    requireTeacher();
    if (typeof eventId !== "string" || !/^[A-Za-z0-9-]{1,40}$/.test(eventId)) {
      throw fail("Geçersiz olay kimliği.", "invalid-argument");
    }
    if (!DECISIONS.includes(decision)) {
      throw fail("Karar \"approve\" (onayla) veya \"reject\" (reddet) olmalı.", "invalid-argument");
    }
    const text = note == null ? "" : String(note);
    if (text.length > NOTE_MAX) throw fail(`Not en fazla ${NOTE_MAX} karakter olabilir.`, "invalid-argument");
    const review = {
      event_id: eventId,
      decision,
      note: text,
      ts: new Date().toISOString(),
      teacher: currentEmail(),
    };
    try {
      await fs.setDoc(fs.doc(db, "reviews", eventId), review);
    } catch (err) {
      throw dbError(err, "Değerlendirme kaydı");
    }
    return review;
  }

  return { signIn, signOut, currentEmail, onAuthChange, fetchEvents, fetchReviews, saveReview };
}
