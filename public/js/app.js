// Beyond Words — uygulamanın giriş noktası.
// Bu dosya sadece ekranları çizer ve çekirdek modülleri birbirine bağlar.
// Asıl mantık js/core/ içinde, cümle kontrolü js/check/ içinde, Firebase bağlantısı js/firebase/ içinde.
// Çizimler js/ui/art.js, görünüm css/app.css içinde.

import { APP_VERSION, FIREBASE_CONFIG, APP_CHECK, FIREBASE_SDK_VERSION } from "./config.js";
import { createContent } from "./core/content.js";
import { createStore } from "./core/store.js";
import { makeId } from "./core/ids.js";
import { computeProgress } from "./core/progress.js";
import { lessonExercises, reviewExercises, unitProgress } from "./core/course.js";
import { reviewPlan, REVIEW_SIZE } from "./core/review.js";
import { pickVoice, castVoices } from "./core/voice.js";
import { createTestSession, hasCompletedPhase } from "./core/testmode.js";
import { eventsToCSV, buildRatingSheets } from "./core/export.js";
import { checkSentence } from "./check/checker.js";
import { diffWords, cleanText } from "./check/text.js";
import { initFirebase } from "./firebase/init.js";
import { createFirestoreBackend } from "./firebase/firestore-backend.js";
import { createTeacherApi } from "./firebase/teacher.js";
import { registerServiceWorker, getInstallState, promptInstall, onInstallStateChange } from "./pwa.js";
import { h, prefersReducedMotion } from "./ui/dom.js";
import { picture, podPair, applePair, scene, pod, podShell, peaState, avatar, cheer, thinking, icon } from "./ui/art.js";
import { runExercises, matchGame, diaryGame } from "./ui/exercises.js";
import { storyView } from "./ui/story.js";

// ---------------------------------------------------------------------------
// Uygulama durumu
// ---------------------------------------------------------------------------
const state = {
  content: null,
  store: null,
  teacherApi: null,   // öğretmen paneli (Firebase yoksa null)
  firebaseReady: false,
  samplesSeen: new Set(), // örnek cevapları açılmış durumlar (aynısını kopyalamak sayılmaz)
  applyUpdate: null,  // yeni sürüm hazırsa: etkinleştirip sayfayı yenileyen fonksiyon
};

const SIMILARITY_TR = {
  direct: "Türkçede de aynı resimle söylenir.",
  different_image: "Türkçede başka bir resimle söylenir.",
  no_equivalent: "Türkçede hazır bir karşılığı yok.",
};
const REGISTER_TR = ["", "Samimi ortamda", "Günlük konuşmada", "Her ortamda"];
const REGISTER_NOTE = ["", "Arkadaşına, ailene söylersin.", "Çoğu yerde rahatça söylersin; çok resmî yerde söyleme.", "Öğretmenine de arkadaşına da söyleyebilirsin."];
const ORIGIN_TR = { known: "Kaynağı belli", likely: "Büyük olasılıkla", unknown: "Kimse kesin bilmiyor", plain: "Mantığı şu" };
const PHASE_TR = { pre: "Ön-test", post: "Son-test", delayed: "Gecikmeli test" };
const VERDICT_TR = { correct: "Harika, doğru!", almost: "Neredeyse oldu", try_again: "Bir daha dene" };
const KIND_TR = { small_fix: "İfade doğru!", synonym: "Anlamı yakaladın", context: "İfade doğru, durum farklı", copied: "Şimdi seninki" };

// ---------------------------------------------------------------------------
// Küçük yardımcılar
// ---------------------------------------------------------------------------

/** view: "login" | "home" | "page" (menülü sayfa) | "focus" (menüsüz: test ve öğretmen) — düzeni css/app.css belirler. */
let currentView = "boot";
function mount(view, ...nodes) {
  const app = document.getElementById("app");
  currentView = view;
  document.body.dataset.view = view;
  // null/false olan (gösterilmeyecek) parçaları at; geri kalanları ekle.
  app.replaceChildren(...nodes.flat(Infinity).filter((n) => n != null && n !== false));
  window.scrollTo(0, 0);
}

function go(hash) {
  if (location.hash === hash) render();
  else location.hash = hash;
}

/** localStorage'a erişilemezse (gizli sekme vb.) bellekte çalışan yedek depo. */
function safeStorage() {
  try {
    const key = "bw:__probe__";
    localStorage.setItem(key, "1");
    localStorage.removeItem(key);
    return localStorage;
  } catch {
    const mem = new Map();
    return {
      getItem: (k) => (mem.has(k) ? mem.get(k) : null),
      setItem: (k, v) => mem.set(k, String(v)),
      removeItem: (k) => mem.delete(k),
    };
  }
}

function shuffle(array) {
  const a = array.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

function csvCell(value) {
  if (value == null) return "";
  const s = String(value);
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

function rowsToCSV(columns, rows) {
  const lines = [columns.join(",")];
  for (const row of rows) lines.push(columns.map((c) => csvCell(row[c])).join(","));
  return "﻿" + lines.join("\r\n") + "\r\n";
}

function download(filename, text) {
  const blob = new Blob([text], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = h("a", { href: url, download: filename });
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function today() {
  return new Date().toISOString().slice(0, 10);
}

function syncSoon() {
  if (!state.store) return;
  state.store.sync().then(updateStatus).catch(() => {});
}

function updateStatus() {
  const el = document.getElementById("status");
  if (!el || !state.store) return;
  const waiting = state.firebaseReady ? state.store.unsyncedCount() : 0;
  let text = "Cevapların kaydedildi";
  if (!navigator.onLine) text = "Çevrimdışı, cevaplar cihazda";
  else if (!state.firebaseReady) text = "Cevaplar bu cihazda";
  else if (waiting) text = `${waiting} cevap gönderiliyor`;
  el.textContent = text;
  el.style.setProperty("--dot", navigator.onLine && state.firebaseReady && !waiting ? "var(--pea)" : "var(--sun)");
}

function backLink(hash, text) {
  return h("a", { class: "back", href: hash }, icon("back"), text);
}

function showToast(text, buttonText, onclick) {
  const el = document.getElementById("toast");
  const close = () => { el.hidden = true; };
  el.replaceChildren(h("span", {}, text), h("button", { class: "btn sunny", onclick: () => { close(); onclick?.(); } }, buttonText));
  el.hidden = false;
}

/** Yeni sürüm uyarısı. Test sırasında gösterilmez, test bitince gösterilir. */
function offerUpdate() {
  if (!state.applyUpdate || location.hash.startsWith("#/test/")) return;
  const apply = state.applyUpdate;
  state.applyUpdate = null;
  showToast("Yeni sürüm hazır.", "Yenile", apply);
}

/** İfadeyi İngilizce seslendirir (tarayıcının kendi sesi, internet gerekmez). */
const canSpeak = () => "speechSynthesis" in window && "SpeechSynthesisUtterance" in window;
/** Cümleyi okur. who: hikâye kahramanı (mia, ege...); verilmezse anlatıcı sesi. */
function speak(text, who = null, online = navigator.onLine) {
  const voices = speechSynthesis.getVoices();
  const v = (who && castVoices(voices, state.content.castAll(), { online })[who]) || pickVoice(voices, { gender: "f" }, { online });
  const u = new SpeechSynthesisUtterance(text);
  if (v.voice) u.voice = v.voice;
  u.lang = v.lang;
  u.pitch = v.pitch;
  u.rate = 0.9;
  // İnternetten gelen ses açılmazsa cihazın kendi sesiyle bir kez daha dene.
  u.onerror = (ev) => { if (online && v.voice?.localService === false && !/canceled|interrupted/.test(ev.error)) speak(text, who, false); };
  speechSynthesis.cancel();
  speechSynthesis.speak(u);
}

/** Tamamlanan ifade için küçük bezelye yağmuru. */
function celebrate(from) {
  if (prefersReducedMotion() || !from?.animate) return;
  const r = from.getBoundingClientRect();
  const colors = ["#8bd346", "#5fae2b", "#ffc83d", "#ff8a7a", "#9ad8ff"];
  for (let i = 0; i < 22; i++) {
    const bit = h("i", { class: "pea-bit", style: `left:${r.left + r.width / 2}px;top:${r.top + r.height / 3}px;background:${colors[i % colors.length]}` });
    document.body.append(bit);
    const dx = (Math.random() - 0.5) * 520, up = -120 - Math.random() * 220;
    bit.animate([
      { transform: "translate(0,0) scale(.4)" },
      { transform: `translate(${dx * 0.6}px,${up}px) scale(1)`, offset: 0.4, easing: "ease-in" },
      { transform: `translate(${dx}px,${window.innerHeight * 0.7}px) scale(.8)` },
    ], { duration: 1100 + Math.random() * 700, easing: "ease-out" }).onfinish = () => bit.remove();
  }
}

// ---------------------------------------------------------------------------
// Öğrencinin durumu (menü, ana sayfa ve ilerleme aynı bilgiyi kullanır)
// ---------------------------------------------------------------------------

function overview() {
  const { content, store } = state;
  const student = store.getStudent();
  const events = store.events();
  const learnable = content.learnable();
  const progress = computeProgress(events, learnable, student);
  /** 0 = başlanmadı, 1 = yarısı tamam (soru veya cümle), 2 = tamamlandı */
  const stateOf = (e) => {
    const p = progress.byId[e.id];
    return p.mastered ? 2 : p.quiz_correct > 0 || p.sentence_ok > 0 ? 1 : 0;
  };
  const mine = events.filter((ev) => ev.student === student);
  return {
    student, stateOf, totals: progress.totals,
    phases: ["pre", "post", "delayed"].map((id) => ({ id, done: hasCompletedPhase(events, student, id, content.test) })),
    surveyDone: mine.some((ev) => ev.type === "survey"),
    learning: mine.some((ev) => ev.type === "card_view" || ev.type === "quiz"),
    podRows: content.units().map((u) => u.expressions.map((id) => stateOf(content.byId(id)))),
    parts: new Map(content.units().map((u) => [u.id, unitProgress(u, mine, student)])),
    review: reviewPlan(mine, learnable.map((e) => e.id), student),
  };
}

/** Sırada ne var? Bölüm sırasıyla: hikâye → beş ifade → final. Hepsi bittiyse null. */
function nextStep(o) {
  const { content } = state;
  for (const u of content.units()) {
    const open = u.expressions.map((id) => content.byId(id)).filter((e) => o.stateOf(e) < 2);
    const { story, final } = o.parts.get(u.id);
    if (!story && open.length === u.expressions.length) return { href: `#/story/${u.id}`, title: u.tr, lang: "tr", unit: u, button: "Hikâyeyi oku" };
    if (open.length) return { href: `#/exp/${open[0].id}`, title: open[0].text, unit: u, button: "Devam et" };
    if (!final) return { href: `#/final/${u.id}`, title: u.tr, lang: "tr", unit: u, button: "Bölüm finaline geç" };
  }
  return null;
}

/** Bu ifadeden sonra tamamlanmamış sıradaki ifade: önce aynı bölümden, sonra diğerlerinden. */
function nextExpression(current, stateOf) {
  const list = state.content.learnable();
  const start = list.findIndex((e) => e.id === current.id) + 1;
  const open = [...list.slice(start), ...list.slice(0, start)].filter((e) => stateOf(e) < 2 && e.id !== current.id);
  const unit = state.content.unitOf(current.id);
  return open.find((e) => unit?.expressions.includes(e.id)) || open[0] || null;
}

const unitColor = (unit) => `var(--${unit?.color || "sun"})`;

// ---------------------------------------------------------------------------
// Sol menü (bir kez kurulur, sayfa değişince yalnızca seçili düğme güncellenir)
// ---------------------------------------------------------------------------

const MENU = [
  { key: "learn", label: "Öğren", color: "var(--sun)", match: /^#\/(learn|exp|story|final|review)/, sub: (o) => `${o.totals.mastered} / ${o.totals.taught} ifade tamam` },
  { key: "progress", label: "İlerlemem", color: "var(--pea)", match: /^#\/progress/, sub: () => "Hangi ifadeler tamam?" },
  { key: "test", label: "Test", color: "var(--apple)", match: /^#\/test/, sub: (o) => `${o.phases.filter((p) => p.done).length} / 3 test tamam` },
  { key: "survey", label: "Anket", color: "var(--sky)", match: /^#\/survey/, sub: (o) => (o.surveyDone ? "Doldurdun" : "10 kısa soru") },
];

function buildMenu() {
  const nav = document.getElementById("menu");
  nav.replaceChildren(...MENU.map((m, i) => {
    const preview = () => { if (currentView === "home") showHomeStage(m.key); };
    m.subEl = h("small");
    m.el = h("a", { class: "menu-item", href: `#/${m.key}`, style: `--c:${m.color};--i:${i}`, onpointerenter: (ev) => { if (ev.pointerType === "mouse") preview(); }, onfocus: preview },
      icon(m.key), h("b", {}, m.label), m.subEl);
    return m.el;
  }));
  nav.addEventListener("pointerleave", () => { if (currentView === "home") showHomeStage(null); });
  nav.addEventListener("focusout", (ev) => { if (currentView === "home" && !nav.contains(ev.relatedTarget)) showHomeStage(null); });
}

function updateMenu() {
  if (!state.store.getStudent()) return;
  const o = overview();
  for (const m of MENU) {
    m.subEl.textContent = m.sub(o);
    if (m.match.test(location.hash)) m.el.setAttribute("aria-current", "page"); else m.el.removeAttribute("aria-current");
  }
}

function updateSideLinks() {
  const install = getInstallState();
  document.getElementById("side-links").replaceChildren(
    ...[
      install === "available" ? h("button", { onclick: () => promptInstall() }, "Uygulamayı yükle") : null,
      install === "ios" ? h("button", { onclick: () => showToast("Safari'de Paylaş düğmesine dokun, sonra \"Ana Ekrana Ekle\"yi seç.", "Tamam") }, "Ana ekrana ekle") : null,
      h("a", { href: "#/teacher" }, "Öğretmen paneli"),
      h("a", { href: "#/", onclick: () => state.store.clearStudent() }, "Numarayı değiştir"),
    ].filter(Boolean));
}

// ---------------------------------------------------------------------------
// Sayfalar
// ---------------------------------------------------------------------------

function pageLogin() {
  const input = h("input", { type: "text", id: "code", placeholder: "OGR-07", autocomplete: "off", autocapitalize: "characters", spellcheck: "false", maxlength: "20", "aria-describedby": "code-help" });
  const msg = h("p", { class: "error", role: "alert" });
  const submit = (e) => {
    e.preventDefault();
    try {
      state.store.setStudent(input.value);
      state.store.log({ type: "session_start" });
      syncSoon();
      const nav = document.getElementById("menu");
      nav.classList.add("enter");
      setTimeout(() => nav.classList.remove("enter"), 1000);
      go("#/home");
    } catch {
      msg.textContent = "Bu numara olmadı. En az 3 karakter yaz; yalnızca harf, rakam ve tire kullan. Örnek: OGR-07";
      input.focus();
    }
  };
  mount("login", h("div", { class: "login" },
    h("div", { class: "login-text" },
      h("h1", {}, "İngilizler bezelye der, biz elma deriz."),
      h("p", { class: "lead" }, "İkisi de aynı şeyi anlatır: birbirine çok benzeyen iki kişi. Burada İngilizce ifadeleri kelime kelime değil, anlamıyla öğreneceksin."),
      h("form", { onsubmit: submit, novalidate: true },
        h("label", { for: "code" }, "Öğrenci numaran"),
        h("div", { class: "code-row" }, input, h("button", { type: "submit", class: "btn sunny" }, "Başla")),
        msg,
        h("p", { id: "code-help" }, "Öğretmeninin sana verdiği numarayı yaz. Adını yazma.")),
      h("p", { class: "login-foot" }, h("a", { href: "#/teacher" }, "Öğretmen girişi"))),
    h("div", { class: "twins" },
      h("figure", { class: "twin" }, podPair(), h("figcaption", { class: "phrase", lang: "en" }, "Like two peas in a pod")),
      h("div", { class: "equals", "aria-label": "eşittir", role: "img" }, h("i"), h("i")),
      h("figure", { class: "twin" }, applePair(), h("figcaption", {}, "Bir elmanın iki yarısı")))));
  if (window.matchMedia("(hover: hover)").matches) input.focus();
}

// --- Ana menü: soldaki düğmenin üzerine gelince sağdaki sahne değişir ---

let homeStage = null;
function showHomeStage(key) {
  if (!homeStage || homeStage.key === key) return;
  homeStage.key = key;
  const { root, o } = homeStage;
  const s = homeStageContent(key, o);
  if (key) root.setAttribute("style", `--c:${MENU.find((m) => m.key === key).color}`); else root.removeAttribute("style");
  root.replaceChildren(
    h("div", { class: "stage-text" }, h("h1", {}, s.title), s.body),
    h("div", { class: "stage-art" }, h("div", { class: "pop" }, s.art)));
}

function homeStageContent(key, o) {
  const { mastered, taught } = o.totals;
  if (key === "learn") return { title: "Yeni ifadeler öğren", art: scene("learn"), body: h("p", { class: "lead" }, `${state.content.units().length} hikâyede ${taught} ifade var. ${mastered ? `${mastered} tanesini tamamladın.` : "Mia'nın İzmir'e geldiği günden başla."}`) };
  if (key === "progress") return { title: mastered ? `${mastered} / ${taught} bezelye doldu` : "İlk bezelyeni doldur", art: scene("progress", o.podRows), body: h("p", { class: "lead" }, "Her ifade bir bezelye. Tamamladıkça kabuklar doluyor.") };
  if (key === "test") {
    const next = o.phases.find((p) => !p.done);
    return { title: "Kendini dene", art: scene("test"), body: h("p", { class: "lead" }, next ? `Sıradaki: ${PHASE_TR[next.id]}. Ne zaman çözeceğini öğretmenin söyler.` : "Üç testi de tamamladın.") };
  }
  if (key === "survey") return { title: "Sen ne düşünüyorsun?", art: scene("survey"), body: h("p", { class: "lead" }, o.surveyDone ? "Anketi doldurdun, teşekkürler." : "10 kısa soruyla uygulamayı değerlendir.") };

  // Karşılama. Öğrenmeye başlamamış öğrenciye ön-testten önce ifade gösterilmez (ölçümü etkilemesin).
  const next = o.learning || o.phases[0].done ? nextStep(o) : null;
  const due = Math.min(o.review.due.length, REVIEW_SIZE);
  const review = due > 0 && h("a", { class: "btn sunny", href: "#/review" }, "Tekrara başla");
  return {
    title: `Merhaba ${o.student}`, art: scene("welcome"),
    body: [
      review && [h("p", { class: "lead" }, `Bugün ${due} ifadeyi tekrar etme günü. Birkaç dakika sürer.`), h("div", {}, review)],
      next ? [h("p", { class: "lead" }, review ? "Ya da kaldığın yerden devam et:" : "Kaldığın yerden devam et:"), h("p", { class: "phrase", lang: next.lang || "en" }, next.title), h("div", {}, h("a", { class: `btn ${review ? "ghost" : "sunny"}`, href: next.href }, next.button))]
        : h("p", { class: "lead" }, mastered === taught ? "Bütün ifadeleri tamamladın!" : "Menüden bir bölüm seç, öğrenmeye başla."),
    ],
  };
}

function pageHome() {
  const root = h("section", { class: "stage-home" });
  homeStage = { root, o: overview(), key: undefined };
  mount("home", root);
  showHomeStage(null);
}

// --- Öğren ---

/** Bugün tekrar varsa Öğren sayfasının başında görünen şerit. */
function reviewBar(o) {
  const n = Math.min(o.review.due.length, REVIEW_SIZE);
  return n > 0 && h("a", { class: "review-bar", href: "#/review" }, cheer(),
    h("div", {}, h("h2", {}, "Günün tekrarı"), h("p", {}, `${n} ifade seni bekliyor. Araya gün girince akılda daha uzun kalır.`)), h("span", { class: "btn" }, "Başla"));
}

const STATE_TR = ["Başlamadın", "Yarısı tamam", "Tamam"];
const partState = (o, u) => (o.parts.get(u.id).final && o.podRows[state.content.units().indexOf(u)].every((s) => s === 2) ? 2
  : o.parts.get(u.id).story || o.podRows[state.content.units().indexOf(u)].some(Boolean) ? 1 : 0);

function pageUnits() {
  const o = overview();
  const tiles = state.content.units().map((u, i) => h("a", { class: "cat", href: `#/learn/${u.id}`, style: `--c:${unitColor(u)}` },
    h("div", { class: "cat-text" }, h("h2", {}, `${i + 1}. ${u.tr}`), h("p", { lang: "en" }, u.en)),
    h("div", { class: "cat-foot" }, pod(o.podRows[i]), h("p", { class: "state" }, ["Hikâyeyle başla", "Devam et", "Tamam"][partState(o, u)])),
    h("span", { class: "sr" }, `${o.podRows[i].filter((s) => s === 2).length} / ${u.expressions.length} ifade tamam`),
    picture(u.art)));
  const rows = [];
  for (let i = 0; i < tiles.length; i += 2) rows.push(h("div", { class: "cat-row" }, tiles.slice(i, i + 2)));
  mount("page", h("div", { class: "page" },
    h("div", { class: "page-head" }, h("h1", {}, "Mia'nın İzmir'deki bir yılı"), h("p", { class: "lead soft" }, "On hikâye, her birinde beş yeni ifade. Sırayla gidebilir ya da merak ettiğinden başlayabilirsin.")),
    reviewBar(o),
    h("div", { class: "cats" }, rows)));
}

function pageUnit(unitId) {
  const { content } = state;
  const u = content.unit(unitId);
  if (!u) return go("#/learn");
  const o = overview(), i = content.units().indexOf(u), parts = o.parts.get(u.id);
  const items = u.expressions.map((id) => content.byId(id));
  const people = [...new Set(u.story.map((l) => l.who).filter((w) => w !== "n"))];
  const tick = h("span", { class: "tick" }, icon("yes"));
  mount("page", h("div", { class: "page", style: `--c:${unitColor(u)}` },
    h("div", { class: "page-head" }, backLink("#/learn", "Hikâyeler"), h("h1", {}, `${i + 1}. ${u.tr}`), h("p", { class: "lead soft" }, u.intro)),
    h("a", { class: "phase part", href: `#/story/${u.id}` },
      h("div", {}, h("h2", {}, "Hikâyeyi oku"), h("p", {}, parts.story ? "Okudun, istersen yeniden oku." : "Beş ifadeyi önce konuşmanın içinde gör.")),
      h("div", { class: "people" }, people.map((w) => avatar(w))), parts.story ? tick : null),
    h("div", { class: "fan" },
      items.map((e, k) => h("a", { class: "fan-item", href: `#/exp/${e.id}`, style: `--c:color-mix(in srgb, ${unitColor(u)}, #fff ${k % 2 ? 34 : 0}%)` },
        h("p", { class: "phrase", lang: "en" }, e.text),
        picture(e.id),
        h("p", { class: "state" }, peaState(o.stateOf(e)), ["Başla", "Devam et", "Tamam"][o.stateOf(e)])))),
    h("a", { class: "phase part", href: `#/final/${u.id}` },
      h("div", {}, h("h2", {}, "Bölüm finali"), h("p", {}, "Eşleştir, sonra Mia'nın günlüğünü tamamla.")), parts.final ? tick.cloneNode(true) : h("div", { class: "people" }, avatar("mia"))),
    cultureBox(u)));
}

const cultureBox = (u) => h("section", { class: "culture" }, h("h2", {}, u.culture.title), h("p", {}, u.culture.text));

/** Alıştırma, hikâye ve final cevapları: "quiz" türünde ama item_id'li (anlam sorusunun ölçümüne karışmaz). */
function logExercise(expression_id, item_id, correct, answer, attempt_no = 1) {
  state.store.log({ type: "quiz", expression_id, item_id, correct, answer: String(answer).slice(0, 300), attempt_no });
  syncSoon();
}

function pageStory(unitId) {
  const { content } = state;
  const u = content.unit(unitId);
  if (!u) return go("#/learn");
  const stage = h("div", { class: "stage-picture" }, picture(u.art));
  const caption = h("div", { class: "split-title" }, h("h1", {}, u.tr), h("p", { lang: "en" }, u.en));
  const view = storyView(u, {
    content, mark: markPhrase, speak: canSpeak() ? speak : null,
    onPhrase: (id) => { if (!matchMedia("(min-width: 861px)").matches) return; // telefonda resim tahmin kutusunda
      stage.replaceChildren(h("div", { class: "pop" }, picture(id))); caption.replaceChildren(h("p", { class: "phrase", lang: "en" }, content.byId(id).text), h("p", {}, `Kelime kelime: “${content.byId(id).literal_tr}”`)); },
    onGuess: (id, ok, answer) => { logExercise(id, "story", ok, answer); updateMenu(); },
    onEnd: () => {
      const first = u.expressions.map((id) => content.byId(id)).find((e) => overview().stateOf(e) < 2);
      return h("div", { class: "finish" }, cheer(), h("div", {}, h("h2", {}, "Hikâye bitti"),
        h("p", {}, "Beş ifadeyi konuşmanın içinde gördün. Şimdi tek tek öğren."),
        h("div", { class: "row" }, h("a", { class: "btn", href: first ? `#/exp/${first.id}` : `#/final/${u.id}` }, first ? "İlk ifadeye geç" : "Bölüm finaline geç"),
          h("button", { class: "btn quiet", onclick: () => render() }, "Baştan oku"))));
    },
  });
  mount("page", h("article", { class: "split", style: `--c:${unitColor(u)}` },
    h("div", { class: "split-stage" }, backLink(`#/learn/${u.id}`, u.tr), stage, caption),
    h("div", { class: "split-body" }, view)));
}

function pageFinal(unitId) {
  const { content } = state;
  const u = content.unit(unitId);
  if (!u) return go("#/learn");
  const items = u.expressions.map((id) => content.byId(id));
  let right = 0;
  const body = h("div", { class: "step" });
  const startDiary = () => {
    body.replaceChildren(h("h2", {}, "Mia'nın günlüğünü tamamla"), h("p", { class: "soft" }, "Bir boşluğa dokun, sonra oraya uyan sözü seç."),
      diaryGame(u.diary, { onDone: (results) => {
        for (const x of results) { if (x.ok) right++; logExercise(x.x, "diary", x.ok, x.answer); }
        updateMenu();
        const next = nextStep(overview());
        body.append(h("div", { class: "finish" }, cheer(), h("div", {}, h("h2", {}, right === 10 ? "Hepsi doğru!" : `10 sorudan ${right} doğru`),
          h("p", {}, right >= 8 ? "Bu bölümün ifadeleri artık senin." : "Kaçırdığın ifadelerin kartına bir daha bak."),
          h("div", { class: "row" }, next ? h("a", { class: "btn", href: next.href }, next.unit === u ? next.button : `Sıradaki: ${next.unit.tr}`) : h("a", { class: "btn", href: "#/progress" }, "İlerlememi gör"),
            h("button", { class: "btn quiet", onclick: () => render() }, "Finali tekrarla")))), cultureBox(u));
        if (right === 10) celebrate(body.querySelector(".finish"));
      } }));
    window.scrollTo(0, 0);
  };
  body.append(h("h2", {}, "Sözleri anlamlarıyla eşleştir"), h("p", { class: "soft" }, "Önce birine, sonra eşine dokun."),
    matchGame(items.map((e) => ({ id: e.id, en: e.text, tr: e.tr_equivalent || e.tr_meaning })), {
      onPair: (id, ok) => { if (ok) right++; logExercise(id, "match", ok, ok ? "ok" : "x"); },
      onDone: () => { const b = h("button", { class: "btn", onclick: startDiary }, "Günlüğe geç"); body.append(b); b.focus({ preventScroll: true }); b.scrollIntoView({ block: "nearest" }); },
    }));
  mount("page", h("div", { class: "page narrow", style: `--c:${unitColor(u)}` },
    h("div", { class: "page-head" }, backLink(`#/learn/${u.id}`, u.tr), h("h1", {}, "Bölüm finali")), body));
}

function pageReview() {
  const { content } = state;
  const { review } = overview();
  const head = (title, lead) => h("div", { class: "page-head" }, backLink("#/learn", "Hikâyeler"), h("h1", {}, title), h("p", { class: "lead soft" }, lead));
  const ids = review.due.slice(0, REVIEW_SIZE);
  if (!ids.length) {
    mount("page", h("div", { class: "page" }, head("Bugün tekrar yok", review.next ? `Sıradaki tekrar ${review.next === 1 ? "yarın" : `${review.next} gün sonra`}.` : "Bir ifadenin anlam sorusunu doğru çözünce ertesi gün burada tekrar sorulur."),
      h("div", {}, h("a", { class: "btn", href: "#/learn" }, "Hikâyelere dön"))));
    return;
  }
  mount("page", h("div", { class: "page narrow", style: "--c:var(--pea)" }, head("Günün tekrarı", "Araya gün girince hatırlamak zorlaşır; akılda tutan da bu zorluktur."),
    runExercises(reviewExercises(ids, review, content), {
      speak: canSpeak() ? speak : null,
      onResult: (ex, ok, answer, attempt) => logExercise(ex.expression.id, attempt === 1 ? ex.item : ex.item.replace("rev-", "again-"), ok, answer, attempt),
      onFinish: ({ right, total }) => {
        const o = overview(), more = o.review.due.length;
        updateMenu();
        return h("div", { class: "finish" }, cheer(), h("div", {}, h("h2", {}, `${total} ifadenin ${right} tanesini hatırladın`),
          h("p", {}, right === total ? "Bunlar bir dahaki sefere daha uzun bir aradan sonra gelecek." : "Hatırlamadıkların yarın yine gelecek."),
          h("div", { class: "row" }, more ? h("button", { class: "btn", onclick: () => render() }, `${Math.min(more, REVIEW_SIZE)} ifade daha`) : h("a", { class: "btn", href: "#/learn" }, "Hikâyelere dön"))));
      },
    })));
}

/** Diyalogda ifadenin geçtiği yeri işaretler (metin güvenli biçimde textNode olarak eklenir). */
function markPhrase(text, e) {
  const plain = text.replace(/[’‘]/g, "'");
  for (const p of e.match?.patterns || []) {
    const m = new RegExp(p, "i").exec(plain);
    if (!m || !m[0]) continue;
    let start = m.index, end = m.index + m[0].length;
    while (start > 0 && /[\p{L}']/u.test(plain[start - 1])) start--; // "'m over the moon" → "I'm over the moon"
    while (end < plain.length && /[\p{L}']/u.test(plain[end])) end++;
    return [text.slice(0, start), h("mark", {}, text.slice(start, end)), text.slice(end)];
  }
  return [text];
}

function chat(lines, e) {
  const first = lines[0]?.speaker;
  return lines.map((l) => h("p", { class: l.speaker === first ? "" : "b", lang: "en" }, h("span", { class: "sr" }, `${l.speaker}: `), e ? markPhrase(l.text, e) : l.text));
}

/** Öğrencinin cümlesi ile düzeltilmiş hâlini üst üste gösterir: silinen kırmızı, eklenen yeşil. */
function sentenceDiff(from, to) {
  return h("p", { class: "diff", lang: "en" }, diffWords(from, to).flatMap(({ t, k }) => [k === "same" ? t : h(k === "del" ? "del" : "ins", {}, t), " "]));
}

/**
 * Kontrol sonucunu çizer.
 * ctx: { e: ifade, guide: rehber, practice: durum, sentence: öğrencinin yazdığı }
 */
function renderFeedback(fb, { e, guide, practice, sentence }) {
  const ok = fb.verdict === "correct";
  const problems = fb.issues.filter((x) => x.sev !== "tip"), tips = fb.issues.filter((x) => x.sev === "tip");
  const reasons = [
    ...(fb.near?.notes || []).map((n) => h("li", {}, n)),
    ...fb.l1_transfer.map((t) => h("li", {}, h("b", {}, "Türkçeden çeviri. "), t.explanation_tr,
      t.own ? null : h("span", { class: "swap", lang: "en" }, h("del", {}, t.wrong), h("b", {}, t.correct)))),
    ...problems.map((x) => h("li", {}, x.from && x.to ? [h("del", { lang: "en" }, x.from), " ", h("ins", { lang: "en" }, x.to), " "] : null, x.tr)),
  ];
  const samples = guide.situations?.[practice.id]?.samples || [];
  const sampleBox = h("div", { class: "samples" });
  const showSamples = () => {
    state.samplesSeen.add(practice.id);
    sampleBox.replaceChildren(h("h3", {}, ok ? "Şöyle de söylenebilirdi" : "Örnek cevaplar"),
      h("ul", {}, samples.map((x) => h("li", { lang: "en" }, markPhrase(x, e)))),
      ok ? "" : h("p", { class: "soft" }, "Bunlara bakıp kendi cümleni yaz. Aynısını kopyalarsan sayılmaz."));
  };
  if (samples.length) {
    if (ok) showSamples();
    else sampleBox.append(h("button", { class: "btn quiet", onclick: showSamples }, "Örnek cevap göster"));
  }
  return h("div", { class: `fb ${fb.verdict}` },
    h("p", { class: "verdict" }, KIND_TR[fb.kind] || VERDICT_TR[fb.verdict]),
    h("p", {}, fb.message_tr),
    fb.better_version ? h("div", { class: "card" }, h("h3", {}, "Cümlenin düzeltilmiş hâli"), sentenceDiff(cleanText(sentence), fb.better_version)) : null,
    reasons.length ? h("ul", { class: "why" }, reasons) : null,
    !ok && guide.frame ? h("div", { class: "card" }, h("h3", {}, "Kalıp"), h("p", { class: "frame", lang: "en" }, guide.frame), h("p", { class: "soft" }, guide.frame_tr)) : null,
    tips.length ? h("div", { class: "tips" }, h("h3", {}, "Küçük ipuçları"), h("ul", { class: "why" }, tips.map((x) => h("li", {}, x.tr)))) : null,
    sampleBox);
}

function pageExpression(id) {
  const { content, store } = state;
  const e = content.byId(id);
  if (!e || e.group === "hidden") return go("#/learn");
  store.log({ type: "card_view", expression_id: e.id });
  syncSoon();
  const unit = content.unitOf(e.id);
  const guide = content.guide(e.id);
  const card = content.card(e.id);
  const sound = canSpeak();

  // --- Adımlar: Anlam → Kullanım → Alıştırma → Cümle ---
  const steps = [{ label: "Anlam" }, { label: "Kullanım" }, { label: "Alıştırma" }, { label: "Cümle" }];
  const body = h("div");
  const markDone = (i) => {
    if (steps[i].done) return;
    steps[i].done = true;
    steps[i].tab.classList.add("done");
    steps[i].tab.prepend(icon("yes"));
  };
  const show = (i) => {
    steps.forEach((s, k) => s.tab.setAttribute("aria-selected", String(k === i)));
    body.replaceChildren(steps[i].el);
    if (i === 1) markDone(1);
    if (window.matchMedia("(max-width: 860px)").matches && window.scrollY > 0) tabs.scrollIntoView({ block: "start", behavior: prefersReducedMotion() ? "auto" : "smooth" });
  };
  const tabs = h("div", { class: "steps", role: "tablist", "aria-label": "Adımlar" },
    steps.map((s, i) => (s.tab = h("button", { class: "step-tab", role: "tab", onclick: () => show(i) }, s.label))));
  const nextBtn = (i, text) => h("button", { class: "btn", onclick: () => show(i) }, text);

  // 1) Anlam: önce kelimesi kelimesine çeviri (tuzak), sonra gerçek anlam
  const explain = [h("p", { class: "lead", lang: "en" }, e.en_explanation),
    card && h("section", { class: "origin" }, h("h3", {}, "Nereden geliyor?"), h("p", {}, h("b", {}, `${ORIGIN_TR[card.origin.status]}: `), card.origin.tr)),
    nextBtn(1, "Nasıl kullanılır?")].filter(Boolean);
  const meaningBox = (cls = "") => h("div", { class: `meaning ${cls}` }, h("strong", {}, e.tr_meaning),
    e.tr_equivalent ? h("p", {}, e.similarity === "direct" ? "Türkçesi: " : "Biz şöyle deriz: ", h("b", {}, e.tr_equivalent)) : null);
  if (e.similarity === "direct") {
    // Türkçede aynı imgeyle var: kelimesi kelimesine çeviri burada yanlış değil.
    steps[0].el = h("div", { class: "step" }, h("h2", {}, "Bu sefer tuzak yok"), h("p", { class: "lead" }, "Türkçede de neredeyse aynı resimle söylüyoruz."), meaningBox(), explain);
  } else {
    const literal = h("p", { class: "literal" }, `“${e.literal_tr}”`);
    const box = h("div", { class: "step" }, h("h2", {}, "Kelime kelime çevirirsen"), literal,
      h("button", { class: "btn", onclick: (ev) => {
        ev.currentTarget.remove();
        literal.classList.add("off");
        box.append(h("h2", {}, "Gerçek anlamı"), meaningBox("pop"), ...explain);
        markDone(0);
      } }, "Gerçek anlamını göster"));
    steps[0].el = box;
  }

  // 2) Kullanım: diyalog, nerede söylenir, örnekler, yakın sözler
  const dialogues = [e.dialogue, ...(guide.dialogues || [])];
  let dialogueIndex = 0;
  const chatBox = h("div", { class: "chat" }, chat(e.dialogue, e));
  const hear = (text) => sound && h("button", { class: "hear", "aria-label": `Dinle: ${text}`, onclick: () => speak(text) }, icon("sound"));
  steps[1].el = h("div", { class: "step" }, h("h2", {}, "Konuşurken böyle geçer"), chatBox,
    dialogues.length > 1 ? h("button", { class: "btn quiet", onclick: () => {
      dialogueIndex = (dialogueIndex + 1) % dialogues.length;
      chatBox.replaceChildren(...chat(dialogues[dialogueIndex], e));
    } }, "Başka bir diyalog") : null,
    card ? [
      h("section", { class: "use" }, h("h2", {}, "Nerede söylenir?"),
        h("div", { class: "register" }, h("div", { class: "peas", "aria-hidden": "true" }, [1, 2, 3].map((n) => peaState(n <= card.register ? 2 : 0))), h("p", {}, h("b", {}, REGISTER_TR[card.register]), h("br"), REGISTER_NOTE[card.register])),
        h("ul", { class: "do" }, card.use.map((x) => h("li", { class: "good" }, icon("yes"), h("span", {}, x))), h("li", { class: "bad" }, icon("no"), h("span", {}, card.avoid))),
        h("p", { class: "soft" }, e.usage_note_tr)),
      h("section", { class: "use" }, h("h2", {}, "Örnek cümleler"),
        h("ul", { class: "examples" }, card.examples.map((x) => h("li", {}, h("div", {}, h("p", { lang: "en" }, markPhrase(x.en, e)), h("p", { class: "soft" }, x.tr)), hear(x.en))))),
      h("section", { class: "use" }, h("h2", {}, "Yakınındaki sözler"),
        h("dl", { class: "related" }, card.related.map((x) => h("div", {}, h("dt", { lang: "en" }, x.en), h("dd", {}, x.tr))))),
    ] : h("p", { class: "soft" }, e.usage_note_tr),
    nextBtn(2, "Alıştırmaya geç"));

  // 3) Alıştırma: anlam sorusu (item_id yok, ilerlemede sayılır) + karttan üretilen alıştırmalar
  const quizBox = h("div");
  const startPractice = () => quizBox.replaceChildren(runExercises(lessonExercises(e, card, { others: content.learnable(), sound }), {
    speak: sound ? speak : null,
    onResult: (ex, ok, answer, attempt) => {
      if (ex.item === null) { store.log({ type: "quiz", expression_id: e.id, answer, correct: ok }); syncSoon(); if (ok) markDone(2); }
      else logExercise(e.id, ex.item, ok, answer, attempt);
      updateMenu();
    },
    onFinish: ({ right, total }) => h("div", { class: "finish" }, cheer(), h("div", {}, h("h2", {}, right === total ? "Hepsi ilk denemede doğru!" : `${total} alıştırmanın ${right} tanesi ilk denemede doğru`),
      h("p", {}, "Sıra sende: bu ifadeyle kendi cümleni kur."),
      h("div", { class: "row" }, nextBtn(3, "Cümle kurmaya geç"), h("button", { class: "btn quiet", onclick: startPractice }, "Baştan çöz")))),
  }));
  startPractice();
  steps[2].el = quizBox;

  // 4) Kendi cümleni kur
  let practiceIndex = 0;
  const situationBox = h("div", { class: "situation" });
  const textarea = h("textarea", { id: "sentence", placeholder: "İngilizce cümleni yaz", maxlength: "500", "aria-label": "İngilizce cümlen", lang: "en" });
  const feedbackBox = h("div", { class: "step", style: "width:100%", role: "status" });
  const checkBtn = h("button", { class: "btn", onclick: () => {
    const sentence = textarea.value.trim();
    if (sentence.length < 3) { feedbackBox.replaceChildren(h("p", { class: "error" }, "Önce bir cümle yaz.")); textarea.focus(); return; }
    const practice = e.practice[practiceIndex];
    const wasMastered = overview().stateOf(e) === 2;
    const fb = checkSentence({ expression: e, guide, practiceId: practice.id, sentence, l1Rules: content.l1Rules(),
      isHidden: content.isHiddenRule, samplesShown: state.samplesSeen.has(practice.id) });
    const previous = store.events({ type: "sentence", expression_id: e.id }).filter((ev) => ev.item_id === practice.id).length;
    store.log({ type: "sentence", expression_id: e.id, item_id: practice.id, answer: sentence,
      correct: fb.verdict === "correct", auto_match: fb.pattern_match, feedback: JSON.stringify(fb), attempt_no: previous + 1 });
    syncSoon();
    const o = overview();
    updateMenu();
    if (fb.verdict === "correct") markDone(3);
    feedbackBox.replaceChildren(renderFeedback(fb, { e, guide, practice, sentence }), fb.verdict === "correct" ? finishBox(o) : "");
    feedbackBox.scrollIntoView({ block: feedbackBox.offsetHeight > window.innerHeight * 0.7 ? "start" : "nearest", behavior: prefersReducedMotion() ? "auto" : "smooth" });
    if (!wasMastered && o.stateOf(e) === 2) celebrate(checkBtn);
  } }, "Kontrol et");
  const finishBox = (o) => {
    const mastered = o.stateOf(e) === 2;
    const next = nextExpression(e, o.stateOf);
    const unitDone = unit && !unit.expressions.includes(next?.id) && !o.parts.get(unit.id).final;
    return h("div", { class: "finish" }, cheer(), h("div", {},
      h("h2", {}, mastered ? "Bu bezelye doldu" : "Geriye anlam sorusu kaldı"),
      h("p", {}, mastered ? `Toplam ${o.totals.mastered} / ${o.totals.taught} ifade tamam.` : "Anlam sorusunu da doğru çözünce bu ifade tamamlanır."),
      !mastered ? nextBtn(2, "Alıştırmaya dön")
        : unitDone ? h("a", { class: "btn", href: `#/final/${unit.id}` }, "Bölüm finaline geç")
        : next ? h("a", { class: "btn", href: `#/exp/${next.id}` }, "Sıradaki ifade") : h("a", { class: "btn", href: "#/progress" }, "İlerlememi gör")));
  };
  const showSituation = () => {
    const p = e.practice[practiceIndex];
    situationBox.replaceChildren(h("p", {}, p.situation_tr), h("p", { class: "soft", lang: "en" }, p.situation_en));
    textarea.value = "";
    feedbackBox.replaceChildren();
  };
  showSituation();
  steps[3].el = h("div", { class: "step" }, h("h2", {}, "Şimdi sen söyle"), situationBox, textarea,
    h("div", { class: "row" }, checkBtn,
      e.practice.length > 1 ? h("button", { class: "btn quiet", onclick: () => { practiceIndex = (practiceIndex + 1) % e.practice.length; showSituation(); } }, "Başka bir durum") : null),
    feedbackBox);

  if (e.similarity === "direct") markDone(0);
  show(0);
  mount("page", h("article", { class: "split", style: `--c:${unitColor(unit)}` },
    h("div", { class: "split-stage" },
      backLink(unit ? `#/learn/${unit.id}` : "#/learn", unit?.tr || "Geri"),
      picture(e.id),
      h("div", { class: "split-title" },
        h("h1", { class: "phrase", lang: "en" }, e.text),
        h("p", {}, `${SIMILARITY_TR[e.similarity] || ""} Seviye ${e.level}.`),
        sound ? h("button", { class: "btn listen", onclick: () => speak(e.text) }, icon("sound"), "Dinle") : null)),
    h("div", { class: "split-body" }, tabs, body)));
}

// --- İlerlemem ---

function pageProgress() {
  const { content } = state;
  const o = overview();
  const { mastered, taught } = o.totals;
  mount("page", h("div", { class: "page" },
    h("div", { class: "page-head" },
      h("h1", {}, mastered ? `${taught} bezelyenin ${mastered} tanesi doldu` : "İlk bezelyeni doldur"),
      h("p", { class: "lead soft" }, "Anlam sorusunu doğru çözüp kendi cümleni de doğru kurunca bezelye dolar."),
      o.review.due.length ? h("p", {}, h("a", { href: "#/review" }, `Bugün ${o.review.due.length} ifadenin tekrar günü.`)) : o.review.next ? h("p", { class: "soft" }, `Sıradaki tekrar ${o.review.next === 1 ? "yarın" : `${o.review.next} gün sonra`}.`) : null),
    h("div", { class: "legend" }, STATE_TR.map((t, i) => h("span", { class: "state" }, peaState(i), t))),
    h("div", { class: "pods" }, content.units().map((u, i) => h("section", { class: "pod-col" },
      h("h2", {}, h("a", { href: `#/learn/${u.id}` }, `${i + 1}. ${u.tr}`)),
      h("div", { class: "pod-v" }, podShell(), h("ul", {}, u.expressions.map((id) => content.byId(id)).map((e) => h("li", {},
        h("a", { href: `#/exp/${e.id}` }, peaState(o.stateOf(e), false), h("span", {}, h("span", { class: "phrase", style: "display:block", lang: "en" }, e.text), h("span", { class: "sr" }, STATE_TR[o.stateOf(e)])))))))))),
  ));
}

// --- Test ---

const PHASE_WHEN = { pre: "Öğrenmeye başlamadan önce", post: "Öğrenme bitince", delayed: "Son-testten bir hafta sonra" };

function pageTestMenu() {
  const o = overview();
  const { content } = state;
  mount("page", h("div", { class: "page" },
    h("div", { class: "page-head" }, h("h1", {}, "Hangi testi çözüyorsun?"),
      h("p", { class: "lead soft" }, `Öğretmenin söyleyecek. ${content.test.part_a.length} anlam sorusu ve kısa yazma soruları var. Doğru ve yanlışlar gösterilmez.`)),
    h("div", { class: "phases" }, o.phases.map((p) => h("a", { class: "phase", href: `#/test/${p.id}` },
      h("div", {}, h("h2", {}, PHASE_TR[p.id]), h("p", {}, p.done ? "Tamamladın" : PHASE_WHEN[p.id])),
      p.done ? h("span", { class: "tick" }, icon("yes")) : null)))));
}

function pageTestRun(phase) {
  const { content, store } = state;
  const student = store.getStudent();
  const session = createTestSession({ test: content.test, content, phase, student, store });
  const answeredIds = new Set(
    store.events().filter((ev) => ev.student === student && ev.phase === phase && (ev.type === "test_a" || ev.type === "test_b"))
      .map((ev) => ev.item_id));
  const items = session.items();
  const next = items.find((it) => !answeredIds.has(it.item.id));
  const answeredCount = items.filter((it) => answeredIds.has(it.item.id)).length;
  const top = h("div", { class: "quiz-top" },
    h("div", { class: "row" }, backLink("#/test", next ? "Ara ver" : "Testler"), h("p", {}, next ? `${PHASE_TR[phase]}, soru ${answeredCount + 1} / ${items.length}` : PHASE_TR[phase])),
    h("div", { class: "bar", style: `--w:${(answeredCount / items.length) * 100}%` }, h("i")));

  if (!next) {
    mount("focus", h("div", { class: "quiz-page" }, top, cheer(), h("h1", {}, "Test bitti, teşekkürler!"),
      h("p", { class: "lead" }, "Cevapların kaydedildi. Sonuçları öğretmenin değerlendirecek."),
      h("div", {}, h("a", { class: "btn", href: "#/home" }, "Ana menüye dön"))));
    return;
  }
  const submit = (value) => {
    session.answer(next.item.id, value);
    syncSoon();
    render();
  };

  if (next.part === "A") {
    const it = next.item;
    mount("focus", h("div", { class: "quiz-page" }, top,
      answeredCount === 0 ? h("p", { class: "note" }, content.test.instructions_tr.part_a) : null,
      h("h1", { class: "question" }, it.question),
      h("div", { class: "opts" }, it.options.map((opt, i) => h("button", { class: "opt", onclick: () => submit(i) }, opt)))));
  } else {
    const it = next.item;
    const ta = h("textarea", { placeholder: "İngilizce cevabını yaz", maxlength: "500", "aria-label": "İngilizce cevabın", lang: "en" });
    const firstB = !items.some((x) => x.part === "B" && answeredIds.has(x.item.id));
    mount("focus", h("div", { class: "quiz-page" }, top,
      firstB ? h("p", { class: "note" }, content.test.instructions_tr.part_b) : null,
      h("div", { class: "situation" }, h("h1", { class: "question" }, it.situation_tr), h("p", { class: "soft", lang: "en" }, it.situation_en)),
      ta,
      h("div", {}, h("button", { class: "btn", onclick: () => submit(ta.value.trim() || "(boş)") }, "Kaydet ve devam et"))));
    ta.focus();
  }
}

// --- Anket ---

function pageSurvey() {
  const { content, store } = state;
  const sus = content.sus;
  if (overview().surveyDone) {
    mount("page", h("div", { class: "page" }, h("h1", {}, "Anketi doldurdun, teşekkürler!"), h("p", { class: "lead" }, "Cevapların uygulamayı geliştirmemize yardım edecek."),
      h("div", { style: "max-width:240px" }, cheer())));
    return;
  }
  const msg = h("p", { class: "error", role: "alert" });
  const labels = sus.scale.labels_tr;
  const form = h("form", { class: "survey", onsubmit: (ev) => {
    ev.preventDefault();
    const data = new FormData(form);
    const answers = sus.items.map((it) => data.get(it.id));
    const sets = [...form.querySelectorAll("fieldset")];
    sets.forEach((f, i) => f.classList.toggle("missing", !answers[i]));
    const missing = answers.filter((a) => !a).length;
    if (missing) {
      msg.textContent = `${missing} soru boş kaldı. Kırmızı olanları da işaretle.`;
      sets[answers.findIndex((a) => !a)].scrollIntoView({ block: "center", behavior: prefersReducedMotion() ? "auto" : "smooth" });
      return;
    }
    sus.items.forEach((it, i) => store.log({ type: "survey", item_id: it.id, answer: String(answers[i]) }));
    syncSoon();
    render();
  } },
    sus.items.map((it, n) => h("fieldset", {},
      h("legend", {}, `${n + 1}. ${it.tr}`, h("small", { lang: "en" }, it.en)),
      h("div", { class: "likert" },
        Array.from({ length: sus.scale.max - sus.scale.min + 1 }, (_, k) => {
          const v = sus.scale.min + k;
          return h("label", { title: labels[k] }, h("input", { type: "radio", name: it.id, value: String(v), "aria-label": `${v}, ${labels[k]}` }), String(v));
        })),
      h("div", { class: "likert-ends", "aria-hidden": "true" }, h("span", {}, labels[0]), h("span", {}, labels[labels.length - 1])))),
    msg,
    h("div", {}, h("button", { type: "submit", class: "btn" }, "Anketi gönder")));
  mount("page", h("div", { class: "page" },
    h("div", { class: "page-head" }, h("h1", {}, "Uygulamayı nasıl buldun?"), h("p", { class: "lead soft" }, "Her cümleye ne kadar katıldığını işaretle. Doğru ya da yanlış cevap yok.")),
    form));
}

// --- Öğretmen paneli ---

function pageTeacher() {
  const { store, content } = state;
  const back = backLink(store.getStudent() ? "#/home" : "#/", store.getStudent() ? "Ana menü" : "Öğrenci girişi");
  const frame = (...sections) => mount("focus", h("div", { class: "teacher" }, h("div", { class: "page-head" }, back, h("h1", {}, "Öğretmen paneli")), sections));
  const local = h("section", {},
    h("h2", {}, "Bu cihazdaki veriler"),
    h("p", { class: "soft" }, `${store.events().length} kayıt var. ` +
      (state.firebaseReady ? `Sunucuya gönderilmeyi bekleyen: ${store.unsyncedCount()}.` : "Sunucuya henüz bağlanılmadı.") + ` Sürüm ${APP_VERSION}.`),
    h("div", { class: "row" },
      h("button", { class: "btn quiet", onclick: () => download(`bw-cihaz-${today()}.csv`, eventsToCSV(store.events())) }, "Cihaz verisini indir (CSV)"),
      state.firebaseReady ? h("button", { class: "btn quiet", onclick: async () => { await store.sync(); render(); } }, "Şimdi gönder") : null));

  if (!state.teacherApi) {
    frame(h("section", {}, h("p", { class: "lead" }, "Sunucuya bağlanılıyor. İnternet yoksa yalnızca bu cihazdaki veriler indirilebilir.")), local);
    return;
  }

  const api = state.teacherApi;
  const msg = h("p", { class: "error", role: "alert" });
  if (!api.currentEmail()) {
    const email = h("input", { class: "field", type: "email", id: "t-email", autocomplete: "username" });
    const pass = h("input", { class: "field", type: "password", id: "t-pass", autocomplete: "current-password" });
    frame(
      h("section", {}, h("form", { onsubmit: async (ev) => {
        ev.preventDefault();
        msg.textContent = "";
        try { await api.signIn(email.value.trim(), pass.value); render(); }
        catch (err) { msg.textContent = err?.message || "Giriş yapılamadı."; }
      } },
        h("label", { for: "t-email" }, "E-posta"), email,
        h("label", { for: "t-pass" }, "Şifre"), pass, msg,
        h("button", { type: "submit", class: "btn" }, "Giriş yap"))),
      local);
    return;
  }

  const status = h("p", { class: "soft", role: "status" });
  const run = async (label, fn) => {
    status.className = "soft";
    status.textContent = `${label}…`;
    try { await fn(); status.textContent = `${label}: tamam.`; }
    catch (err) { status.className = "error"; status.textContent = err?.message || "Hata oluştu."; }
  };
  const reviewBox = h("div", { style: "display:grid;gap:14px;width:100%" });
  const loadReviews = () => run("Cümleler yükleniyor", async () => {
    const [all, reviews] = await Promise.all([api.fetchEvents({ type: "sentence" }), api.fetchReviews()]);
    const reviewed = new Set(reviews.map((r) => r.event_id));
    const pending = shuffle(all.filter((d) => !reviewed.has(d.id) && !/^(TEST|DEMO)/.test(d.student)));
    reviewBox.replaceChildren(
      h("p", {}, `İncelenen: ${reviewed.size}. Bekleyen: ${pending.length}. Aşağıda rastgele ${Math.min(20, pending.length)} cümle var.`),
      ...pending.slice(0, 20).map((d) => {
        let fb = {};
        try { fb = JSON.parse(d.feedback) || {}; } catch { /* bozuk kayıt */ }
        const exp = content.byId(d.expression_id);
        const practice = exp?.practice.find((p) => p.id === d.item_id);
        const save = (decision, note) => run("İnceleme kaydediliyor", async () => { await api.saveReview(d.id, decision, note); card.remove(); });
        const note = h("input", { class: "field", type: "text", placeholder: "Neresi yanlış? (kısa not)", maxlength: "300", "aria-label": "Neresi yanlış?" });
        const buttons = h("div", { class: "row" },
          h("button", { class: "btn", onclick: () => save("approve", "") }, "Karar doğru"),
          h("button", { class: "btn quiet", onclick: () => {
            buttons.replaceChildren(note, h("button", { class: "btn", onclick: () => save("reject", note.value.trim()) }, "Yanlış karar olarak kaydet"));
            note.focus();
          } }, "Karar yanlış"));
        const card = h("div", { class: "review" },
          h("p", { class: "phrase", style: "font-size:1.35rem", lang: "en" }, exp ? exp.text : d.expression_id),
          practice ? h("p", { class: "soft" }, practice.situation_tr) : null,
          h("p", { class: "answer", lang: "en" }, d.answer),
          h("p", {}, h("b", {}, `Uygulamanın kararı: ${(KIND_TR[fb.kind] || VERDICT_TR[fb.verdict] || "bilinmiyor").replace(/!$/, "")}. `), fb.message_tr || ""),
          fb.better_version ? h("p", {}, "Önerdiği cümle: ", h("b", { lang: "en" }, fb.better_version)) : null,
          buttons);
        return card;
      }));
  });

  frame(
    h("section", {},
      h("div", { class: "row" }, h("p", {}, `Giriş yapan: ${api.currentEmail()}`), h("button", { class: "btn quiet", onclick: async () => { await api.signOut(); render(); } }, "Çıkış yap"))),
    h("section", {},
      h("h2", {}, "Tüm öğrencilerin verileri"),
      h("div", { class: "row" },
        h("button", { class: "btn", onclick: () => run("Veriler indiriliyor", async () => {
          download(`events-${today()}.csv`, eventsToCSV(await api.fetchEvents()));
        }) }, "Tüm cevapları indir"),
        h("button", { class: "btn quiet", onclick: () => run("Puanlama dosyaları hazırlanıyor", async () => {
          const events = await api.fetchEvents({ type: "test_b" });
          const { sheetCSV, keyCSV } = buildRatingSheets(events, content, Math.random);
          download(`rating_sheet-${today()}.csv`, sheetCSV);
          download(`rating_key-${today()}.csv`, keyCSV);
        }) }, "Kör puanlama dosyalarını indir"),
        h("button", { class: "btn quiet", onclick: () => run("İncelemeler indiriliyor", async () => {
          const reviews = await api.fetchReviews();
          download(`reviews-${today()}.csv`, rowsToCSV(["event_id", "decision", "note", "ts", "teacher"], reviews));
        }) }, "Kontrol incelemelerini indir")),
      status),
    h("section", {},
      h("h2", {}, "Otomatik cümle kontrolünü denetle"),
      h("p", { class: "soft" }, "Uygulamanın verdiği karara katılıyor musunuz? Katılma oranı, rapora “otomatik kontrolün doğruluğu” olarak girer."),
      h("button", { class: "btn quiet", onclick: loadReviews }, "Cümleleri getir"),
      reviewBox),
    local);
}

// ---------------------------------------------------------------------------
// Yönlendirme (hash router)
// ---------------------------------------------------------------------------
const routes = [
  [/^#\/?$/, pageLogin],
  [/^#\/home$/, pageHome],
  [/^#\/learn$/, pageUnits],
  [/^#\/learn\/([a-z0-9_]+)$/, pageUnit],
  [/^#\/story\/([a-z0-9]+)$/, pageStory],
  [/^#\/final\/([a-z0-9]+)$/, pageFinal],
  [/^#\/review$/, pageReview],
  [/^#\/exp\/([a-z0-9]+)$/, pageExpression],
  [/^#\/progress$/, pageProgress],
  [/^#\/test$/, pageTestMenu],
  [/^#\/test\/(pre|post|delayed)$/, pageTestRun],
  [/^#\/survey$/, pageSurvey],
  [/^#\/teacher$/, pageTeacher],
];
const PUBLIC_ROUTES = new Set(["#/", "#", "", "#/teacher"]);

function render() {
  const hash = location.hash || "#/";
  if (!state.store.getStudent() && !PUBLIC_ROUTES.has(hash)) { location.hash = "#/"; return; }
  if ((hash === "#/" || hash === "#" || hash === "") && state.store.getStudent()) { location.hash = "#/home"; return; }
  for (const [pattern, page] of routes) {
    const m = hash.match(pattern);
    if (m) {
      try { page(...m.slice(1)); }
      catch (err) {
        console.error(err);
        mount("focus", h("div", { class: "quiz-page" }, thinking(), h("h1", {}, "Bu sayfa açılamadı"), h("p", { class: "error" }, String(err?.message || err)),
          h("div", {}, h("a", { class: "btn", href: "#/home" }, "Ana menüye dön"))));
      }
      updateStatus();
      updateMenu();
      offerUpdate();
      return;
    }
  }
  location.hash = "#/home";
}

// ---------------------------------------------------------------------------
// Başlatma
// ---------------------------------------------------------------------------
async function loadJSON(path) {
  const res = await fetch(path, { cache: "no-cache" });
  if (!res.ok) throw new Error(`${path} yüklenemedi (${res.status})`);
  return res.json();
}

let connecting = false;
async function connectFirebase() {
  if (state.firebaseReady || connecting || !FIREBASE_CONFIG) return;
  connecting = true;
  let fb = null;
  try {
    fb = await initFirebase({ config: FIREBASE_CONFIG, appCheck: APP_CHECK, sdkVersion: FIREBASE_SDK_VERSION });
  } finally {
    connecting = false;
  }
  if (!fb) return; // çevrimdışı veya ayarlanmamış → yerel modda devam; internet gelince tekrar denenir
  state.store.setBackend(createFirestoreBackend({ db: fb.db, fs: fb.fs }));
  state.teacherApi = createTeacherApi({ auth: fb.auth, db: fb.db, fs: fb.fs, authFns: fb.authFns });
  state.firebaseReady = true;
  syncSoon();
  // Sadece öğretmen sayfasını yeniden çiz (diğer sayfalarda kayıtlar iki kez tutulmasın).
  if (location.hash === "#/teacher") render(); else updateStatus();
}

async function boot() {
  if (canSpeak()) speechSynthesis.getVoices(); // Chrome ses listesini ilk istekten sonra hazırlar
  const [expressions, l1, guide, extra, course, test, sus] = await Promise.all([
    loadJSON("/data/expressions.json"),
    loadJSON("/data/l1_transfer.json"),
    loadJSON("/data/guide.json"),
    loadJSON("/data/extra.json"),
    loadJSON("/data/course.json"),
    loadJSON("/data/test.json"),
    loadJSON("/data/sus.json"),
  ]);
  state.content = createContent({ expressions, l1, guide, extra, course, test, sus });
  state.store = createStore({ storage: safeStorage(), appVersion: APP_VERSION, makeId });

  window.addEventListener("hashchange", render);
  window.addEventListener("online", () => {
    updateStatus();
    if (!state.firebaseReady) connectFirebase().catch(() => {});
    syncSoon();
  });
  window.addEventListener("offline", updateStatus);
  setInterval(syncSoon, 60_000);

  buildMenu();
  updateSideLinks();
  onInstallStateChange(updateSideLinks);
  // Bezelyelerin gözleri fareyi izler.
  window.addEventListener("pointermove", (ev) => {
    if (ev.pointerType !== "mouse") return;
    document.documentElement.style.setProperty("--lx", ((ev.clientX / innerWidth) * 2 - 1).toFixed(2));
    document.documentElement.style.setProperty("--ly", ((ev.clientY / innerHeight) * 2 - 1).toFixed(2));
  }, { passive: true });

  render();
  registerServiceWorker({ onUpdate: (apply) => { state.applyUpdate = apply; offerUpdate(); } });
  connectFirebase().catch((err) => console.warn("Firebase bağlanamadı, yerel modda devam:", err));
}

boot().catch((err) => {
  console.error(err);
  mount("focus", h("div", { class: "quiz-page" }, thinking(), h("h1", {}, "Uygulama açılamadı"),
    h("p", { class: "lead" }, "İnternet bağlantını kontrol edip sayfayı yenile."),
    h("p", { class: "error" }, String(err?.message || err))));
});
