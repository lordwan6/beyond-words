import { test } from "node:test";
import assert from "node:assert/strict";
import { checkQuiz, shuffledOptions, toOptionIndex } from "../../public/js/core/quiz.js";
import { seededRng } from "../../public/js/core/ids.js";
import { loadFixture } from "../fixtures/helpers.js";

const { expressions } = loadFixture("expressions.json");

test("checkQuiz accepts numbers and numeric strings", () => {
  const e = expressions[1]; // answer 1
  assert.equal(checkQuiz(e, 1), true);
  assert.equal(checkQuiz(e, "1"), true);
  assert.equal(checkQuiz(e, 0), false);
  assert.equal(checkQuiz(e, ""), false);
  assert.equal(checkQuiz(e, "1.0"), false);
  assert.equal(checkQuiz(e, -1), false);
  assert.equal(checkQuiz(e, null), false);
  assert.equal(checkQuiz(null, 1), false);
});

test("toOptionIndex", () => {
  assert.equal(toOptionIndex(" 2 "), 2);
  assert.equal(toOptionIndex(2.5), null);
  assert.equal(toOptionIndex("abc"), null);
});

test("shuffledOptions keeps the correct answer mapping (many seeds)", () => {
  for (const e of expressions) {
    for (let s = 0; s < 50; s++) {
      const r = shuffledOptions(e.quiz, seededRng(`seed${s}`));
      assert.equal(r.options.length, e.quiz.options.length);
      assert.equal(r.options[r.answer], e.quiz.options[e.quiz.answer], "shown answer is the right option");
      assert.deepEqual([...r.options].sort(), [...e.quiz.options].sort(), "same options");
      // order maps shown index → original index
      r.order.forEach((orig, shown) => assert.equal(r.options[shown], e.quiz.options[orig]));
      assert.equal(checkQuiz(e, r.order[r.answer]), true);
    }
  }
});

test("shuffledOptions does not change the input and really shuffles", () => {
  const quiz = { options: ["a", "b", "c", "d"], answer: 2 };
  const copy = JSON.parse(JSON.stringify(quiz));
  const orders = new Set();
  for (let s = 0; s < 30; s++) orders.add(shuffledOptions(quiz, seededRng(String(s))).options.join(""));
  assert.deepEqual(quiz, copy);
  assert.ok(orders.size > 5, "different seeds give different orders");
});
