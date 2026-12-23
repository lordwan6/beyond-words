// Arayüz kontrolleri: her öğretilen ifadenin çizimi var mı, dosyalar önbellekte mi?
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (rel) => readFileSync(new URL(`../../public/${rel}`, import.meta.url), "utf8");
const { expressions } = JSON.parse(read("data/expressions.json"));
const extra = JSON.parse(read("data/extra.json")).expressions;
const course = JSON.parse(read("data/course.json"));
const art = read("js/ui/art.js");
const more = read("js/ui/art-more.js");
const screens = read("js/ui/exercises.js") + read("js/ui/story.js");
const app = read("js/app.js");
const HOSTS = ["www.gstatic.com", "fonts.googleapis.com", "fonts.gstatic.com"];

test("every taught and extra expression has its own picture, and no picture is left over", () => {
  const ids = [...art.matchAll(/^ {2}(e\d\d):/gm), ...more.matchAll(/^ {4}(x\d\d):/gm)].map((m) => m[1]).sort();
  assert.deepEqual(ids, [...expressions.filter((e) => e.group === "taught"), ...extra].map((e) => e.id).sort());
});

test("every unit has a known colour, a drawing and five expressions (a pod holds five peas)", () => {
  const css = read("css/app.css");
  assert.equal(course.units.length, 10);
  for (const u of course.units) {
    assert.match(css, new RegExp(`--${u.color}:`), `${u.id} rengi`);
    assert.equal(u.expressions.length, 5, u.id);
    assert.ok(u.expressions.includes(u.art), `${u.id} çizimi kendi ifadesinden`);
  }
  for (const who of Object.keys(course.cast)) assert.match(more, new RegExp(`^ {4}${who}: head\\(`, "m"), `${who} yüzü`);
});

test("interface modules are precached for offline use", () => {
  const sw = read("sw.js");
  for (const m of app.matchAll(/from "\.\/((?:ui|core)\/[a-z-]+\.js)"/g)) assert.ok(sw.includes(`"/js/${m[1]}"`), m[1]);
});

test("the app only talks to Firebase and Google Fonts", () => {
  const all = [app, screens, read("sw.js"), read("js/config.js"), read("js/firebase/init.js"), read("index.html"), ...["checker", "grammar", "closest", "text"].map((n) => read(`js/check/${n}.js`))].join("\n");
  const hosts = new Set([...all.matchAll(/https:\/\/([a-z0-9.-]+\.[a-z]+)/gi)].map((m) => m[1]));
  assert.deepEqual([...hosts].sort(), [...HOSTS].sort());
});

test("the sentence checker is self-contained, so another project can copy the folder", () => {
  const outside = ["checker", "grammar", "closest", "text"].flatMap((n) => [...read(`js/check/${n}.js`).matchAll(/from "([^"]+)"/g)].map((m) => m[1])).filter((p) => !p.startsWith("./"));
  assert.deepEqual([...new Set(outside)].sort(), ["../core/matcher.js", "../core/normalize.js"].filter((p) => outside.includes(p)));
  assert.doesNotMatch(["checker", "grammar", "closest", "text"].map((n) => read(`js/check/${n}.js`)).join(""), /\(\?<[=!]/, "eski iPhone'larda lookbehind çalışmaz");
});
