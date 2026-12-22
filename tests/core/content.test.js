import { test } from "node:test";
import assert from "node:assert/strict";
import { createContent, taughtExpressions, groupsAreAssigned } from "../../public/js/core/content.js";
import { loadFixture, fixtureContent } from "../fixtures/helpers.js";

test("content helpers with fixtures", () => {
  const c = fixtureContent();
  assert.equal(c.categories.length, 4);
  assert.equal(c.all().length, 4);
  assert.equal(c.byId("e03").text, "Break the ice.");
  assert.equal(c.byId("nope"), null);
  assert.deepEqual(c.taught().map((e) => e.id), ["e01", "e02"]);
  assert.equal(c.groupsAssigned, true);
  assert.deepEqual(c.byCategory("feelings").map((e) => e.id), ["e01"]);
  assert.deepEqual(c.byCategory("social").map((e) => e.id), [], "hidden / unassigned are left out by default");
  assert.deepEqual(c.byCategory("social", { taughtOnly: false }).map((e) => e.id), ["e03", "e04"]);
  assert.deepEqual(c.l1Rules().map((r) => r.id), ["t01", "t02", "t03"]);
  assert.equal(c.test.part_a.length, 4);
  assert.equal(c.sus.items.length, 3);
});

test("all() / taught() / l1Rules() return copies", () => {
  const c = fixtureContent();
  c.all().pop();
  c.taught().pop();
  c.l1Rules().pop();
  assert.equal(c.all().length, 4);
  assert.equal(c.taught().length, 2);
  assert.equal(c.l1Rules().length, 3);
});

test("no groups assigned yet → every expression is taught (development mode)", () => {
  const data = loadFixture("expressions.json");
  for (const e of data.expressions) e.group = null;
  const c = createContent({ expressions: data });
  assert.equal(c.groupsAssigned, false);
  assert.equal(c.taught().length, 4);
  assert.deepEqual(c.l1Rules(), []);
  assert.equal(c.test, null);
  assert.equal(c.sus, null);
});

test("taughtExpressions / groupsAreAssigned helpers", () => {
  assert.deepEqual(taughtExpressions(null), []);
  assert.equal(groupsAreAssigned([{ group: "hidden" }]), true);
  assert.deepEqual(taughtExpressions([{ id: "a", group: "hidden" }, { id: "b", group: "taught" }]).map((e) => e.id), ["b"]);
});

test("createContent tolerates missing input", () => {
  const c = createContent({});
  assert.deepEqual(c.all(), []);
  assert.deepEqual(c.categories, []);
});
