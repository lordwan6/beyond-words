// export.js — verileri CSV olarak dışa aktarma (Excel ve Python ile açılır), contracts §7.
// CSV rules: UTF-8 BOM at the start (so Excel shows Turkish letters correctly),
// CRLF line endings, RFC 4180 quoting.

import { shuffle } from "./ids.js";

export const EVENT_COLUMNS = [
  "id", "student", "type", "expression_id", "phase", "item_id", "answer",
  "correct", "auto_match", "attempt_no", "ms", "ts", "v", "feedback",
];
export const RATING_SHEET_COLUMNS = ["row_id", "situation_en", "target_expression", "answer", "score"];
export const RATING_KEY_COLUMNS = ["row_id", "event_id", "student", "phase", "item_id", "expression_id"];

const BOM = "﻿";
const CRLF = "\r\n";

/**
 * Turn one value into a CSV cell.
 * null/undefined → empty, booleans → true/false. A cell is wrapped in double
 * quotes if it contains a comma, a quote or a line break; quotes are doubled.
 * @param {unknown} value
 * @returns {string}
 */
export function csvCell(value) {
  if (value === null || value === undefined) return "";
  const s = typeof value === "boolean" ? (value ? "true" : "false") : String(value);
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

/**
 * Build a CSV text from a header and rows of values.
 * @param {string[]} columns
 * @param {Array<unknown[]>} rows
 * @returns {string} BOM + lines, every line ends with CRLF
 */
export function toCSV(columns, rows) {
  const lines = [columns.map(csvCell).join(",")];
  for (const row of rows) lines.push(row.map(csvCell).join(","));
  return BOM + lines.join(CRLF) + CRLF;
}

/**
 * Export events as events.csv (column order from contracts §7).
 * @param {object[]} events
 * @returns {string}
 */
export function eventsToCSV(events) {
  const list = Array.isArray(events) ? events : [];
  return toCSV(EVENT_COLUMNS, list.map((e) => EVENT_COLUMNS.map((c) => e[c])));
}

/**
 * Build the blind rating files for part B answers (only test_b events).
 *
 * - Rows are shuffled with rng, so raters cannot guess phase or student from the order.
 * - rating_sheet.csv: row_id, situation_en, target_expression (expression text), answer, score (empty).
 *   It contains NO student code and NO phase.
 * - rating_key.csv: row_id → event_id, student, phase, item_id, expression_id (kept by the teacher).
 * - Duplicates (same student + phase + item) keep only the earliest answer.
 *
 * @param {object[]} events
 * @param {{byId: (id: string) => object|null, test?: object}} content createContent(...) result
 * @param {() => number} [rng]
 * @returns {{sheetCSV: string, keyCSV: string}}
 */
export function buildRatingSheets(events, content, rng = Math.random) {
  const partB = new Map();
  const testPartB = content && content.test && Array.isArray(content.test.part_b) ? content.test.part_b : [];
  for (const item of testPartB) partB.set(item.id, item);

  // only test_b, oldest first, one answer per student/phase/item
  const seen = new Set();
  const list = (Array.isArray(events) ? events : [])
    .filter((e) => e && e.type === "test_b")
    .sort((a, b) => (String(a.ts) < String(b.ts) ? -1 : String(a.ts) > String(b.ts) ? 1 : 0))
    .filter((e) => {
      const key = `${e.student}|${e.phase}|${e.item_id}`;
      if (seen.has(key) || seen.has(`id:${e.id}`)) return false;
      seen.add(key);
      seen.add(`id:${e.id}`);
      return true;
    });

  const rows = shuffle(list, rng);
  const width = Math.max(3, String(rows.length).length);
  const sheetRows = [];
  const keyRows = [];
  rows.forEach((e, i) => {
    const rowId = "R" + String(i + 1).padStart(width, "0");
    const item = partB.get(e.item_id);
    const expression = content && typeof content.byId === "function" ? content.byId(e.expression_id) : null;
    sheetRows.push([rowId, item ? item.situation_en : "", expression ? expression.text : "", e.answer, null]);
    keyRows.push([rowId, e.id, e.student, e.phase, e.item_id, e.expression_id]);
  });

  return {
    sheetCSV: toCSV(RATING_SHEET_COLUMNS, sheetRows),
    keyCSV: toCSV(RATING_KEY_COLUMNS, keyRows),
  };
}
