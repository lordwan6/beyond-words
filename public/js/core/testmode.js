// testmode.js — ön-test / son-test / gecikmeli test oturumu.
// Part A: 30 multiple-choice meaning questions. Part B: write-a-sentence items
// (only the ones with in_test === true). Every answer is logged through the store.

import { seededRng, shuffle } from "./ids.js";
import { matchesExpression } from "./matcher.js";
import { toOptionIndex } from "./quiz.js";
import { PHASES } from "./store.js";

const TEST_TYPES = ["test_a", "test_b"];

// Used by hasCompletedPhase only when the test definition is not given (contracts §3.3).
const DEFAULT_PART_A_COUNT = 30;
const DEFAULT_PART_B_COUNT = 15;

/**
 * First answer per item_id for one student and phase (later duplicates are ignored).
 * @returns {Map<string, object>}
 */
function firstAnswers(events, student, phase) {
  const map = new Map();
  const list = (Array.isArray(events) ? events : [])
    .filter((e) => e && e.student === student && e.phase === phase && TEST_TYPES.includes(e.type))
    .sort((a, b) => (String(a.ts) < String(b.ts) ? -1 : String(a.ts) > String(b.ts) ? 1 : 0)); // oldest first
  for (const e of list) if (!map.has(e.item_id)) map.set(e.item_id, e);
  return map;
}

/**
 * Create a test session for one student and one phase.
 *
 * Item order is deterministic: part A is shuffled with seededRng(student + ":" + phase + ":A"),
 * part B with seededRng(student + ":" + phase + ":B"). So after a page reload the
 * student sees the same order, but different students get different orders.
 * Part A options are shown in their ORIGINAL order (simple; answer index = original index).
 * The `rng` argument is accepted for contract compatibility but NOT used (see above).
 *
 * @param {object} opts
 * @param {object} opts.test parsed test.json
 * @param {{byId: (id: string) => object|null}} opts.content createContent(...) result
 * @param {"pre"|"post"|"delayed"} opts.phase
 * @param {string} [opts.student] defaults to store.getStudent(); must equal it
 * @param {object} opts.store createStore(...) result
 * @param {() => number} [opts.rng] unused
 */
export function createTestSession({ test, content, phase, student, store, rng } = {}) {
  void rng; // intentionally unused, see JSDoc
  if (!PHASES.includes(phase)) throw new Error(`Unknown phase: ${phase}`);
  if (!test || !Array.isArray(test.part_a) || !Array.isArray(test.part_b)) throw new Error("Invalid test definition");
  if (!store) throw new Error("store is required");
  const who = student || store.getStudent();
  if (!who || store.getStudent() !== who) throw new Error("Student must be set in the store before the test");

  const partA = shuffle(test.part_a, seededRng(`${who}:${phase}:A`));
  const partB = shuffle(test.part_b.filter((b) => b.in_test === true), seededRng(`${who}:${phase}:B`));

  /** item id → { part, item } */
  const lookup = new Map();
  for (const item of partA) lookup.set(item.id, { part: "A", item });
  for (const item of partB) lookup.set(item.id, { part: "B", item });

  const answered = () => firstAnswers(store.events({ student: who, phase }), who, phase);

  function countAnswered(list, map) {
    return list.filter((it) => map.has(it.id)).length;
  }

  return {
    /**
     * All items in the order to show them: part A first, then part B.
     * Each item has flat fields AND `item` (the same data nested, for UIs that
     * prefer `it.item.question`). The right answer and rater_note are NOT included.
     * @returns {Array<object>} A: {part, id, expression_id, question, options, answered, item}
     *                          B: {part, id, expression_id, situation_tr, situation_en, answered, item}
     */
    items() {
      const map = answered();
      const a = partA.map((it) => {
        const item = { id: it.id, expression_id: it.expression_id, question: it.question, options: it.options.slice() };
        return { part: "A", ...item, answered: map.has(it.id), item };
      });
      const b = partB.map((it) => {
        const item = { id: it.id, expression_id: it.expression_id, situation_tr: it.situation_tr, situation_en: it.situation_en };
        return { part: "B", ...item, answered: map.has(it.id), item };
      });
      return [...a, ...b];
    },

    /**
     * Save the answer to one item. If the item was already answered in this
     * phase, nothing new is saved and the FIRST answer event is returned.
     * @param {string} itemId e.g. "ta05" or "tb12"
     * @param {number|string} value part A: option index (original order); part B: the student's text
     * @param {{ms?: number}} [extra] optional time spent on the item
     * @returns {object} the event
     */
    answer(itemId, value, extra = {}) {
      const found = lookup.get(itemId);
      if (!found) throw new Error(`Unknown test item: ${itemId}`);
      const previous = answered().get(itemId);
      if (previous) return { ...previous };

      const { part, item } = found;
      const ms = extra && typeof extra.ms === "number" ? extra.ms : null;
      if (part === "A") {
        const idx = toOptionIndex(value);
        if (idx === null || idx >= item.options.length) throw new RangeError(`Invalid option index: ${value}`);
        return store.log({
          type: "test_a",
          expression_id: item.expression_id,
          phase,
          item_id: item.id,
          answer: String(idx),
          correct: idx === item.answer,
          ms,
        });
      }
      const text = value === null || value === undefined ? "" : String(value).trim();
      const expression = content && typeof content.byId === "function" ? content.byId(item.expression_id) : null;
      return store.log({
        type: "test_b",
        expression_id: item.expression_id,
        phase,
        item_id: item.id,
        answer: text,
        correct: null, // rated later by humans
        auto_match: expression ? matchesExpression(text, expression) : null,
        ms,
      });
    },

    /** @returns {{answered: number, total: number, partA: {answered: number, total: number}, partB: {answered: number, total: number}}} */
    progress() {
      const map = answered();
      const a = countAnswered(partA, map);
      const b = countAnswered(partB, map);
      return {
        answered: a + b,
        total: partA.length + partB.length,
        partA: { answered: a, total: partA.length },
        partB: { answered: b, total: partB.length },
      };
    },

    /** @returns {boolean} true when every item is answered */
    done() {
      const map = answered();
      return countAnswered(partA, map) + countAnswered(partB, map) === partA.length + partB.length;
    },

    /** Part A score (first answers only). @returns {{correct: number, answered: number, total: number}} */
    scoreA() {
      const map = answered();
      let correct = 0;
      let answeredA = 0;
      for (const it of partA) {
        const ev = map.get(it.id);
        if (!ev) continue;
        answeredA++;
        if (ev.correct === true) correct++;
      }
      return { correct, answered: answeredA, total: partA.length };
    },
  };
}

/**
 * Has the student finished this phase of the test?
 * = every part A item and every part B item with in_test === true is answered.
 *
 * @param {object[]} events
 * @param {string} student
 * @param {"pre"|"post"|"delayed"} phase
 * @param {object} [test] parsed test.json (extra 4th argument, recommended).
 *        Without it we only count answers: >= 30 part A and >= 15 part B (contract sizes).
 * @returns {boolean}
 */
export function hasCompletedPhase(events, student, phase, test) {
  const map = firstAnswers(events, student, phase);
  if (test && Array.isArray(test.part_a) && Array.isArray(test.part_b)) {
    const needA = test.part_a.map((a) => a.id);
    const needB = test.part_b.filter((b) => b.in_test === true).map((b) => b.id);
    const need = [...needA, ...needB];
    return need.length > 0 && need.every((id) => map.has(id));
  }
  let a = 0;
  let b = 0;
  for (const e of map.values()) {
    if (e.type === "test_a") a++;
    else b++;
  }
  return a >= DEFAULT_PART_A_COUNT && b >= DEFAULT_PART_B_COUNT;
}
