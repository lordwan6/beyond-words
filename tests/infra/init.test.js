import { test } from "node:test";
import assert from "node:assert/strict";
import { initFirebase, sdkUrl } from "../../public/js/firebase/init.js";

const CONFIG = { apiKey: "fake-key", authDomain: "demo.firebaseapp.com", projectId: "demo-bw", appId: "1:2:web:3" };

function silenceWarnings(t) {
  const orig = console.warn;
  console.warn = () => {};
  t.after(() => { console.warn = orig; });
}

/** Sahte CDN modülleri; her çağrı `log`a yazılır. */
function makeModules({ existingApp = null } = {}) {
  const log = [];
  const app = { name: "[DEFAULT]" };
  class ReCaptchaV3Provider { constructor(k) { this.kind = "v3"; this.key = k; } }
  class ReCaptchaEnterpriseProvider { constructor(k) { this.kind = "enterprise"; this.key = k; } }
  const fn = (name, ret) => (...args) => { log.push([name, ...args]); return typeof ret === "function" ? ret(...args) : ret; };
  const modules = {
    app: {
      getApps: fn("getApps", () => (existingApp ? [existingApp] : [])),
      initializeApp: fn("initializeApp", app),
    },
    firestore: {
      getFirestore: fn("getFirestore", { kind: "db" }),
      collection: () => {}, doc: () => {}, setDoc: () => {}, getDoc: () => {}, getDocs: () => {}, deleteDoc: () => {},
      writeBatch: () => {}, serverTimestamp: () => {}, query: () => {}, where: () => {}, orderBy: () => {},
      limit: () => {}, startAfter: () => {},
    },
    "app-check": {
      ReCaptchaV3Provider,
      ReCaptchaEnterpriseProvider,
      initializeAppCheck: fn("initializeAppCheck", { kind: "appcheck" }),
    },
    auth: {
      getAuth: fn("getAuth", { kind: "auth" }),
      signInWithEmailAndPassword: () => {}, signOut: () => {}, onAuthStateChanged: () => {},
    },
  };
  const imported = [];
  const importer = async (url) => {
    imported.push(url);
    const m = /firebasejs\/([^/]+)\/firebase-([a-z-]+)\.js$/.exec(url);
    if (!m || !modules[m[2]]) throw new Error(`unknown module ${url}`);
    return modules[m[2]];
  };
  return { modules, importer, imported, log, app };
}

test("null / incomplete config → null, nothing imported", async () => {
  const { importer, imported } = makeModules();
  assert.equal(await initFirebase({ config: null, importer }), null);
  assert.equal(await initFirebase({ config: undefined, importer }), null);
  assert.equal(await initFirebase({ config: { projectId: "x" }, importer }), null);
  assert.equal(await initFirebase(), null);
  assert.equal(imported.length, 0);
});

test("importer failure → null (never throws)", async (t) => {
  silenceWarnings(t);
  assert.equal(await initFirebase({ config: CONFIG, importer: async () => { throw new Error("network"); } }), null);
  assert.equal(await initFirebase({ config: CONFIG, importer: () => { throw new Error("sync throw"); } }), null);
});

test("hanging import → null after timeout", async (t) => {
  silenceWarnings(t);
  const res = await initFirebase({ config: CONFIG, importer: () => new Promise(() => {}), timeoutMs: 30 });
  assert.equal(res, null);
});

test("offline → null", async () => {
  const desc = Object.getOwnPropertyDescriptor(globalThis, "navigator");
  Object.defineProperty(globalThis, "navigator", { value: { onLine: false }, configurable: true, writable: true });
  try {
    const { importer, imported } = makeModules();
    assert.equal(await initFirebase({ config: CONFIG, importer }), null);
    assert.equal(imported.length, 0);
  } finally {
    if (desc) Object.defineProperty(globalThis, "navigator", desc);
    else delete globalThis.navigator;
  }
});

test("fake importer: returns services + fns; uses sdkVersion URLs; no App Check without siteKey", async () => {
  const { importer, imported, log, app } = makeModules();
  const fb = await initFirebase({ config: CONFIG, appCheck: { siteKey: null, provider: "recaptcha-v3", debug: false }, sdkVersion: "13.5.1", importer });
  assert.ok(fb);
  assert.equal(fb.app, app);
  assert.deepEqual(fb.db, { kind: "db" });
  assert.deepEqual(fb.auth, { kind: "auth" });
  assert.equal(fb.appCheck, null);
  for (const k of ["collection", "doc", "setDoc", "getDocs", "writeBatch", "serverTimestamp", "query", "where", "orderBy", "limit", "startAfter"]) {
    assert.equal(typeof fb.fs[k], "function", `fs.${k}`);
  }
  for (const k of ["signInWithEmailAndPassword", "signOut", "onAuthStateChanged"]) assert.equal(typeof fb.authFns[k], "function");
  assert.ok(imported.every((u) => u.startsWith("https://www.gstatic.com/firebasejs/13.5.1/firebase-")));
  assert.ok(!imported.some((u) => u.includes("app-check")));
  assert.ok(!log.some(([n]) => n === "initializeAppCheck"));
  const initCall = log.find(([n]) => n === "initializeApp");
  assert.deepEqual(initCall[1], CONFIG);
  assert.equal(sdkUrl("13.5.1", "auth"), "https://www.gstatic.com/firebasejs/13.5.1/firebase-auth.js");
});

test("App Check initialized (before Firestore) only when siteKey is set", async () => {
  const { importer, log, app } = makeModules();
  const fb = await initFirebase({ config: CONFIG, appCheck: { siteKey: "site-key-123", provider: "recaptcha-v3", debug: false }, importer });
  assert.ok(fb);
  const idx = (name) => log.findIndex(([n]) => n === name);
  assert.ok(idx("initializeAppCheck") >= 0);
  assert.ok(idx("initializeAppCheck") < idx("getFirestore"));
  const [, appArg, opts] = log[idx("initializeAppCheck")];
  assert.equal(appArg, app);
  assert.equal(opts.provider.kind, "v3");
  assert.equal(opts.provider.key, "site-key-123");
  assert.equal(opts.isTokenAutoRefreshEnabled, true);
  assert.deepEqual(fb.appCheck, { kind: "appcheck" });
});

test("App Check enterprise provider and debug token flag", async (t) => {
  t.after(() => { delete globalThis.FIREBASE_APPCHECK_DEBUG_TOKEN; });
  const { importer, log } = makeModules();
  await initFirebase({ config: CONFIG, appCheck: { siteKey: "k", provider: "recaptcha-enterprise", debug: true }, importer });
  const [, , opts] = log.find(([n]) => n === "initializeAppCheck");
  assert.equal(opts.provider.kind, "enterprise");
  assert.equal(globalThis.FIREBASE_APPCHECK_DEBUG_TOKEN, true);
});

test("App Check failure does not break Firestore", async (t) => {
  silenceWarnings(t);
  const { importer, modules } = makeModules();
  modules["app-check"].initializeAppCheck = () => { throw new Error("already-initialized"); };
  const fb = await initFirebase({ config: CONFIG, appCheck: { siteKey: "k" }, importer });
  assert.ok(fb);
  assert.equal(fb.appCheck, null);
  assert.ok(fb.db);
});

test("optional module: auth import failure → auth null, Firestore works; authEnabled false skips the import", async (t) => {
  silenceWarnings(t);
  const a = makeModules();
  const failingAuth = async (url) => { if (url.endsWith("firebase-auth.js")) throw new Error("blocked"); return a.importer(url); };
  const fb = await initFirebase({ config: CONFIG, importer: failingAuth });
  assert.ok(fb);
  assert.equal(fb.auth, null);
  assert.equal(fb.authFns, null);
  assert.ok(fb.db);

  const b = makeModules();
  const fb2 = await initFirebase({ config: CONFIG, importer: b.importer, authEnabled: false });
  assert.ok(fb2);
  assert.equal(fb2.auth, null);
  assert.ok(!b.imported.some((u) => u.endsWith("firebase-auth.js")));
  for (const u of a.imported.concat(b.imported)) assert.match(u, /\/firebase-(app|firestore|auth|app-check)\.js$/, "yalnızca gereken modüller yüklenir");
});

test("firestore import failure → null", async (t) => {
  silenceWarnings(t);
  const a = makeModules();
  const imp = async (url) => { if (url.endsWith("firebase-firestore.js")) throw new Error("x"); return a.importer(url); };
  assert.equal(await initFirebase({ config: CONFIG, importer: imp }), null);
});

test("existing app is reused (no second initializeApp)", async () => {
  const existing = { name: "[DEFAULT]", existing: true };
  const { importer, log } = makeModules({ existingApp: existing });
  const fb = await initFirebase({ config: CONFIG, importer });
  assert.equal(fb.app, existing);
  assert.ok(!log.some(([n]) => n === "initializeApp"));
});
