// pwa.js tarayıcıya özeldir; burada window / navigator sahte nesnelerle taklit edilir.
import { test, before } from "node:test";
import assert from "node:assert/strict";

const windowListeners = {};
let mediaMatches = false;
const fakeWindow = {
  addEventListener: (type, cb) => { (windowListeners[type] ||= []).push(cb); },
  matchMedia: () => ({ matches: mediaMatches }),
};
let fakeNav = { userAgent: "Mozilla/5.0 (Linux; Android 14) Chrome/140", platform: "Linux armv8l", maxTouchPoints: 5 };

let pwa;
before(async () => {
  globalThis.window = fakeWindow;
  Object.defineProperty(globalThis, "navigator", { get: () => fakeNav, configurable: true });
  pwa = await import("../../public/js/pwa.js");
});

function fire(type, event = {}) {
  for (const cb of windowListeners[type] || []) cb(event);
}

test("unsupported → available (beforeinstallprompt captured) → promptInstall accepted → installed", async () => {
  assert.equal(pwa.getInstallState(), "unsupported");
  assert.equal(await pwa.promptInstall(), "unavailable");

  const states = [];
  const unsub = pwa.onInstallStateChange((s) => states.push(s));
  let prevented = false;
  let prompted = false;
  fire("beforeinstallprompt", {
    preventDefault: () => { prevented = true; },
    prompt: async () => { prompted = true; },
    userChoice: Promise.resolve({ outcome: "accepted" }),
  });
  assert.ok(prevented, "browser mini-infobar suppressed");
  assert.equal(pwa.getInstallState(), "available");
  assert.equal(await pwa.promptInstall(), "accepted");
  assert.ok(prompted);
  assert.equal(pwa.getInstallState(), "installed");
  assert.deepEqual(states, ["available", "installed"]);
  unsub();
});

test("isIOS / isStandalone detection", () => {
  const saved = fakeNav;
  try {
    fakeNav = { userAgent: "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) Safari/604.1", platform: "iPhone" };
    assert.equal(pwa.isIOS(), true);
    fakeNav = { userAgent: "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) Safari/605.1.15", platform: "MacIntel", maxTouchPoints: 5 };
    assert.equal(pwa.isIOS(), true, "iPadOS");
    fakeNav = { userAgent: "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)", platform: "MacIntel", maxTouchPoints: 0 };
    assert.equal(pwa.isIOS(), false);
    fakeNav = { userAgent: "x", standalone: true };
    assert.equal(pwa.isStandalone(), true);
    fakeNav = { userAgent: "x" };
    mediaMatches = true;
    assert.equal(pwa.isStandalone(), true);
  } finally {
    fakeNav = saved;
    mediaMatches = false;
  }
});

test("registerServiceWorker: null without support; registers /sw.js and reports waiting update", async () => {
  assert.equal(await pwa.registerServiceWorker(), null);

  const saved = fakeNav;
  const posted = [];
  const swListeners = {};
  const reg = {
    waiting: { postMessage: (m) => posted.push(m) },
    installing: null,
    addEventListener: () => {},
  };
  const registered = [];
  fakeNav = {
    ...saved,
    serviceWorker: {
      controller: { postMessage: (m) => posted.push(m) },
      register: async (url, opts) => { registered.push([url, opts]); return reg; },
      addEventListener: (type, cb) => { (swListeners[type] ||= []).push(cb); },
    },
  };
  try {
    let applyUpdate = null;
    const r = await pwa.registerServiceWorker({ onUpdate: (fn) => { applyUpdate = fn; } });
    assert.equal(r, reg);
    assert.deepEqual(registered, [["/sw.js", { scope: "/" }]]);
    assert.equal(typeof applyUpdate, "function", "waiting worker + controller → update offered");
    applyUpdate();
    assert.ok(posted.some((m) => m.type === "SKIP_WAITING"));
  } finally {
    fakeNav = saved;
  }
});

test("registerServiceWorker never throws", async () => {
  const saved = fakeNav;
  const origWarn = console.warn;
  console.warn = () => {};
  fakeNav = { ...saved, serviceWorker: { register: async () => { throw new Error("insecure"); } } };
  try {
    assert.equal(await pwa.registerServiceWorker(), null);
  } finally {
    fakeNav = saved;
    console.warn = origWarn;
  }
});
