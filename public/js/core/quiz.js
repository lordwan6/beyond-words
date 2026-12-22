// quiz.js — uygulama içi anlam sorusu (çoktan seçmeli).

/**
 * Turn an option index (number or numeric string like "2") into an integer,
 * or return null if it is not a valid non-negative integer.
 * @param {unknown} value
 * @returns {number|null}
 */
export function toOptionIndex(value) {
  if (typeof value === "number" && Number.isInteger(value) && value >= 0) return value;
  if (typeof value === "string" && /^\s*\d+\s*$/.test(value)) return Number(value.trim());
  return null;
}

/**
 * Is the chosen option the right answer of expression.quiz?
 * IMPORTANT: optionIndex is the index in the ORIGINAL quiz.options order.
 * (If you show shuffled options, convert with `order[shownIndex]`, see shuffledOptions.)
 *
 * @param {{quiz: {answer: number}}} expression
 * @param {number|string} optionIndex
 * @returns {boolean}
 */
export function checkQuiz(expression, optionIndex) {
  const idx = toOptionIndex(optionIndex);
  if (idx === null || !expression || !expression.quiz) return false;
  return idx === expression.quiz.answer;
}

/**
 * Shuffle the quiz options (Fisher–Yates) and keep track of the right answer.
 *
 * Returns:
 *   options – the options in the new (shown) order
 *   answer  – index of the correct option in the NEW order
 *   order   – order[shownIndex] = original index (extra field, use it to log
 *             the original option index as the event `answer`)
 *
 * @param {{options: string[], answer: number}} quiz
 * @param {() => number} [rng] random number generator returning [0,1)
 * @returns {{options: string[], answer: number, order: number[]}}
 */
export function shuffledOptions(quiz, rng = Math.random) {
  const n = quiz && Array.isArray(quiz.options) ? quiz.options.length : 0;
  const order = Array.from({ length: n }, (_, i) => i);
  for (let i = n - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [order[i], order[j]] = [order[j], order[i]];
  }
  return {
    options: order.map((orig) => quiz.options[orig]),
    answer: order.indexOf(quiz ? quiz.answer : -1),
    order,
  };
}
