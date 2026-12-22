/* Beyond Words — service worker (çevrimdışı çalışma).
 *
 * SÜRÜM: public/js/config.js içindeki APP_VERSION değiştiğinde CACHE_VERSION'ı da aynı yapın
 * (ör. "0.1.1" → "bw-v0.1.1"). Böylece telefonlardaki eski önbellek silinir.
 *
 * Stratejiler:
 *   - Aynı kaynak (bu site) GET          → stale-while-revalidate (önce önbellek, arkada güncelle)
 *   - Sayfa gezintisi çevrimdışıysa       → önbellekteki /index.html
 *   - https://www.gstatic.com/firebasejs/ → cache-first (sürüm numaralı, değişmez dosyalar)
 *   - Google Fonts (yazı tipleri)        → cache-first
 *   - Diğer her şey (Firestore, Auth, reCAPTCHA...) → sadece ağ, ASLA önbelleğe alınmaz
 */

const CACHE_VERSION = "bw-v0.4.1";
const SDK_CACHE = "bw-firebase-sdk";
const SDK_PREFIX = "https://www.gstatic.com/firebasejs/";
// Yazı tipleri (Google Fonts): bir kez indirilir, sonra çevrimdışı da kullanılır.
const FONT_CACHE = "bw-fonts";
const FONT_PREFIXES = ["https://fonts.googleapis.com/css2", "https://fonts.gstatic.com/s/"];
const isFont = (href) => FONT_PREFIXES.some((p) => href.startsWith(p));

// Uygulama kabuğu. Eksik bir dosya kurulumu bozmaz (tek tek eklenir, hata yutulur).
const PRECACHE_URLS = [
  "/",
  "/index.html",
  "/manifest.webmanifest",
  "/css/app.css",
  "/js/app.js",
  "/js/config.js",
  "/js/pwa.js",
  "/js/ui/dom.js",
  "/js/ui/art.js",
  "/js/ui/art-more.js",
  "/js/ui/exercises.js",
  "/js/ui/story.js",
  "/js/firebase/init.js",
  "/js/firebase/firestore-backend.js",
  "/js/firebase/teacher.js",
  "/js/check/checker.js",
  "/js/check/grammar.js",
  "/js/check/closest.js",
  "/js/check/text.js",
  "/js/core/normalize.js",
  "/js/core/matcher.js",
  "/js/core/content.js",
  "/js/core/quiz.js",
  "/js/core/course.js",
  "/js/core/review.js",
  "/js/core/voice.js",
  "/js/core/ids.js",
  "/js/core/store.js",
  "/js/core/progress.js",
  "/js/core/testmode.js",
  "/js/core/export.js",
  "/data/expressions.json",
  "/data/l1_transfer.json",
  "/data/guide.json",
  "/data/extra.json",
  "/data/course.json",
  "/data/test.json",
  "/data/sus.json",
  "/icons/icon-192.png",
  "/icons/icon-512.png",
  "/icons/icon-maskable-512.png",
  "/icons/apple-touch-icon.png",
];

self.addEventListener("install", (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE_VERSION);
    await Promise.all(PRECACHE_URLS.map(async (url) => {
      try {
        // cache: "reload" → tarayıcının HTTP önbelleğini atla, sunucudaki güncel dosyayı al.
        const res = await fetch(new Request(url, { cache: "reload" }));
        if (res.ok) await cache.put(url, res);
      } catch (_) { /* eksik dosya / ağ hatası: kurulum yine tamamlanır */ }
    }));
  })());
});

self.addEventListener("activate", (event) => {
  event.waitUntil((async () => {
    const keep = new Set([CACHE_VERSION, SDK_CACHE, FONT_CACHE]);
    const names = await caches.keys();
    await Promise.all(names
      .filter((name) => name.startsWith("bw-") && !keep.has(name))
      .map((name) => caches.delete(name)));
    await self.clients.claim();
  })());
});

self.addEventListener("message", (event) => {
  const data = event.data || {};
  if (data.type === "SKIP_WAITING") {
    self.skipWaiting();
  } else if (data.type === "CACHE_URLS" && Array.isArray(data.urls)) {
    event.waitUntil(cacheUrls(data.urls.slice(0, 300)));
  }
});

function isSameOriginCacheable(url) {
  // /__/ : Firebase Hosting'in ayrılmış adresleri (auth handler, init.json) — önbelleğe alınmaz.
  return url.origin === self.location.origin && !url.pathname.startsWith("/__/") && url.pathname !== "/sw.js";
}

async function cacheUrls(urls) {
  const appCache = await caches.open(CACHE_VERSION);
  const sdkCache = await caches.open(SDK_CACHE);
  await Promise.all(urls.map(async (raw) => {
    try {
      const url = new URL(raw, self.location.origin);
      let cache = null;
      if (url.href.startsWith(SDK_PREFIX)) cache = sdkCache;
      else if (isFont(url.href)) cache = await caches.open(FONT_CACHE);
      else if (isSameOriginCacheable(url)) cache = appCache;
      if (!cache) return;
      if (await cache.match(url.href)) return; // zaten var, daha yenisinin üzerine yazma
      const res = await fetch(url.href);
      if (res.ok) await cache.put(url.href, res);
    } catch (_) { /* yoksay */ }
  }));
}

async function staleWhileRevalidate(event) {
  const request = event.request;
  const isNavigation = request.mode === "navigate";
  const cache = await caches.open(CACHE_VERSION);
  const cached = await cache.match(request, { ignoreSearch: isNavigation });

  const network = fetch(request)
    .then(async (res) => {
      if (res && res.status === 200 && res.type === "basic" && !res.redirected) {
        await cache.put(request, res.clone());
      }
      return res;
    })
    .catch(() => null);

  if (cached) {
    event.waitUntil(network);
    return cached;
  }
  const res = await network;
  if (res) return res;
  if (isNavigation) {
    // Çevrimdışı + bu adres önbellekte yok → uygulama kabuğu (tek sayfa uygulama).
    const shell = (await cache.match("/index.html")) || (await cache.match("/"));
    if (shell) return shell;
  }
  return new Response("Çevrimdışısınız ve bu dosya önbellekte yok.", {
    status: 503,
    headers: { "Content-Type": "text/plain; charset=utf-8" },
  });
}

async function cacheFirst(event, cacheName) {
  const request = event.request;
  const cache = await caches.open(cacheName);
  const cached = await cache.match(request);
  if (cached) return cached;
  const res = await fetch(request);
  if (res && res.ok) event.waitUntil(cache.put(request, res.clone()));
  return res;
}

self.addEventListener("fetch", (event) => {
  const request = event.request;
  if (request.method !== "GET") return; // sadece ağ

  let url;
  try { url = new URL(request.url); } catch (_) { return; }

  if (url.href.startsWith(SDK_PREFIX)) {
    event.respondWith(cacheFirst(event, SDK_CACHE));
    return;
  }
  if (isFont(url.href)) {
    event.respondWith(cacheFirst(event, FONT_CACHE));
    return;
  }
  if (isSameOriginCacheable(url)) {
    event.respondWith(staleWhileRevalidate(event));
    return;
  }
  // Firestore, Auth, reCAPTCHA ve diğer tüm dış adresler: respondWith yok → normal ağ isteği.
});
