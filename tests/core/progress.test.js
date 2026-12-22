import { test } from "node:test";
import assert from "node:assert/strict";
import { computeProgress, feedbackVerdict } from "../../public/js/core/progress.js";
import { loadFixture } from "../fixtures/helpers.js";

const { expressions } = loadFixture("expressions.json");

function ev(type, expression_id, extra = {}) {
  return { student: "OGR-07", type, expression_id, correct: null, feedback: null, ...extra };
}
const fb = (verdict) => JSON.stringify({ source: "rule", verdict });

test("counts views, quizzes and sentences per expression", () => {
  const events = [
    ev("card_view", "e01"),
    ev("card_view", "e01"),
    ev("quiz", "e01", { correct: false }),
    ev("quiz", "e01", { correct: true }),
    ev("sentence", "e01", { feedback: fb("almost") }),
    ev("sentence", "e01", { feedback: fb("correct") }),
    ev("card_view", "e02"),
    ev("card_view", "e01", { student: "OTHER" }),
    ev("session_start", null),
    ev("card_view", "unknown"),
  ];
  const p = computeProgress(events, expressions, "OGR-07");
  assert.deepEqual(p.byId.e01, { views: 2, quiz_attempts: 2, quiz_correct: 1, sentence_attempts: 2, sentence_ok: 1, mastered: true });
  assert.deepEqual(p.byId.e02, { views: 1, quiz_attempts: 0, quiz_correct: 0, sentence_attempts: 0, sentence_ok: 0, mastered: false });
  assert.deepEqual(Object.keys(p.byId).sort(), ["e01", "e02", "e03", "e04"]);
  assert.deepEqual(p.totals, { mastered: 1, taught: 2 });
});

test("mastered needs BOTH a correct quiz and a correct sentence", () => {
  const onlyQuiz = computeProgress([ev("quiz", "e02", { correct: true })], expressions, "OGR-07");
  assert.equal(onlyQuiz.byId.e02.mastered, false);
  const onlySentence = computeProgress([ev("sentence", "e02", { feedback: fb("correct") })], expressions, "OGR-07");
  assert.equal(onlySentence.byId.e02.mastered, false);
  const almost = computeProgress([ev("quiz", "e02", { correct: true }), ev("sentence", "e02", { feedback: fb("almost"), correct: true })], expressions, "OGR-07");
  assert.equal(almost.byId.e02.mastered, false, "uses the stored feedback verdict");
});

test("totals count only taught expressions (hidden e03 mastered does not count)", () => {
  const events = [ev("quiz", "e03", { correct: true }), ev("sentence", "e03", { feedback: fb("correct") })];
  const p = computeProgress(events, expressions, "OGR-07");
  assert.equal(p.byId.e03.mastered, true);
  assert.deepEqual(p.totals, { mastered: 0, taught: 2 });
});

test("bad feedback JSON is not counted; empty inputs are fine", () => {
  assert.equal(feedbackVerdict({ feedback: "{bad" }), null);
  assert.equal(feedbackVerdict({ feedback: null }), null);
  const p = computeProgress(null, null, "OGR-07");
  assert.deepEqual(p, { byId: {}, totals: { mastered: 0, taught: 0 } });
});
