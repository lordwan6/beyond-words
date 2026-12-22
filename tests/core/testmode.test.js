import { test } from "node:test";
import assert from "node:assert/strict";
import { createTestSession, hasCompletedPhase } from "../../public/js/core/testmode.js";
import { createStore } from "../../public/js/core/store.js";
import { fixtureContent, fakeStorage, fakeClock } from "../fixtures/helpers.js";

const content = fixtureContent();

function setup(student = "OGR-07", phase = "pre", storage = fakeStorage()) {
  const store = createStore({ storage, now: fakeClock(), appVersion: "t" });
  store.setStudent(student);
  const session = createTestSession({ test: content.test, content, phase, student, store });
  return { store, session, storage };
}

test("items: all part A, then only in_test part B; options in original order", () => {
  const { session } = setup();
  const items = session.items();
  const a = items.filter((i) => i.part === "A");
  const b = items.filter((i) => i.part === "B");
  assert.equal(a.length, 4);
  assert.deepEqual(b.map((i) => i.id).sort(), ["tb01", "tb03"]);
  assert.ok(items.slice(0, 4).every((i) => i.part === "A"), "part A comes first");
  const ta03 = a.find((i) => i.id === "ta03");
  assert.deepEqual(ta03.options, content.test.part_a[2].options);
  assert.ok(!("answer" in ta03), "correct answer is not given to the UI");
  assert.ok(b.every((i) => i.situation_en && i.situation_tr && !("rater_note" in i)));
  assert.ok(items.every((i) => i.answered === false));
  // nested `item` has the same data (for UIs that use it.item.*)
  assert.deepEqual(ta03.item, { id: "ta03", expression_id: "e03", question: ta03.question, options: ta03.options });
  assert.ok(!("answer" in ta03.item));
  assert.ok(b.every((i) => i.item.id === i.id && i.item.situation_en === i.situation_en && !("rater_note" in i.item)));
});

test("order is deterministic per student + phase", () => {
  const order = (student, phase) => setup(student, phase).session.items().map((i) => i.id).join(",");
  assert.equal(order("OGR-07", "pre"), order("OGR-07", "pre"));
  // with only 4 + 2 items some seeds may give the same order; check many students
  const orders = new Set();
  for (let i = 10; i < 30; i++) orders.add(order(`OGR-${i}`, "pre"));
  assert.ok(orders.size > 3, "different students get different orders");
  const phaseOrders = new Set();
  for (let i = 10; i < 30; i++) for (const p of ["pre", "post", "delayed"]) phaseOrders.add(order(`OGR-${i}`, p));
  assert.ok(phaseOrders.size > orders.size, "phase is part of the seed");
});

test("answer part A logs test_a with correct computed", () => {
  const { session, store } = setup();
  const e = session.answer("ta02", 0, { ms: 1500 });
  assert.equal(e.type, "test_a");
  assert.equal(e.phase, "pre");
  assert.equal(e.item_id, "ta02");
  assert.equal(e.expression_id, "e02");
  assert.equal(e.answer, "0");
  assert.equal(e.correct, true);
  assert.equal(e.ms, 1500);
  assert.equal(session.answer("ta01", "3").correct, false);
  assert.equal(store.events({ type: "test_a" }).length, 2);
  assert.throws(() => session.answer("ta03", 9), RangeError);
  assert.throws(() => session.answer("ta03", "x"), RangeError);
  assert.throws(() => session.answer("nope", 0), /Unknown test item/);
  assert.throws(() => session.answer("tb02", "text"), /Unknown test item/, "part B items not in test cannot be answered");
});

test("answer part B logs test_b with auto_match and correct null", () => {
  const { session } = setup();
  const yes = session.answer("tb01", "  I was in seventh heaven!  ");
  assert.equal(yes.type, "test_b");
  assert.equal(yes.answer, "I was in seventh heaven!");
  assert.equal(yes.correct, null);
  assert.equal(yes.auto_match, true);
  const no = session.answer("tb03", "I said hello to everyone.");
  assert.equal(no.auto_match, false);
});

test("answering the same item twice keeps only the first answer", () => {
  const { session, store } = setup();
  const first = session.answer("ta01", 1);
  const second = session.answer("ta01", 2);
  assert.deepEqual(second, first);
  const firstB = session.answer("tb01", "first");
  assert.equal(session.answer("tb01", "second").answer, "first");
  assert.equal(firstB.answer, "first");
  assert.equal(store.events({ item_id: "ta01" }).length, 1);
  assert.equal(store.events({ item_id: "tb01" }).length, 1);
});

test("progress, done, scoreA and resume after reload", () => {
  const storage = fakeStorage();
  const { session } = setup("OGR-07", "post", storage);
  assert.deepEqual(session.progress(), { answered: 0, total: 6, partA: { answered: 0, total: 4 }, partB: { answered: 0, total: 2 } });
  session.answer("ta01", 1); // correct
  session.answer("ta02", 3); // wrong
  assert.deepEqual(session.scoreA(), { correct: 1, answered: 2, total: 4 });
  assert.equal(session.done(), false);

  // reload: a new store + session on the same storage continues
  const again = setup("OGR-07", "post", storage).session;
  assert.equal(again.progress().answered, 2);
  assert.equal(again.items().filter((i) => i.answered).length, 2);
  again.answer("ta03", 2);
  again.answer("ta04", 1);
  again.answer("tb01", "in seventh heaven");
  assert.equal(again.done(), false);
  again.answer("tb03", "We broke the ice.");
  assert.equal(again.done(), true);
  assert.deepEqual(again.scoreA(), { correct: 3, answered: 4, total: 4 });
});

test("phases are separate", () => {
  const storage = fakeStorage();
  const pre = setup("OGR-07", "pre", storage).session;
  pre.answer("ta01", 1);
  const post = setup("OGR-07", "post", storage).session;
  assert.equal(post.progress().answered, 0);
  assert.notDeepEqual(post.answer("ta01", 0).phase, "pre");
});

test("hasCompletedPhase", () => {
  const { session, store } = setup("OGR-07", "pre");
  for (const it of session.items()) session.answer(it.id, it.part === "A" ? 0 : "something");
  const events = store.events();
  assert.equal(hasCompletedPhase(events, "OGR-07", "pre", content.test), true);
  assert.equal(hasCompletedPhase(events, "OGR-07", "post", content.test), false);
  assert.equal(hasCompletedPhase(events, "OGR-08", "pre", content.test), false);
  const missingOne = events.filter((e) => e.item_id !== "tb03");
  assert.equal(hasCompletedPhase(missingOne, "OGR-07", "pre", content.test), false);
  // without the test definition the contract sizes (30 + 15) are used
  assert.equal(hasCompletedPhase(events, "OGR-07", "pre"), false);
  const big = [];
  for (let i = 1; i <= 30; i++) big.push({ student: "S01", phase: "pre", type: "test_a", item_id: `ta${i}`, ts: "1" });
  for (let i = 1; i <= 15; i++) big.push({ student: "S01", phase: "pre", type: "test_b", item_id: `tb${i}`, ts: "1" });
  assert.equal(hasCompletedPhase(big, "S01", "pre"), true);
  assert.equal(hasCompletedPhase(big.slice(1), "S01", "pre"), false);
});

test("createTestSession checks its inputs", () => {
  const store = createStore({ storage: null });
  assert.throws(() => createTestSession({ test: content.test, content, phase: "pre", store }), /Student must be set/);
  store.setStudent("OGR-07");
  assert.throws(() => createTestSession({ test: content.test, content, phase: "mid", store }), /Unknown phase/);
  assert.throws(() => createTestSession({ test: null, content, phase: "pre", store }), /Invalid test/);
  assert.throws(() => createTestSession({ test: content.test, content, phase: "pre", student: "OGR-99", store }), /Student must be set/);
  assert.ok(createTestSession({ test: content.test, content, phase: "pre", store }), "student defaults to the store's");
});
