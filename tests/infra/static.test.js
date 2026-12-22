// Statik kontroller: söz dizimi, manifest, ikonlar, önbellek listesi, Firebase yapılandırma dosyaları.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, existsSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import path from "node:path";

const ROOT = fileURLToPath(new URL("../../", import.meta.url));
const PUBLIC = path.join(ROOT, "public");
const read = (rel) => readFileSync(path.join(ROOT, rel), "utf8");
const readJSON = (rel) => JSON.parse(read(rel));

// Bu testin varlığını zorunlu tutmadığı arayüz, çekirdek ve içerik dosyaları.
const ALLOWLIST = new Set([
  "index.html", "css/app.css", "js/app.js",
  "js/core/normalize.js", "js/core/matcher.js", "js/core/content.js", "js/core/quiz.js", "js/core/ids.js",
  "js/core/store.js", "js/core/progress.js", "js/core/testmode.js", "js/core/export.js",
  "js/check/checker.js", "js/check/grammar.js", "js/check/closest.js", "js/check/text.js", "data/guide.json",
  "data/extra.json", "data/course.json", "js/core/course.js", "js/core/review.js", "js/core/voice.js", "js/ui/exercises.js", "js/ui/story.js", "js/ui/art-more.js",
]);
const isAllowlisted = (rel) => ALLOWLIST.has(rel) || /^data\/[a-z0-9_]+\.json$/.test(rel);

function pngSize(rel) {
  const buf = readFileSync(path.join(PUBLIC, rel));
  assert.equal(buf.toString("ascii", 1, 4), "PNG", `${rel} is a PNG`);
  return [buf.readUInt32BE(16), buf.readUInt32BE(20)];
}

test("node --check: sw.js, pwa.js and all infra modules parse", () => {
  for (const rel of ["public/sw.js", "public/js/pwa.js", "public/js/config.js", "public/js/firebase/init.js",
    "public/js/firebase/firestore-backend.js", "public/js/firebase/teacher.js"] ) {
    const r = spawnSync(process.execPath, ["--check", path.join(ROOT, rel)], { encoding: "utf8" });
    assert.equal(r.status, 0, `${rel}: ${r.stderr}`);
  }
});

test("manifest.webmanifest fields", () => {
  const m = readJSON("public/manifest.webmanifest");
  assert.equal(m.name, "Beyond Words");
  assert.equal(m.short_name, "Beyond Words");
  assert.equal(m.lang, "tr");
  assert.equal(m.start_url, "/");
  assert.equal(m.scope, "/");
  assert.equal(m.display, "standalone");
  assert.equal(m.orientation, "any");
  assert.equal(m.background_color, "#ffffff");
  assert.equal(m.theme_color, "#2b5cff");
  assert.ok(typeof m.description === "string" && m.description.length > 10);
  const find = (size, purpose) => m.icons.find((i) => i.sizes === size && (i.purpose || "any").split(" ").includes(purpose));
  assert.ok(find("192x192", "any"));
  assert.ok(find("512x512", "any"));
  assert.ok(find("512x512", "maskable"));
  for (const icon of m.icons) {
    assert.equal(icon.type, "image/png");
    const rel = icon.src.replace(/^\//, "");
    assert.ok(existsSync(path.join(PUBLIC, rel)), `${icon.src} exists`);
    const [w, h] = pngSize(rel);
    assert.equal(`${w}x${h}`, icon.sizes, `${icon.src} dimensions`);
  }
});

test("apple-touch-icon is 180x180", () => {
  assert.deepEqual(pngSize("icons/apple-touch-icon.png"), [180, 180]);
});

test("every precached path exists under public/ or is on the allowlist", () => {
  const src = read("public/sw.js");
  const list = [...(/const PRECACHE_URLS = \[([\s\S]*?)\];/.exec(src)[1]).matchAll(/"([^"]+)"/g)].map((m) => m[1]);
  assert.ok(list.length >= 14);
  assert.equal(new Set(list).size, list.length, "no duplicates");
  const missing = [];
  for (const url of list) {
    assert.ok(url.startsWith("/"), url);
    if (url === "/") continue;
    const rel = url.slice(1);
    if (!existsSync(path.join(PUBLIC, rel)) && !isAllowlisted(rel)) missing.push(url);
  }
  assert.deepEqual(missing, []);
});

test("sw.js cache version matches APP_VERSION in config.js; config exports", async () => {
  const cfg = await import("../../public/js/config.js");
  const src = read("public/sw.js");
  const cacheVersion = /const CACHE_VERSION = "([^"]+)"/.exec(src)[1];
  assert.equal(cacheVersion, `bw-v${cfg.APP_VERSION}`, "bump CACHE_VERSION in sw.js together with APP_VERSION");
  assert.match(cfg.APP_VERSION, /^\d+\.\d+\.\d+$/);
  assert.ok(cfg.APP_VERSION.length <= 20, "fits the v field (<=20 chars)");
  assert.ok(cfg.FIREBASE_CONFIG === null || (typeof cfg.FIREBASE_CONFIG.apiKey === "string" && typeof cfg.FIREBASE_CONFIG.projectId === "string"));
  assert.equal(cfg.AI_CONFIG, undefined, "yapay zekâ kaldırıldı");
  assert.ok(["recaptcha-v3", "recaptcha-enterprise"].includes(cfg.APP_CHECK.provider));
  assert.ok(cfg.APP_CHECK.siteKey === null || typeof cfg.APP_CHECK.siteKey === "string");
  assert.equal(cfg.FIREBASE_SDK_VERSION, "13.5.1");
});

test("firebase.json: hosting public/, SPA rewrite, sw.js no-cache, firestore files", () => {
  const f = readJSON("firebase.json");
  assert.equal(f.hosting.public, "public");
  assert.equal(f.hosting.cleanUrls, false);
  assert.deepEqual(f.hosting.rewrites, [{ source: "**", destination: "/index.html" }]);
  const header = (src) => f.hosting.headers.find((h) => h.source === src)?.headers.find((x) => x.key === "Cache-Control")?.value;
  assert.equal(header("/sw.js"), "no-cache");
  assert.equal(header("/icons/**"), "public, max-age=86400");
  assert.equal(f.firestore.rules, "firestore.rules");
  assert.equal(f.firestore.indexes, "firestore.indexes.json");
  assert.ok(existsSync(path.join(ROOT, "firestore.rules")));
});

test("firestore.indexes.json has the (type, ts) composite index used by the teacher query", () => {
  const idx = readJSON("firestore.indexes.json");
  assert.ok(Array.isArray(idx.fieldOverrides));
  const ev = idx.indexes.find((i) => i.collectionGroup === "events");
  assert.ok(ev);
  assert.equal(ev.queryScope, "COLLECTION");
  assert.deepEqual(ev.fields, [{ fieldPath: "type", order: "ASCENDING" }, { fieldPath: "ts", order: "ASCENDING" }]);
});

test("firestore.rules: structure and consistency with the event contract", async () => {
  const rules = read("firestore.rules");
  const { EVENT_FIELDS } = await import("../../public/js/firebase/firestore-backend.js");
  assert.match(rules, /^rules_version = '2';/m);
  // ayraç dengesi (yorumlar ve dizeler hariç)
  const code = rules.replace(/\/\/.*$/gm, "").replace(/'[^']*'|"[^"]*"/g, "''");
  let depth = 0;
  for (const ch of code) {
    if (ch === "{") depth++;
    if (ch === "}") depth--;
    assert.ok(depth >= 0, "unbalanced braces");
  }
  assert.equal(depth, 0, "unbalanced braces");
  const keysBlock = /function eventKeys\(\)\s*\{\s*return \[([\s\S]*?)\];/.exec(rules)[1];
  const keys = [...keysBlock.matchAll(/"([^"]+)"/g)].map((m) => m[1]);
  assert.deepEqual([...keys].sort(), [...EVENT_FIELDS, "server_ts"].sort());
  const types = [...(/d\.type in \[([^\]]*)\]/.exec(rules)[1]).matchAll(/"([^"]+)"/g)].map((m) => m[1]);
  assert.deepEqual(types, ["session_start", "card_view", "quiz", "sentence", "test_a", "test_b", "survey"]);
  assert.match(rules, /'\^\[A-Z0-9-\]\{3,20\}\$'/, "student regex");
  assert.match(rules, /d\.server_ts == request\.time/);
  // teacherEmails() en az bir e-posta içermeli, hepsi küçük harf olmalı (kural .lower() ile karşılaştırır)
  const emails = (rules.match(/function teacherEmails\(\)\s*\{\s*return\s*\[([^\]]*)\]/) || [])[1] || "";
  const list = [...emails.matchAll(/"([^"]+)"/g)].map((m) => m[1]);
  assert.ok(list.length >= 1, "teacherEmails() boş");
  for (const e of list) assert.match(e, /^[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}$/, `öğretmen e-postası küçük harf ve geçerli olmalı: ${e}`);
  assert.match(rules, /match \/events\/\{eventId\}[\s\S]*allow read: if isTeacher\(\);[\s\S]*allow delete: if false;/);
  assert.match(rules, /match \/reviews\/\{reviewId\}/);
  assert.match(rules, /match \/\{document=\*\*\} \{\s*allow read, write: if false;/);
});
