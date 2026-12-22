import { test } from "node:test";
import assert from "node:assert/strict";
import { eventsToCSV, buildRatingSheets, csvCell, EVENT_COLUMNS } from "../../public/js/core/export.js";
import { seededRng } from "../../public/js/core/ids.js";
import { fixtureContent } from "../fixtures/helpers.js";

const content = fixtureContent();

/** Minimal RFC 4180 parser for checking our output. */
function parseCSV(text) {
  assert.equal(text.charCodeAt(0), 0xfeff, "starts with BOM");
  const s = text.slice(1);
  const rows = [];
  let row = [];
  let cell = "";
  let i = 0;
  let quoted = false;
  while (i < s.length) {
    const ch = s[i];
    if (quoted) {
      if (ch === '"' && s[i + 1] === '"') { cell += '"'; i += 2; continue; }
      if (ch === '"') { quoted = false; i++; continue; }
      cell += ch; i++; continue;
    }
    if (ch === '"') { quoted = true; i++; continue; }
    if (ch === ",") { row.push(cell); cell = ""; i++; continue; }
    if (ch === "\r" && s[i + 1] === "\n") { row.push(cell); rows.push(row); row = []; cell = ""; i += 2; continue; }
    assert.notEqual(ch, "\n", "bare LF outside quotes is not allowed");
    cell += ch; i++;
  }
  assert.equal(row.length, 0, "file ends with CRLF");
  assert.equal(cell, "");
  return rows;
}

function event(over = {}) {
  return {
    id: "ev0000000000000000001", student: "OGR-07", type: "quiz", expression_id: "e01", phase: null,
    item_id: null, answer: "1", correct: true, auto_match: null, feedback: null, attempt_no: 1, ms: 1200,
    ts: "2026-03-01T09:00:00.000Z", v: "1.0.0", ...over,
  };
}

test("csvCell quoting", () => {
  assert.equal(csvCell(null), "");
  assert.equal(csvCell(undefined), "");
  assert.equal(csvCell(true), "true");
  assert.equal(csvCell(false), "false");
  assert.equal(csvCell(0), "0");
  assert.equal(csvCell("plain"), "plain");
  assert.equal(csvCell("a,b"), '"a,b"');
  assert.equal(csvCell('say "hi"'), '"say ""hi"""');
  assert.equal(csvCell("line1\nline2"), '"line1\nline2"');
  assert.equal(csvCell("cr\r"), '"cr\r"');
  assert.equal(csvCell("Şağıöç"), "Şağıöç");
});

test("eventsToCSV: BOM, CRLF, exact column order, values", () => {
  const fb = JSON.stringify({ source: "rule", message_tr: "Harika, \"çok\" iyi!\nDevam et.", verdict: "correct" });
  const events = [
    event(),
    event({ id: "ev0000000000000000002", type: "sentence", answer: 'I\'m in seventh heaven, "really"!\nYes', correct: false, auto_match: true, feedback: fb, attempt_no: null, ms: null }),
  ];
  const csv = eventsToCSV(events);
  assert.ok(csv.startsWith("﻿id,student,type,expression_id,phase,item_id,answer,correct,auto_match,attempt_no,ms,ts,v,feedback\r\n"));
  const rows = parseCSV(csv);
  assert.deepEqual(rows[0], EVENT_COLUMNS);
  assert.deepEqual(rows[0], ["id", "student", "type", "expression_id", "phase", "item_id", "answer", "correct", "auto_match", "attempt_no", "ms", "ts", "v", "feedback"]);
  assert.equal(rows.length, 3);
  assert.deepEqual(rows[1], ["ev0000000000000000001", "OGR-07", "quiz", "e01", "", "", "1", "true", "", "1", "1200", "2026-03-01T09:00:00.000Z", "1.0.0", ""]);
  assert.equal(rows[2][6], 'I\'m in seventh heaven, "really"!\nYes');
  assert.equal(rows[2][7], "false");
  assert.equal(rows[2][8], "true");
  assert.equal(rows[2][9], "");
  assert.equal(rows[2][13], fb);
  assert.deepEqual(JSON.parse(rows[2][13]).message_tr, "Harika, \"çok\" iyi!\nDevam et.");
});

test("eventsToCSV with no events → only the header", () => {
  assert.equal(eventsToCSV([]), "﻿" + EVENT_COLUMNS.join(",") + "\r\n");
  assert.equal(eventsToCSV(null), "﻿" + EVENT_COLUMNS.join(",") + "\r\n");
});

function testB(n, over = {}) {
  return event({
    id: `tb-event-000000000${String(n).padStart(3, "0")}`, type: "test_b", phase: "pre", item_id: "tb01", expression_id: "e01",
    answer: `answer ${n}`, correct: null, auto_match: false, attempt_no: null, ms: null,
    student: `S${String(n).padStart(2, "0")}`, ts: `2026-03-01T09:00:${String(n % 60).padStart(2, "0")}.000Z`, ...over,
  });
}

test("buildRatingSheets: only test_b, shuffled, anonymous sheet + key", () => {
  const events = [
    event(), // quiz → ignored
    event({ id: "testa-00000000000000001", type: "test_a", phase: "pre", item_id: "ta01" }),
    ...Array.from({ length: 12 }, (_, i) => testB(i + 1, i % 2 ? { phase: "post", item_id: "tb03", expression_id: "e03" } : {})),
  ];
  events[5].answer = 'Hello, "world"\nnew line';
  const { sheetCSV, keyCSV } = buildRatingSheets(events, content, seededRng("rate"));
  const sheet = parseCSV(sheetCSV);
  const key = parseCSV(keyCSV);
  assert.deepEqual(sheet[0], ["row_id", "situation_en", "target_expression", "answer", "score"]);
  assert.deepEqual(key[0], ["row_id", "event_id", "student", "phase", "item_id", "expression_id"]);
  assert.equal(sheet.length, 13);
  assert.equal(key.length, 13);
  assert.deepEqual(sheet.slice(1).map((r) => r[0]), Array.from({ length: 12 }, (_, i) => `R${String(i + 1).padStart(3, "0")}`));

  // no student code or phase anywhere in the sheet
  for (const ev of events) {
    assert.ok(!sheetCSV.includes(ev.student), "student code not in sheet");
  }
  assert.ok(!/\b(pre|post|delayed)\b/.test(sheetCSV.replace(/answer \d+/g, "")), "phase not in sheet");
  assert.ok(sheet.slice(1).every((r) => r[4] === ""), "score column empty");

  // the key maps every row back to its event
  const byId = new Map(events.map((e) => [e.id, e]));
  for (let i = 1; i < sheet.length; i++) {
    const [rowId, situation, target, answer] = sheet[i];
    const k = key.find((r) => r[0] === rowId);
    const ev = byId.get(k[1]);
    assert.equal(ev.type, "test_b");
    assert.equal(answer, ev.answer);
    assert.equal(k[2], ev.student);
    assert.equal(k[3], ev.phase);
    assert.equal(k[4], ev.item_id);
    assert.equal(k[5], ev.expression_id);
    assert.equal(target, content.byId(ev.expression_id).text);
    assert.equal(situation, content.test.part_b.find((b) => b.id === ev.item_id).situation_en);
  }

  // rows are shuffled (not in the original order) and deterministic for the same rng
  const originalOrder = events.filter((e) => e.type === "test_b").map((e) => e.id);
  const keyOrder = key.slice(1).map((r) => r[1]);
  assert.notDeepEqual(keyOrder, originalOrder);
  assert.equal(buildRatingSheets(events, content, seededRng("rate")).keyCSV, keyCSV);
});

test("buildRatingSheets: duplicate answers for the same student/phase/item keep the earliest", () => {
  const a = testB(1, { ts: "2026-03-01T09:00:05.000Z", answer: "second" });
  const b = testB(2, { student: a.student, ts: "2026-03-01T09:00:01.000Z", answer: "first" });
  const { keyCSV, sheetCSV } = buildRatingSheets([a, b, b], content, seededRng("x"));
  const key = parseCSV(keyCSV);
  assert.equal(key.length, 2);
  assert.equal(key[1][1], b.id);
  assert.ok(sheetCSV.includes("first") && !sheetCSV.includes("second"));
});

test("buildRatingSheets: situation with quotes is escaped; unknown items give empty cells", () => {
  const e1 = testB(1, { item_id: "tb04", expression_id: "e04" });
  const e2 = testB(2, { item_id: "tb99", expression_id: "e99" });
  const sheet = parseCSV(buildRatingSheets([e1, e2], content, seededRng("y")).sheetCSV);
  const r1 = sheet.find((r) => r[3] === e1.answer);
  assert.equal(r1[1], 'Your friend wants to tell you a story, "a long one".');
  assert.equal(r1[2], "I'm all ears.");
  const r2 = sheet.find((r) => r[3] === e2.answer);
  assert.equal(r2[1], "");
  assert.equal(r2[2], "");
});
