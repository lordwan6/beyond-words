// PWA yardımcıları: service worker kaydı ve "Ana ekrana ekle / Yükle" durumu.
// Bu dosya tarayıcıya özeldir (window / navigator kullanır). Global nesneler her çağrıda okunur.
//
// Kullanım (app.js):
//   import { registerServiceWorker, getInstallState, promptInstall, onInstallStateChange } from "./pwa.js";
//   registerServiceWorker({ onUpdate: (applyUpdate) => { /* "Yeni sürüm" butonu → applyUpdate() */ } });
//   getInstallState() -> "installed" | "available" | "ios" | "unsupported"

let deferredPrompt = null;
let installedFlag = false;
const listeners = new Set();

function notify() {
  const state = getInstallState();
  for (const cb of listeners) {
    try { cb(state); } catch { /* yoksay */ }
  }
}

(function captureInstallEvents() {
  const w = globalThis.window;
  if (!w || typeof w.addEventListener !== "function") return;
  // Chrome/Edge/Android: tarayıcının kendi kurulum çubuğunu engelleyip olayı saklarız; butonla tetiklenir.
  w.addEventListener("beforeinstallprompt", (e) => {
    e.preventDefault();
    deferredPrompt = e;
    notify();
  });
  w.addEventListener("appinstalled", () => {
    deferredPrompt = null;
    installedFlag = true;
    notify();
  });
})();

/** Uygulama ana ekrandan (bağımsız pencerede) mi açıldı? */
export function isStandalone() {
  const w = globalThis.window;
  const nav = globalThis.navigator;
  try {
    if (w?.matchMedia?.("(display-mode: standalone)")?.matches) return true;
    if (w?.matchMedia?.("(display-mode: fullscreen)")?.matches) return true;
  } catch { /* yoksay */ }
  return nav?.standalone === true; // iOS Safari
}

/** iPhone / iPad (iPadOS 13+ masaüstü kimliğiyle gelir) mi? */
export function isIOS() {
  const nav = globalThis.navigator;
  if (!nav) return false;
  const ua = nav.userAgent || "";
  if (/iPad|iPhone|iPod/.test(ua)) return true;
  return nav.platform === "MacIntel" && (nav.maxTouchPoints || 0) > 1;
}

/** "installed" | "available" | "ios" | "unsupported" */
export function getInstallState() {
  if (installedFlag || isStandalone()) return "installed";
  if (deferredPrompt) return "available";
  if (isIOS()) return "ios"; // iOS'ta otomatik istem yok: Safari → Paylaş → Ana Ekrana Ekle
  return "unsupported";
}

/** Kurulum penceresini gösterir. "accepted" | "dismissed" | "unavailable" döner. */
export async function promptInstall() {
  const e = deferredPrompt;
  if (!e) return "unavailable";
  deferredPrompt = null; // olay yalnızca bir kez kullanılabilir
  try {
    await e.prompt();
    const choice = await e.userChoice;
    const outcome = choice?.outcome === "accepted" ? "accepted" : "dismissed";
    if (outcome === "accepted") installedFlag = true;
    return outcome;
  } catch {
    return "dismissed";
  } finally {
    notify();
  }
}

/** Kurulum durumu değişince cb(state) çağrılır. Abonelikten çıkma fonksiyonu döner. */
export function onInstallStateChange(cb) {
  listeners.add(cb);
  return () => listeners.delete(cb);
}

/**
 * Sayfanın şimdiye kadar yüklediği dosyaları (ilk ziyarette SW henüz devrede değilken yüklenen
 * modüller, Firebase SDK) service worker önbelleğine ekletir. Böylece ilk ziyaretten sonra çevrimdışı çalışır.
 */
export function cacheLoadedResources() {
  try {
    const nav = globalThis.navigator;
    const loc = globalThis.location;
    const perf = globalThis.performance;
    const target = nav?.serviceWorker?.controller;
    if (!target || !loc || !perf?.getEntriesByType) return false;
    const urls = new Set([loc.origin + "/"]);
    for (const entry of perf.getEntriesByType("resource")) {
      const u = entry?.name;
      if (typeof u !== "string") continue;
      if (u.startsWith(loc.origin + "/") || u.startsWith("https://www.gstatic.com/firebasejs/")
        || u.startsWith("https://fonts.googleapis.com/css2") || u.startsWith("https://fonts.gstatic.com/s/")) urls.add(u.split("#")[0]);
    }
    target.postMessage({ type: "CACHE_URLS", urls: [...urls].slice(0, 300) });
    return true;
  } catch {
    return false;
  }
}

/**
 * Service worker'ı kaydeder. Hata fırlatmaz; desteklenmiyorsa null döner.
 * @param {object} [opts]
 * @param {string} [opts.url="/sw.js"]
 * @param {(applyUpdate: () => void) => void} [opts.onUpdate]  yeni sürüm hazır olunca çağrılır;
 *        applyUpdate() yeni sürümü etkinleştirip sayfayı yeniler (test sırasında çağırmayın!).
 */
export async function registerServiceWorker({ url = "/sw.js", scope = "/", onUpdate } = {}) {
  const nav = globalThis.navigator;
  if (!nav?.serviceWorker) return null;
  try {
    const reg = await nav.serviceWorker.register(url, { scope });

    const applyUpdate = () => {
      let reloaded = false;
      nav.serviceWorker.addEventListener("controllerchange", () => {
        if (reloaded) return;
        reloaded = true;
        globalThis.location?.reload();
      });
      reg.waiting?.postMessage({ type: "SKIP_WAITING" });
    };
    const checkWaiting = () => {
      if (reg.waiting && nav.serviceWorker.controller && typeof onUpdate === "function") {
        try { onUpdate(applyUpdate); } catch { /* yoksay */ }
      }
    };
    checkWaiting();
    reg.addEventListener("updatefound", () => {
      const worker = reg.installing;
      worker?.addEventListener("statechange", () => {
        if (worker.state === "installed") checkWaiting();
      });
    });

    // İlk ziyarette: SW kontrolü aldıktan sonra o ana kadar yüklenen dosyaları önbelleğe ekle.
    const warm = () => {
      cacheLoadedResources();
      const timer = setTimeout(cacheLoadedResources, 8000); // geç yüklenen Firebase SDK modülleri için
      timer?.unref?.(); // (yalnızca Node testlerinde anlamlı)
    };
    if (nav.serviceWorker.controller) warm();
    else nav.serviceWorker.addEventListener("controllerchange", warm, { once: true });

    return reg;
  } catch (err) {
    try { console.warn("[pwa] Service worker kaydedilemedi:", err?.message || err); } catch { /* yoksay */ }
    return null;
  }
}
