// Beyond Words — uygulama ayarları.
// Bu dosya, yayına alma (deploy) sırasında elle düzenlenen TEK dosyadır.
// Adım adım anlatım: docs/DEPLOY.md

// Uygulama sürümü. Her yayında artırın (ör. "0.1.1").
// ÖNEMLİ: public/sw.js içindeki CACHE_VERSION'ı da aynı sürüme getirin ("bw-v0.1.1"),
// yoksa telefonlardaki eski önbellek yenilenmez. Bu değer her olay kaydına "v" alanı olarak yazılır.
export const APP_VERSION = "0.4.1";

// Firebase web uygulaması ayarları (Firebase konsolu → Proje ayarları → Uygulamalarınız → "SDK setup and configuration" → Config).
// null bırakılırsa uygulama "yerel mod"da çalışır: Firebase yüklenmez, veriler sadece cihazda (localStorage) kalır,
// öğretmen paneli çalışmaz. Deploy sırasında buraya { apiKey: "...", authDomain: "...", projectId: "...", ... } yapıştırın.
// Not: Bu değerler gizli değildir; güvenliği firestore.rules ve App Check sağlar.
export const FIREBASE_CONFIG = null;

// App Check (isteğe bağlı ek koruma: veritabanına yalnızca bu siteden yazılmasını sağlar). Uygulama onsuz da tam çalışır.
// siteKey: reCAPTCHA v3 "site key" (gizli anahtar DEĞİL). null ise App Check başlatılmaz.
// provider: "recaptcha-v3" (ücretsiz) veya "recaptcha-enterprise".
// debug: true ise tarayıcı konsoluna bir "debug token" yazılır (localhost'ta kendiliğinden açılır).
export const APP_CHECK = { siteKey: null, provider: "recaptcha-v3", debug: false };

// CDN'den yüklenen Firebase JS SDK sürümü (https://www.gstatic.com/firebasejs/<sürüm>/...).
// Değiştirirseniz public/sw.js önbelleği yeni sürümü kendiliğinden ayrı tutar.
export const FIREBASE_SDK_VERSION = "13.5.1";
