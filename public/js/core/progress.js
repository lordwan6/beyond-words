// progress.js — öğrencinin ilerlemesi (kaç kart, kaç doğru, hangi ifadeler "öğrenildi").

import { groupsAreAssigned } from "./content.js";

/**
 * Read the verdict stored in a sentence event's feedback JSON ("correct" | "almost" | "try_again").
 * @param {{feedback?: string|null}} event
 * @returns {string|null}
 */
export function feedbackVerdict(event) {
  if (!event || typeof event.feedback !== "string") return null;
  try {
    const fb = JSON.parse(event.feedback);
    return fb && typeof fb.verdict === "string" ? fb.verdict : null;
  } catch {
    return null;
  }
}

/**
 * Compute progress per expression for one student.
 *
 * Only the meaning quiz counts as "quiz". Exercises are also saved with type "quiz", but they
 * have an item_id ("gap", "story", "rev-order", ...) and are ignored here, so "mastered" keeps
 * the same meaning for every student.
 *
 * An expression is "mastered" when the student has
 *   - at least one correct quiz answer, AND
 *   - at least one sentence whose stored feedback verdict is "correct".
 * byId contains every expression; totals leave out the hidden expressions.
 *
 * @param {object[]} events all events (other students are ignored)
 * @param {object[]} expressions list of expressions (e.g. content.learnable())
 * @param {string|null} student student code; null/undefined → use all events
 * @returns {{
 *   byId: Record<string, {views: number, quiz_attempts: number, quiz_correct: number,
 *                         sentence_attempts: number, sentence_ok: number, mastered: boolean}>,
 *   totals: {mastered: number, taught: number}
 * }}
 */
export function computeProgress(events, expressions, student) {
  const list = Array.isArray(expressions) ? expressions : [];
  const byId = {};
  for (const e of list) {
    byId[e.id] = { views: 0, quiz_attempts: 0, quiz_correct: 0, sentence_attempts: 0, sentence_ok: 0, mastered: false };
  }

  for (const ev of Array.isArray(events) ? events : []) {
    if (!ev || (student && ev.student !== student)) continue;
    const p = byId[ev.expression_id];
    if (!p) continue;
    if (ev.type === "card_view") p.views++;
    else if (ev.type === "quiz") {
      if (ev.item_id) continue; // exercise
      p.quiz_attempts++;
      if (ev.correct === true) p.quiz_correct++;
    } else if (ev.type === "sentence") {
      p.sentence_attempts++;
      if (feedbackVerdict(ev) === "correct") p.sentence_ok++;
    }
  }

  for (const p of Object.values(byId)) p.mastered = p.quiz_correct > 0 && p.sentence_ok > 0;

  const taught = groupsAreAssigned(list) ? list.filter((e) => e.group !== "hidden" && e.group) : list;
  return {
    byId,
    totals: {
      mastered: taught.filter((e) => byId[e.id].mastered).length,
      taught: taught.length,
    },
  };
}
