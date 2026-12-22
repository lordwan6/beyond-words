// public/sw.js, sahte bir service worker ortamında (node:vm) çalıştırılarak test edilir.
import { test } from "node:test";
import assert from "node:assert/strict";
import vm from "node:vm";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const SW_PATH = fileURLToPath(new URL("../../public/sw.js", import.meta.url));
const SOURCE = readFileSync(SW_PATH, "utf8");
const ORIGIN = "https://bw-demo.web.app";
const CACHE_VERSION = /const CACHE_VERSION = "([^"]+)"/.exec(SOURCE)[1];
const SDK_CACHE = /const SDK_CACHE = "([^"]+)"/.exec(SOURCE)[1];
const PRECACHE = [...(/const PRECACHE_URLS = \[([\s\S]*?)\];/.exec(SOURCE)[1]).matchAll(/"([^"]+)"/g)].map((m) => m[1]);

function makeEnv({ network = {} } = {}) {
  const handlers = {};
  const store = new Map();
  const fetchLog = [];
  const state = { offline: false, claimed: false, skipped: false };
  const abs = (input) => new URL(typeof input === "string" ? input : input.url, ORIGIN).href;

  class FakeRequest {
    constructor(input, init = {}) {
      this.url = abs(input);
      this.method = init.method || "GET";
      this.mode = init.mode || "cors";
      this.cache = init.cache || "default";
    }
  }
  class FakeCache {
    constructor() { this.map = new Map(); }
    async match(req, opts = {}) {
      const url = abs(req);
      if (this.map.has(url)) return this.map.get(url);
      if (opts.ignoreSearch) {
        const strip = (u) => { const x = new URL(u); x.search = ""; return x.href; };
        for (const [k, v] of this.map) if (strip(k) === strip(url)) return v;
      }
      return undefined;
    }
    async put(req, res) { this.map.set(abs(req), res); }
  }
  const caches = {
    async open(name) { if (!store.has(name)) store.set(name, new FakeCache()); return store.get(name); },
    async keys() { return [...store.keys()]; },
    async delete(name) { return store.delete(name); },
  };
  const resp = (url, status, body) => ({
    url, status, body, ok: status >= 200 && status < 300, redirected: false,
    type: url.startsWith(ORIGIN) ? "basic" : "cors",
    clone() { return resp(url, status, body); },
  });
  async function fetch(input) {
    const url = abs(input);
    fetchLog.push(url);
    if (state.offline) throw new TypeError("Failed to fetch");
    const u = new URL(url);
    const body = network[url] ?? (u.origin === ORIGIN ? network[u.pathname] : undefined);
    return body === undefined ? resp(url, 404, "not found") : resp(url, 200, body);
  }
  const ctx = {
    console, URL, Response, Promise, setTimeout, clearTimeout, Request: FakeRequest,
    caches, fetch,
    location: new URL(ORIGIN + "/sw.js"),
    clients: { claim: async () => { state.claimed = true; } },
    skipWaiting: () => { state.skipped = true; },
    addEventListener: (type, cb) => { handlers[type] = cb; },
  };
  ctx.self = ctx;
  vm.createContext(ctx);
  vm.runInContext(SOURCE, ctx, { filename: "sw.js" });

  async function lifecycle(type, extra = {}) {
    const waits = [];
    handlers[type]({ ...extra, waitUntil: (p) => waits.push(p) });
    await Promise.all(waits);
  }
  async function request(url, { mode = "cors", method = "GET" } = {}) {
    const waits = [];
    let responded = null;
    const event = {
      request: new FakeRequest(url, { mode, method }),
      respondWith: (p) => { responded = Promise.resolve(p); },
      waitUntil: (p) => waits.push(p),
    };
    handlers.fetch(event);
    const res = responded ? await responded : null;
    await Promise.all(waits);
    return { intercepted: !!responded, res };
  }
  return { handlers, store, caches, fetchLog, state, lifecycle, request, FakeCache };
}

function allPresentNetwork(except = []) {
  const n = {};
  for (const p of PRECACHE) if (!except.includes(p)) n[p] = `body of ${p}`;
  return n;
}

test("cache name is versioned (bw-v...) and precache list contains the app shell", () => {
  assert.match(CACHE_VERSION, /^bw-v\d+\.\d+\.\d+/);
  assert.ok(SDK_CACHE.startsWith("bw-"));
  for (const p of ["/", "/index.html", "/manifest.webmanifest", "/css/app.css", "/js/app.js", "/js/config.js",
    "/data/expressions.json", "/data/l1_transfer.json", "/data/test.json", "/data/sus.json",
    "/data/guide.json", "/data/extra.json", "/data/course.json",
    "/icons/icon-192.png", "/icons/icon-512.png", "/icons/icon-maskable-512.png", "/icons/apple-touch-icon.png"]) {
    assert.ok(PRECACHE.includes(p), `precache ${p}`);
  }
});

test("install precaches and tolerates missing files", async () => {
  const env = makeEnv({ network: allPresentNetwork(["/data/sus.json"]) });
  await env.lifecycle("install");
  const cache = env.store.get(CACHE_VERSION);
  assert.ok(cache);
  assert.equal((await cache.match("/index.html")).body, "body of /index.html");
  assert.equal(await cache.match("/data/sus.json"), undefined, "404 not cached");
  assert.equal(cache.map.size, PRECACHE.length - 1);
});

test("install survives being offline", async () => {
  const env = makeEnv();
  env.state.offline = true;
  await env.lifecycle("install");
});

test("activate deletes old bw- caches only, keeps SDK cache, claims clients", async () => {
  const env = makeEnv();
  for (const name of ["bw-v0.0.9", CACHE_VERSION, SDK_CACHE, "someone-else"]) await env.caches.open(name);
  await env.lifecycle("activate");
  assert.deepEqual((await env.caches.keys()).sort(), [CACHE_VERSION, SDK_CACHE, "someone-else"].sort());
  assert.ok(env.state.claimed);
});

test("SKIP_WAITING message → skipWaiting()", async () => {
  const env = makeEnv();
  await env.lifecycle("message", { data: { type: "SKIP_WAITING" } });
  assert.ok(env.state.skipped);
});

test("CACHE_URLS message caches same-origin + Firebase SDK, ignores other hosts", async () => {
  const sdk = "https://www.gstatic.com/firebasejs/13.5.1/firebase-app.js";
  const env = makeEnv({ network: { "/js/core/store.js": "store", [sdk]: "sdk", "https://evil.example/x.js": "x" } });
  await env.lifecycle("message", { data: { type: "CACHE_URLS", urls: [`${ORIGIN}/js/core/store.js`, sdk, "https://evil.example/x.js", `${ORIGIN}/__/firebase/init.json`] } });
  assert.equal((await env.store.get(CACHE_VERSION).match("/js/core/store.js")).body, "store");
  assert.equal((await env.store.get(SDK_CACHE).match(sdk)).body, "sdk");
  assert.ok(!env.fetchLog.includes("https://evil.example/x.js"));
  assert.ok(!env.fetchLog.some((u) => u.includes("/__/")));
});

test("network-only: Firestore / Auth / reCAPTCHA / POST / reserved paths are not intercepted", async () => {
  const env = makeEnv();
  for (const url of [
    "https://firestore.googleapis.com/google.firestore.v1.Firestore/Listen/channel?x=1",
    "https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=k",
    "https://www.google.com/recaptcha/api.js?render=k",
    "https://content-firebaseappcheck.googleapis.com/v1/projects/p/apps/a:exchangeRecaptchaV3Token",
    `${ORIGIN}/__/firebase/init.json`,
    `${ORIGIN}/sw.js`,
  ]) {
    const { intercepted } = await env.request(url);
    assert.equal(intercepted, false, url);
  }
  const post = await env.request(`${ORIGIN}/data/test.json`, { method: "POST" });
  assert.equal(post.intercepted, false);
  assert.equal(env.store.size, 0, "nothing cached");
});

test("Firebase SDK on gstatic: cache-first", async () => {
  const sdk = "https://www.gstatic.com/firebasejs/13.5.1/firebase-firestore.js";
  const env = makeEnv({ network: { [sdk]: "firestore-sdk" } });
  const a = await env.request(sdk);
  assert.ok(a.intercepted);
  assert.equal(a.res.body, "firestore-sdk");
  env.state.offline = true;
  const b = await env.request(sdk);
  assert.equal(b.res.body, "firestore-sdk");
  assert.equal(env.fetchLog.filter((u) => u === sdk).length, 1, "second hit served from cache");
});

test("same-origin GET: stale-while-revalidate", async () => {
  const env = makeEnv({ network: { "/data/test.json": "new" } });
  const cache = await env.caches.open(CACHE_VERSION);
  await cache.put("/data/test.json", { body: "old", status: 200, ok: true, type: "basic" });
  const first = await env.request(`${ORIGIN}/data/test.json`);
  assert.ok(first.intercepted);
  assert.equal(first.res.body, "old", "served from cache immediately");
  assert.equal((await cache.match("/data/test.json")).body, "new", "updated in background");

  const fresh = await env.request(`${ORIGIN}/js/app.js`);
  assert.equal(fresh.res.status, 404, "uncached + missing → network answer");
  assert.equal(await cache.match("/js/app.js"), undefined, "404 not cached");
});

test("offline navigation → cached /index.html; offline uncached asset → 503", async () => {
  const env = makeEnv({ network: allPresentNetwork() });
  await env.lifecycle("install");
  env.state.offline = true;
  const nav = await env.request(`${ORIGIN}/teacher`, { mode: "navigate" });
  assert.ok(nav.intercepted);
  assert.equal(nav.res.body, "body of /index.html");
  const navRoot = await env.request(`${ORIGIN}/?utm=1`, { mode: "navigate" });
  assert.equal(navRoot.res.body, "body of /");
  const asset = await env.request(`${ORIGIN}/js/unknown.js`);
  assert.equal(asset.res.status, 503);
});

test("Google Fonts are cache-first (and warmed by CACHE_URLS), so the design also works offline", async () => {
  const css = "https://fonts.googleapis.com/css2?family=Gabarito";
  const file = "https://fonts.gstatic.com/s/gabarito/v9/x.woff2";
  const env = makeEnv({ network: { [css]: "css", [file]: "font" } });
  await env.lifecycle("message", { data: { type: "CACHE_URLS", urls: [css] } });
  assert.equal((await env.request(file)).res.body, "font");
  env.state.offline = true;
  assert.equal((await env.request(css)).res.body, "css");
  assert.equal((await env.request(file)).res.body, "font");
  await env.lifecycle("activate");
  assert.ok((await env.caches.keys()).includes("bw-fonts"), "font cache survives an app update");
});
