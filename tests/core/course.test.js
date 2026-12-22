// Ders düzeni: ek ifadeler, alıştırmalar, bölüm ilerlemesi ve aralıklı tekrar. (Metin denetimi: tools/validate_content.py)
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createContent } from "../../public/js/core/content.js";
import { computeProgress } from "../../public/js/core/progress.js";
import { lessonExercises, reviewExercises, orderSentence, unitProgress, words, shuffle } from "../../public/js/core/course.js";
import { reviewPlan, dayNumber, INTERVALS } from "../../public/js/core/review.js";
import { checkSentence } from "../../public/js/check/checker.js";
import { checkGrammar } from "../../public/js/check/grammar.js";
import { cleanText } from "../../public/js/check/text.js";
import { matchesExpression } from "../../public/js/core/matcher.js";

const load = (n) => JSON.parse(readFileSync(new URL(`../../public/data/${n}.json`, import.meta.url), "utf8"));
const extra = load("extra"), course = load("course");
const content = createContent({ expressions: load("expressions"), l1: load("l1_transfer"), guide: load("guide"), extra, course, test: load("test"), sus: load("sus") });
const S = "OGR-07";
const quiz = (id, item_id, correct, day, hour = 10) => ({ type: "quiz", student: S, expression_id: id, item_id, correct, ts: new Date(2027, 0, day, hour).toISOString() });
const none = (list) => assert.equal(list.length, 0, `\n${list.length} sorun:\n- ${list.join("\n- ")}`);

test("50 öğrenilecek ifade var; her birinin bölümü, kartı ve rehberi tam", () => {
  assert.equal(content.learnable().length, 50);
  assert.equal(content.all().length, 20);
  assert.equal(content.taught().length, 20);
  assert.ok(content.learnable().every((e) => e.group === "taught" || e.group === "extra"));
  for (const e of content.learnable()) assert.ok(content.unitOf(e.id) && content.card(e.id) && content.guide(e.id).frame, e.id);
});

test("ek ifadelerde örnek cevaplar hatasız geçer, doğru örnekler 'correct' olur", () => {
  const bad = [], l1Rules = content.l1Rules();
  for (const e of extra.expressions) {
    const guide = content.guide(e.id);
    for (const [practiceId, s] of Object.entries(guide.situations)) for (const sentence of s.samples) {
      const r = checkSentence({ expression: e, guide, practiceId, sentence, l1Rules });
      if (r.kind !== "perfect") bad.push(`${practiceId} "${sentence}" → ${r.kind} ${r.issues.map((i) => i.tr).join(" ")}`);
    }
    for (const sentence of e.match.positive) {
      const r = checkSentence({ expression: e, guide, sentence, l1Rules });
      if (r.verdict !== "correct") bad.push(`${e.id} "${sentence}" → ${r.kind}`);
    }
  }
  none(bad);
});

test("hikâye, örnek ve günlük cümlelerinde dil bilgisi yanlış alarmı yok", () => {
  const split = (s) => (s.match(/[^.!?]+[.!?]*["”]?/g) || []).map((x) => x.trim());
  const texts = [
    ...course.units.flatMap((u) => [...u.story.filter((l) => l.tr).map((l) => l.text), ...u.diary.map((d) => d.text.replace("___", d.gap))]),
    ...Object.values(course.cards).flatMap((c) => c.examples.map((x) => x.en)),
  ];
  none(texts.flatMap(split).flatMap((s) => checkGrammar(cleanText(s)).issues.filter((i) => i.sev === "error").map((i) => `"${s}" → ${i.tr}`)));
});

test("her ifadeden altı-yedi alıştırma çıkar; anlam sorusu başta ve item'sız", () => {
  for (const e of content.learnable()) {
    const list = lessonExercises(e, content.card(e.id), { others: content.learnable(), sound: true });
    assert.deepEqual(list.map((x) => x.item), [null, "gap", "listen", "fits", "reply", "order", "fix"], e.id);
    assert.equal(list[0].answer, e.quiz.answer);
    for (const x of list) if (x.kind === "choice") assert.equal(new Set(x.options).size, x.options.length, `${e.id} ${x.item}: aynı seçenek iki kez`);
    assert.deepEqual(lessonExercises(e, content.card(e.id), { others: content.learnable() }).map((x) => x.item), [null, "gap", "fits", "reply", "order", "fix"], "ses yoksa dinleme sorusu çıkmaz");
  }
});

test("kelime dizme: karışık kelimeler aynı cümleyi kurar ve doğru sırayla başlamaz", () => {
  for (const e of content.learnable()) {
    const x = orderSentence(content.card(e.id));
    assert.ok(x && matchesExpression(x.en, e), e.id);
    const ex = lessonExercises(e, content.card(e.id)).find((y) => y.kind === "order");
    assert.deepEqual([...ex.words].sort(), words(x.en).sort());
    assert.notEqual(ex.words.join(" "), words(x.en).join(" "));
  }
  assert.deepEqual(shuffle([1, 2, 3], () => 0), [2, 3, 1]);
});

test("alıştırma cevapları ilerlemede sayılmaz, yalnızca anlam sorusu sayılır", () => {
  const p = computeProgress([quiz("e02", "gap", true, 1), quiz("e02", "story", true, 1), quiz("x01", undefined, true, 1)], content.learnable(), S);
  assert.equal(p.byId.e02.quiz_attempts, 0);
  assert.equal(p.byId.x01.quiz_correct, 1);
  assert.equal(p.totals.taught, 50);
});

test("bölüm ilerlemesi hikâye ve final cevaplarından hesaplanır", () => {
  const u = content.unit("u01");
  const all = (item) => u.expressions.map((id) => quiz(id, item, false, 1));
  assert.deepEqual(unitProgress(u, [], S), { story: false, final: false });
  assert.deepEqual(unitProgress(u, all("story"), S), { story: true, final: false });
  assert.deepEqual(unitProgress(u, [...all("match"), ...all("diary")], S), { story: false, final: true });
  assert.deepEqual(unitProgress(u, all("story"), "BASKA"), { story: false, final: false });
});

test("aralıklı tekrar: 1, 3, 7, 16, 35 gün; yanlışta baştan", () => {
  const ids = ["e02", "x01"];
  const plan = (events, day) => reviewPlan(events, ids, S, new Date(2027, 0, day, 9));
  assert.deepEqual(plan([quiz("e02", "gap", true, 1)], 9), { due: [], next: null, byId: {} }, "alıştırma plana sokmaz");
  const first = [quiz("e02", null, false, 1), quiz("e02", null, true, 1)];
  assert.deepEqual(plan(first, 1).due, []);
  assert.equal(plan(first, 1).next, 1);
  assert.deepEqual(plan(first, 2).due, ["e02"]);
  const second = [...first, quiz("e02", "rev-recall", true, 2)];
  assert.equal(plan(second, 2).next, INTERVALS[1]);
  assert.deepEqual(plan(second, 4).due, []);
  assert.deepEqual(plan(second, 5).due, ["e02"]);
  assert.equal(plan([...second, quiz("e02", "rev-gap", false, 5)], 5).next, 1, "yanlış cevap başa döndürür");
  assert.equal(plan([...second, quiz("e02", "rev-gap", true, 3)], 3).next, 2, "günü gelmeden verilen cevap planı değiştirmez");
  let day = 1; const done = [...first];
  for (const gap of INTERVALS) done.push(quiz("e02", "rev-recall", true, (day += gap)));
  assert.deepEqual([plan(done, 400).due, plan(done, 400).next], [[], null], "beş tekrardan sonra biter");
  assert.equal(dayNumber(new Date(2027, 0, 2, 0, 5)) - dayNumber(new Date(2027, 0, 1, 23, 55)), 1, "gün gece yarısı değişir");
});

test("günün tekrarı düzeye göre zorlaşır ve kayıtları 'rev-' ile başlar", () => {
  const kinds = [0, 1, 2, 3, 4].map((level) => reviewExercises(["x07"], { byId: { x07: { level } } }, content)[0].item);
  assert.deepEqual(kinds, ["rev-recall", "rev-gap", "rev-reply", "rev-order", "rev-fix"]);
  assert.ok(kinds.every((k) => k.length <= 40), "Firestore kuralı: item_id en çok 40 karakter");
});
