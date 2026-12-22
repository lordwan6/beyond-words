// content.js — JSON içerik dosyalarına (ifadeler, L1 kuralları, test, anket) kolay erişim.
// Pure module: the caller loads the JSON files (fetch in the browser, fs in tests)
// and passes the parsed objects in.

/**
 * Return the expressions that are taught in the app.
 *
 * Normal case: expressions with group === "taught".
 * Development case: if NO expression has a group yet (all null), every
 * expression counts as taught, so the app is usable before groups are assigned.
 * (createContent exposes `groupsAssigned` so the UI can warn about this.)
 *
 * @param {Array<{group?: string|null}>} expressions
 * @returns {Array<object>}
 */
export function taughtExpressions(expressions) {
  const list = Array.isArray(expressions) ? expressions : [];
  if (!groupsAreAssigned(list)) return list.slice();
  return list.filter((e) => e && e.group === "taught");
}

/**
 * True if at least one expression has group "taught" or "hidden".
 * @param {Array<{group?: string|null}>} expressions
 * @returns {boolean}
 */
export function groupsAreAssigned(expressions) {
  const list = Array.isArray(expressions) ? expressions : [];
  return list.some((e) => e && (e.group === "taught" || e.group === "hidden"));
}

/**
 * Build the content helper object.
 *
 * @param {object} files
 * @param {{categories?: object[], expressions?: object[]}} files.expressions parsed expressions.json
 * @param {{rules?: object[]}} [files.l1] parsed l1_transfer.json
 * @param {{expressions?: Record<string, object>}} [files.guide] parsed guide.json
 * @param {{expressions?: object[], guide?: object, rules?: object[]}} [files.extra] parsed extra.json: ek ifadeler
 *        (group "extra"). Uygulamada diğerleri gibi öğretilir.
 * @param {{units?: object[], cards?: object, cast?: object}} [files.course] parsed course.json: bölümler ve ders kartları
 * @param {object} [files.test] parsed test.json
 * @param {object} [files.sus] parsed sus.json
 * @returns {{
 *   categories: object[],
 *   groupsAssigned: boolean,
 *   all: () => object[],
 *   byId: (id: string) => object|null,
 *   taught: () => object[],
 *   learnable: () => object[],
 *   units: () => object[],
 *   unit: (id: string) => object|null,
 *   unitOf: (expressionId: string) => object|null,
 *   card: (id: string) => object|null,
 *   cast: (who: string) => object|null,
 *   castAll: () => object,
 *   byCategory: (catId: string, opts?: {taughtOnly?: boolean}) => object[],
 *   l1Rules: () => object[],
 *   guide: (id: string) => object,
 *   isHiddenRule: (rule: object) => boolean,
 *   test: object|null,
 *   sus: object|null
 * }}
 */
export function createContent({ expressions, l1 = null, guide = null, extra = null, course = null, test = null, sus = null } = {}) {
  const list = (expressions && Array.isArray(expressions.expressions)) ? expressions.expressions : [];
  const categories = (expressions && Array.isArray(expressions.categories)) ? expressions.categories : [];
  const extras = Array.isArray(extra?.expressions) ? extra.expressions : [];
  const rules = [...(Array.isArray(l1?.rules) ? l1.rules : []), ...(Array.isArray(extra?.rules) ? extra.rules : [])];
  const units = Array.isArray(course?.units) ? course.units : [];

  // id → expression lookup table
  const index = new Map();
  for (const e of [...list, ...extras]) if (e && typeof e.id === "string") index.set(e.id, e);

  const taughtList = taughtExpressions(list);
  const taughtIds = new Set(taughtList.map((e) => e.id));
  const unitOf = new Map(units.flatMap((u) => u.expressions.map((id) => [id, u])));
  // Öğrenme sırası: önce bölümlerdeki sıra, sonra hiçbir bölümde olmayanlar.
  const learnableList = [...units.flatMap((u) => u.expressions.map((id) => index.get(id))), ...[...taughtList, ...extras].filter((e) => !unitOf.has(e.id))]
    .filter((e) => e && e.group !== "hidden");

  return {
    categories,
    groupsAssigned: groupsAreAssigned(list),
    /** Every expression in expressions.json, without the extra ones. */
    all: () => list.slice(),
    /** One expression by id, or null. */
    byId: (id) => index.get(id) || null,
    /** Only the taught expressions of expressions.json. */
    taught: () => taughtList.slice(),
    /** Everything a student can learn in the app (taught + extra), in course order. */
    learnable: () => learnableList.slice(),
    /** Story episodes; each one teaches five expressions. */
    units: () => units.slice(),
    unit: (id) => units.find((u) => u.id === id) || null,
    unitOf: (id) => unitOf.get(id) || null,
    /** Lesson card of one expression (origin, usage, exercises) or null. */
    card: (id) => course?.cards?.[id] || null,
    cast: (who) => course?.cast?.[who] || null,
    castAll: () => course?.cast || {},
    /** Expressions of one category (by default only the taught ones). */
    byCategory: (catId, { taughtOnly = true } = {}) =>
      list.filter((e) => e.category === catId && (!taughtOnly || taughtIds.has(e.id))),
    /** All L1 transfer rules. */
    l1Rules: () => rules.slice(),
    /** How to use / check one expression (guide.json); {} if there is no entry. */
    guide: (id) => guide?.expressions?.[id] || extra?.guide?.[id] || {},
    /** A rule about a hidden expression is not shown to the student. */
    isHiddenRule: (rule) => index.get(rule?.expression_id)?.group === "hidden",
    test,
    sus,
  };
}
