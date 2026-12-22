// Firebase başlatma — SDK modülleri yalnızca yapılandırma varsa CDN'den dinamik olarak yüklenir.
// Hiçbir durumda hata fırlatmaz: Firebase kullanılamıyorsa null döner ve uygulama yerel modda çalışır.
//
// Dönen nesne:
//   { app, db, auth, appCheck, sdkVersion,
//     fs:      { collection, doc, setDoc, getDoc, getDocs, deleteDoc, writeBatch, serverTimestamp,
//                query, where, orderBy, limit, startAfter },
//     authFns: { signInWithEmailAndPassword, signOut, onAuthStateChanged } | null }
// auth (ve authFns) isteğe bağlıdır: modülü yüklenemezse null olur, Firestore yine çalışır.

const DEFAULT_SDK_VERSION = "13.5.1";
const LOCAL_HOSTS = new Set(["localhost", "127.0.0.1", "[::1]", "::1"]);

export function sdkUrl(sdkVersion, name) {
  return `https://www.gstatic.com/firebasejs/${sdkVersion}/firebase-${name}.js`;
}

function isOffline() {
  const nav = globalThis.navigator;
  return !!nav && nav.onLine === false;
}

function isLocalHost() {
  const host = globalThis.location?.hostname;
  return typeof host === "string" && (LOCAL_HOSTS.has(host) || host.endsWith(".localhost"));
}

function warn(...args) {
  try { console.warn("[firebase]", ...args); } catch { /* yoksay */ }
}

function withTimeout(promise, ms, label) {
  if (!ms || ms <= 0) return promise;
  let timer;
  const timeout = new Promise((_, reject) => {
    timer = setTimeout(() => reject(new Error(`${label}: zaman aşımı (${ms} ms)`)), ms);
  });
  return Promise.race([promise, timeout]).finally(() => clearTimeout(timer));
}

function isUsableConfig(config) {
  return !!config && typeof config === "object" &&
    typeof config.apiKey === "string" && config.apiKey.length > 0 &&
    typeof config.projectId === "string" && config.projectId.length > 0;
}

/**
 * @param {object} opts
 * @param {object|null} opts.config      FIREBASE_CONFIG (null → yerel mod → null döner)
 * @param {object|null} [opts.appCheck]  APP_CHECK ({ siteKey, provider, debug }); siteKey yoksa App Check başlatılmaz
 * @param {string} [opts.sdkVersion]     FIREBASE_SDK_VERSION
 * @param {(url:string)=>Promise<object>} [opts.importer]  testlerde sahte modül vermek için
 * @param {boolean} [opts.authEnabled=true]  false → Auth modülü hiç yüklenmez
 * @param {number} [opts.timeoutMs=15000]    CDN yüklemesi için üst süre
 * @returns {Promise<null|object>}
 */
export async function initFirebase({
  config,
  appCheck = null,
  sdkVersion = DEFAULT_SDK_VERSION,
  importer = (url) => import(url),
  authEnabled = true,
  timeoutMs = 15000,
} = {}) {
  try {
    if (!isUsableConfig(config)) return null;
    if (isOffline()) return null;
    const v = sdkVersion || DEFAULT_SDK_VERSION;
    const load = (name) => withTimeout(Promise.resolve().then(() => importer(sdkUrl(v, name))), timeoutMs, `firebase-${name}`);

    // Zorunlu modüller: app + firestore. Biri yüklenemezse → null (yerel mod).
    let appMod, fsMod;
    try {
      [appMod, fsMod] = await Promise.all([load("app"), load("firestore")]);
    } catch (err) {
      warn("Firebase SDK yüklenemedi, yerel modda devam ediliyor.", err?.message || err);
      return null;
    }

    const apps = typeof appMod.getApps === "function" ? appMod.getApps() : [];
    const app = apps.length ? apps[0] : appMod.initializeApp(config);

    // App Check, diğer servisler ilk isteklerini yapmadan önce başlatılmalı.
    let appCheckInstance = null;
    if (appCheck && typeof appCheck.siteKey === "string" && appCheck.siteKey.length > 0) {
      try {
        const acMod = await load("app-check");
        const debug = appCheck.debug || isLocalHost();
        if (debug) {
          // true → SDK konsola bir debug token yazar; string → o token kullanılır.
          globalThis.FIREBASE_APPCHECK_DEBUG_TOKEN = typeof appCheck.debug === "string" ? appCheck.debug : true;
        }
        const Provider = appCheck.provider === "recaptcha-enterprise"
          ? acMod.ReCaptchaEnterpriseProvider
          : acMod.ReCaptchaV3Provider;
        appCheckInstance = acMod.initializeAppCheck(app, {
          provider: new Provider(appCheck.siteKey),
          isTokenAutoRefreshEnabled: true,
        });
      } catch (err) {
        // Örn. "already-initialized" (ikinci çağrı) ya da yükleme hatası: Firestore yine çalışabilir.
        warn("App Check başlatılamadı.", err?.message || err);
      }
    }

    const db = fsMod.getFirestore(app);
    const fs = {
      collection: fsMod.collection,
      doc: fsMod.doc,
      setDoc: fsMod.setDoc,
      getDoc: fsMod.getDoc,
      getDocs: fsMod.getDocs,
      deleteDoc: fsMod.deleteDoc,
      writeBatch: fsMod.writeBatch,
      serverTimestamp: fsMod.serverTimestamp,
      query: fsMod.query,
      where: fsMod.where,
      orderBy: fsMod.orderBy,
      limit: fsMod.limit,
      startAfter: fsMod.startAfter,
    };

    // İsteğe bağlı modül: hata olursa sadece giriş çalışmaz.
    const [authRes] = await Promise.allSettled([
      authEnabled ? load("auth") : Promise.resolve(null),
    ]);

    let auth = null, authFns = null;
    if (authRes.status === "fulfilled" && authRes.value) {
      try {
        const m = authRes.value;
        auth = m.getAuth(app);
        authFns = {
          signInWithEmailAndPassword: m.signInWithEmailAndPassword,
          signOut: m.signOut,
          onAuthStateChanged: m.onAuthStateChanged,
        };
      } catch (err) {
        warn("Auth başlatılamadı.", err?.message || err);
        auth = null; authFns = null;
      }
    } else if (authRes.status === "rejected") {
      warn("Auth modülü yüklenemedi.", authRes.reason?.message || authRes.reason);
    }

    return { app, db, auth, appCheck: appCheckInstance, sdkVersion: v, fs, authFns };
  } catch (err) {
    warn("Firebase başlatılamadı, yerel modda devam ediliyor.", err?.message || err);
    return null;
  }
}
