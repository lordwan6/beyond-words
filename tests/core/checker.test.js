// Cümle kontrol motorunun testleri. İki soru: doğru cümleye yanlış alarm veriyor mu, hatalı cümlede doğru yeri gösteriyor mu?
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { checkSentence } from "../../public/js/check/checker.js";
import { checkGrammar } from "../../public/js/check/grammar.js";
import { findClosest } from "../../public/js/check/closest.js";
import { cleanText, tokenize, diffWords, looksTurkish } from "../../public/js/check/text.js";
import { matchesExpression, findL1Issues } from "../../public/js/core/matcher.js";
import { normalize } from "../../public/js/core/normalize.js";

const load = (n) => JSON.parse(readFileSync(new URL(`../../public/data/${n}.json`, import.meta.url), "utf8"));
const { expressions } = load("expressions");
const guide = load("guide").expressions;
const extra = load("extra");
const { rules } = load("l1_transfer");
const part_b = load("test").part_b;
const byId = Object.fromEntries(expressions.map((e) => [e.id, e]));
const taught = expressions.filter((e) => e.group === "taught");
const isHidden = (r) => byId[r.expression_id]?.group === "hidden";
const check = (pid, sentence, more = {}) => checkSentence({ expression: byId[pid.slice(0, 3)], guide: guide[pid.slice(0, 3)], practiceId: pid, sentence, l1Rules: rules, isHidden, ...more });
const none = (list) => assert.equal(list.length, 0, `\n${list.length} sorun:\n- ${list.join("\n- ")}`);
const sentences = (s) => (s.match(/[^.!?]+[.!?]*["”]?/g) || []).map((x) => x.trim());

test("guide.json: her öğretilen ifade ve her durum için içerik var", () => {
  assert.deepEqual(Object.keys(guide).sort(), taught.map((e) => e.id).sort());
  for (const e of taught) {
    const g = guide[e.id];
    assert.ok(g.frame && g.frame_tr && g.forms.length, e.id);
    assert.deepEqual(Object.keys(g.situations).sort(), e.practice.map((p) => p.id).sort());
    for (const s of Object.values(g.situations)) assert.equal(s.samples.length, 3, e.id);
    assert.equal(g.dialogues.length, 2, e.id);
    for (const d of g.dialogues) assert.ok(d.some((l) => matchesExpression(l.text, e)), `${e.id}: diyalogda ifade yok`);
  }
});

test("test durumları rehbere sızmamış", () => {
  const texts = Object.values(guide).flatMap((g) => [g.frame, ...g.dialogues.flat().map((l) => l.text), ...Object.values(g.situations).flatMap((s) => s.samples)]);
  const leaks = [];
  const scenes = new Set(part_b.map((b) => normalize(b.situation_en)));
  for (const t of texts) if (scenes.has(normalize(t))) leaks.push(`test durumu: ${t}`);
  none(leaks);
});

test("gizli tutulan bir çeviri kuralı öğrenciye gösterilmez, yalnızca kayda geçer", () => {
  const r = check("e24p1", "I'm over the moon! Health to your hands!", { isHidden: (rule) => rule.id === "t14" });
  assert.equal(r.verdict, "correct");
  assert.deepEqual(r.l1_transfer, []);
  assert.deepEqual(r.silent_rules, ["t14"]);
});

test("bütün örnek cevaplar kendi durumunda hatasız geçer", () => {
  const bad = [];
  for (const g of Object.values(guide)) for (const [pid, s] of Object.entries(g.situations)) for (const x of s.samples) {
    const r = check(pid, x);
    if (r.kind !== "perfect") bad.push(`${pid} "${x}" → ${r.kind} ${r.issues.map((i) => i.tr).join(" ")}`);
  }
  none(bad);
});

test("ifadelerin doğrulanmış örnek cümleleri 'correct' olur", () => {
  const bad = [];
  for (const e of taught) for (const x of e.match.positive) {
    const r = checkSentence({ expression: e, guide: guide[e.id], sentence: x, l1Rules: rules, isHidden });
    if (r.verdict !== "correct") bad.push(`${e.id} "${x}" → ${r.kind}`);
  }
  none(bad);
});

test("doğru İngilizce cümlelerde dil bilgisi yanlış alarmı yok (projedeki 1000'den fazla cümle)", () => {
  const corpus = [
    ...[...expressions, ...extra.expressions].flatMap((e) => [...sentences(e.en_explanation), ...e.match.positive, ...e.match.negative, ...e.dialogue.map((l) => l.text), ...e.practice.flatMap((p) => sentences(p.situation_en)), ...sentences(e.quiz.question), ...e.quiz.options]),
    ...[...Object.values(guide), ...Object.values(extra.guide)].flatMap((g) => g.dialogues.flat().map((l) => l.text)),
    ...[...rules, ...extra.rules].flatMap((r) => [...sentences(r.correct), ...r.negative]),
    ...part_b.flatMap((b) => sentences(b.situation_en)),
    ...load("sus").items.map((i) => i.en),
    ...readFileSync(new URL("../fixtures/correct-sentences.txt", import.meta.url), "utf8").split("\n").filter(Boolean),
  ].filter((s) => !/couldnt/.test(s)); // bilerek kesme işaretsiz yazılmış örnek
  assert.ok(corpus.length > 1000);
  none(corpus.flatMap((s) => checkGrammar(cleanText(s)).issues.filter((x) => x.sev === "error").map((x) => `"${s}" ${x.id}: ${x.from} → ${x.to}`)));
});

// durum | öğrencinin cümlesi | karar | tür | düzeltilmiş cümle ("-" = düzeltme yok)
const CASES = readFileSync(new URL("../fixtures/student-sentences.txt", import.meta.url), "utf8").split("\n").filter((l) => l && !l.startsWith("#")).map((l) => l.split("|").map((x) => x.trim()));
for (const [pid, sentence, verdict, kind, corrected] of CASES) {
  test(`öğrenci cümlesi: ${pid} "${sentence}"`, () => {
    const r = check(pid, sentence);
    assert.equal(`${r.verdict}/${r.kind}`, `${verdict}/${kind}`);
    assert.equal(r.better_version || "-", corrected);
    if (r.better_version && r.verdict !== "try_again") { // önerdiğimiz cümle yeniden kontrol edilince hatasız çıkmalı
      const again = check(pid, r.better_version);
      assert.notEqual(again.kind, "small_fix", `öneri hâlâ hatalı: ${r.better_version}`);
      if (!r.issues.some((i) => i.id === "context")) assert.equal(again.verdict, "correct", `öneri kabul edilmiyor: ${r.better_version} (${again.kind})`);
    }
  });
}

test("çeviri kuralının düzeltmesi hatayı gerçekten giderir", () => {
  const bad = [];
  for (const r of rules) for (const s of r.fix ? r.positive : []) {
    const out = checkSentence({ expression: byId[r.expression_id] || byId.e02, guide: {}, sentence: s, l1Rules: [r] });
    const own = out.l1_transfer.find((x) => x.rule_id === r.id)?.own;
    if (own && findL1Issues(out.better_version, [r]).length) bad.push(`${r.id} "${s}" → "${out.better_version}"`);
  }
  none(bad);
});

test("örnek cevap görüldükten sonra kopyası kabul edilmez, görülmeden aynısı yazılırsa kabul edilir", () => {
  const sample = guide.e11.situations.e11p1.samples[0];
  assert.equal(check("e11p1", sample).verdict, "correct");
  const r = check("e11p1", sample.toLowerCase(), { samplesShown: true });
  assert.equal(`${r.verdict}/${r.kind}`, "almost/copied");
  assert.equal(check("e22p1", "No way! What a small world!", { samplesShown: true }).verdict, "correct", "kısa cevap doğal olarak aynı çıkabilir");
});

test("yaklaşan ifade: hangi kelimenin eksik, fazla ya da yanlış olduğu işaretlenir", () => {
  const near = findClosest("I go there once on blue moon", guide.e11.forms);
  assert.deepEqual(near.words, [{ t: "once", k: "same" }, { t: "on", k: "del" }, { t: "in", k: "add" }, { t: "a", k: "add" }, { t: "blue", k: "same" }, { t: "moon", k: "same" }]);
  assert.equal(near.corrected, "I go there once in a blue moon");
  assert.equal(findClosest("I like apples", guide.e11.forms), null);
  assert.equal(findClosest("The cat is under the table", guide.e25.forms), null);
});

test("hiçbir girdi hata fırlatmaz ve sonuç kayda sığar (6000 karakter)", () => {
  const inputs = [null, undefined, "", "   ", "!!!", "😀", "a", "x".repeat(500), "is ".repeat(166), "I'm over the moon ".repeat(27), "<b>no worries</b>", "\\ ( [ * + ? $1"];
  for (const e of taught) for (const s of inputs) {
    const r = checkSentence({ expression: e, guide: guide[e.id], practiceId: `${e.id}p1`, sentence: s, l1Rules: rules });
    assert.ok(["correct", "almost", "try_again"].includes(r.verdict));
    assert.ok(!r.error, `${e.id}: ${r.error}`);
    assert.ok(JSON.stringify(r).length < 6000, `${e.id} çok uzun: ${JSON.stringify(r).length}`);
  }
  assert.equal(checkSentence({ expression: byId.e02, guide: { checks: [{ id: "x", patterns: ["("], tr: "" }] }, sentence: "No worries!" }).verdict, "correct", "bozuk rehber öğrenciyi durdurmaz");
});

test("motor ifadeden bağımsız da çalışır: serbest bir paragrafı düzeltir (yazma projesi gibi yerlerde kullanılabilir)", () => {
  const g = checkGrammar(cleanText("My name is Ali. Yesterday I go to school and i didnt had breakfast. I go to the home. She have two brother and they likes football. My team winned. I want to can speak english."));
  assert.equal(g.corrected, "My name is Ali. Yesterday I went to school and I didn't have breakfast. I go home. She has two brothers and they like football. My team won. I want to be able to speak English.");
  assert.ok(g.issues.every((x) => x.id && x.tr));
});

test("metin araçları", () => {
  assert.deepEqual(tokenize("I'm mouth-watering!").map((t) => t.text), ["I'm", "mouth-watering"]);
  assert.equal(looksTurkish("Sorun değil, dert etme"), true);
  assert.equal(looksTurkish("My friend Ayşe is here"), false);
  assert.deepEqual(diffWords("I go home", "I went home"), [{ t: "I", k: "same" }, { t: "go", k: "del" }, { t: "went", k: "add" }, { t: "home", k: "same" }]);
  assert.deepEqual(diffWords("on blue moon", "in blue moon.").at(-1), { t: "blue moon.", k: "same" }, "eklenen nokta kelimeyi değişmiş göstermez");
});
