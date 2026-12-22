# Beyond Words — Technical Contracts (single source of truth)

All modules follow these data formats and interfaces. If one of them changes, update this file and the tests with it.

## 0. Architecture

- **Hosting:** Firebase Hosting (free Spark plan) → `https://<project>.web.app`. Static files only, served from `public/`.
- **App type:** Installable PWA (manifest + service worker), mobile-first responsive, works offline after first visit.
- **Runtime:** Vanilla JavaScript ES modules in the browser. **No build step, no npm dependencies**. Firebase SDK is loaded from the CDN only when configured:
  `https://www.gstatic.com/firebasejs/13.5.1/firebase-{app,firestore,auth,app-check}.js` (all verified to exist).
- **Data:** offline-first. Every event is saved to `localStorage` first, then synced to Cloud Firestore (free tier) when Firebase is configured and online.
- **Feedback:** a deterministic sentence checker in `js/check/` (no AI, no network, no API key; decided 22 Dec 2026, see `KONTROL_MOTORU.md`).
- **No sign-up for students.** Students type an anonymous code (e.g. `OGR-07`). Only the teacher signs in (Firebase Auth email/password) to read data.
- **Python** is used for tooling: content validation and icons (`tools/`).
- **Tests:** `node --test` for JS (Node 24, no deps), `python -m unittest` for tools (Python 3.11, standard library only; `make_icons.py` also needs Pillow).

## 1. Folder structure

```
public/                         Firebase Hosting root
  index.html, css/app.css, js/app.js        [ui]      interface
  manifest.webmanifest, sw.js, icons/        [infra]
  data/expressions.json                      [content]
  data/l1_transfer.json                      [content]
  data/guide.json                            [content]
  data/test.json                             [content]
  data/sus.json                              [content]
  js/config.js                               [infra]
  js/pwa.js                                  [infra]
  js/firebase/init.js                        [infra]
  js/firebase/firestore-backend.js           [infra]
  js/firebase/teacher.js                     [infra]
  js/core/*.js                               [core]
  js/check/{checker,closest,grammar,text}.js [core] sentence checker
tests/core/*.test.js, tests/fixtures/*      [core]
tests/infra/*.test.js                       [infra]
package.json                                [core]  {"type":"module","private":true,"scripts":{"test":"node --test"}}
firebase.json, firestore.rules, firestore.indexes.json, docs/DEPLOY.md, tools/make_icons.py   [infra]
tools/*.py, tools/tests/*                   [python]
```

Browser modules must import each other with **relative paths ending in `.js`** (e.g. `import { normalize } from "./normalize.js"`). Modules under `js/core/` and `js/check/` must be **pure**: no DOM, no `window`, no `fetch`, no Firebase imports — dependencies are injected — so they run unchanged in Node tests.

## 2. Text normalization & pattern matching (shared by JS and Python)

`normalize(text)`:
1. Unicode NFC.
2. Replace `’ ‘ ʼ ´ \`` with `'`; replace `“ ”` with `"`.
3. Lowercase.
4. Turkish keyboard fix: replace `"i̇"` (i + U+0307, produced by lowercasing `İ`) with `"i"`, and `"ı"` with `"i"`.
5. Collapse all whitespace runs to a single space; trim.

Patterns are regex **strings** applied to the normalized text, case-insensitive (JS flag `i`, Python `re.IGNORECASE`).
Portable subset only: `\b`, `\s`, `\w`, `(?:...)`, `|`, `?`, `*`, `+`, `{m,n}`, character classes. **Forbidden:** lookbehind, named groups, `\p{...}`, inline flags, backreferences.
A text "matches" an expression/rule if **any** of its patterns finds a match (search, not full-match).

## 3. Content files (`public/data/`)

### 3.1 `expressions.json`
```json
{
  "version": 1,
  "categories": [
    {"id": "daily",    "en": "Daily Expressions",      "tr": "Günlük ifadeler"},
    {"id": "idioms",   "en": "Idioms",                 "tr": "Deyimler"},
    {"id": "social",   "en": "Social Expressions",     "tr": "Sosyal ifadeler"},
    {"id": "feelings", "en": "Feelings and Reactions", "tr": "Duygular ve tepkiler"}
  ],
  "expressions": [ Expression, ... ]
}
```
`Expression`:
| field | type | notes |
|---|---|---|
| `id` | string | `"e01"`, `"e02"` … (gaps are allowed) |
| `text` | string | canonical form, e.g. `"I'm over the moon."` |
| `category` | string | one of the 4 category ids |
| `level` | `"A2"\|"B1"\|"B2"` | |
| `similarity` | `"direct"\|"different_image"\|"no_equivalent"` | direct = same image in Turkish (break the ice = buzları kırmak); different_image = Turkish idiom with a different image (a piece of cake = çocuk oyuncağı); no_equivalent = no fixed Turkish idiom |
| `tr_meaning` | string | natural Turkish meaning |
| `tr_equivalent` | string\|null | Turkish idiom equivalent if one exists, else null |
| `literal_tr` | string | word-for-word (wrong) Turkish translation — the "trap" |
| `en_explanation` | string | simple English (A2–B1) |
| `usage_note_tr` | string | when/with whom to use it (formal/informal etc.) |
| `dialogue` | `[{ "speaker": "A"\|"B", "text": string }]` | 2–4 lines; at least one line matches the expression |
| `quiz` | `{ "question": string, "options": string[3..4], "answer": int }` | in-app meaning question |
| `practice` | `[{ "id": "e01p1", "situation_tr": string, "situation_en": string }]` | exactly 2 in-app "use it yourself" situations; must NOT contain the expression |
| `match` | `{ "patterns": string[], "positive": string[], "negative": string[] }` | ≥3 positive sentences that must match (inflected forms, other pronouns), ≥2 negative near-misses that must not |
| `group` | `null\|"taught"\|"hidden"` | `hidden` = stays in the file but is never shown in the app; `null` everywhere = every expression is taught |
| `verified` | boolean | teacher verification flag; `false` until a teacher has checked the entry |

### 3.2 `l1_transfer.json` — Turkish-transfer (word-for-word) mistakes
```json
{ "version": 1, "rules": [ L1Rule, ... ] }
```
`L1Rule`: `id` (`"t01"`…), `severity` (`"error"|"warning"`), `patterns` (string[]), `wrong` (example English sentence), `tr_source` (the Turkish the student was thinking), `correct` (natural English), `explanation_tr`, `expression_id` (string|null — related expression), `positive` (≥2 must match), `negative` (≥2 must not match), optional `fix` (list of `[pattern, replacement]` applied to the student's own sentence). Rules linked to a hidden expression are recorded (`silent_rules`) but never shown.

### 3.2b `guide.json` — how to use and check each taught expression
`{ "version": 1, "expressions": { "e02": Guide, ... } }`, taught expressions only. `Guide`: `frame`, `frame_tr`, `forms` (string[]), `synonyms`, `checks` (`[{ id, patterns, unless?, fix?, tr, sev }]`), `situations` (`{ [practice id]: { samples: string[3], must?, avoid? } }`), `dialogues` (2 × `[{ speaker, text }]`), optional `needs_be`, `needs_sentence`, `literal_note_tr`. Form syntax: `KONTROL_MOTORU.md`. Must not contain test Part B situations.

### 3.2c `extra.json` — 30 more expressions
`{ "version": 1, "expressions": [Expression × 30], "guide": { "x01": Guide, … }, "rules": [L1Rule, …] }`. Ids `x01`…`x30`, `group: "extra"`, rule ids `t101`…. `content.all()` returns only the expressions of `expressions.json`; `content.learnable()` returns taught + extra.

### 3.2d `course.json` — stories, cards and exercises
```
{ version, cast: { [who]: { name, tr, voice?: { gender: "f|m", accent: "en-US|en-GB", pitch } } },
  units: [{ id: "u01", tr, en, art: exprId, color: "sun|sky|apple|candy", intro, expressions: string[5],
            story: [{ who: "n" (narrator) | castId, text, tr?, x?: exprId }],   // every expression exactly once
            diary: [{ x: exprId, gap, text }],                                  // text has one ___
            culture: { title, text } }],
  cards: { [exprId]: { guess: string[3], origin: { status: "known|likely|unknown|plain", tr }, register: 1|2|3,
            use: string[], avoid, related: [{en,tr}] ×2, examples: [{en,tr}] ×3, gap: { text, options[3] },
            reply: { line, options[3], why }, fits: [{ tr, yes, why }] ×3, fix: { text, wrong, right, why } } } }
```
The first item of `guess`, `gap.options` and `reply.options` is the right one; the interface shuffles. No hidden expression and no test text may appear (checked by `validate_content.py`).

### 3.3 `test.json` — pre / post / delayed test (same instrument each phase)
The file in this repository is a short **sample** with made-up questions (`"sample": true`). The questions of the study are not published while it is running.
```json
{
  "version": 1,
  "sample": true,
  "instructions_tr": { "part_a": string, "part_b": string },
  "part_a": [ { "id": "ta01", "expression_id": "e01", "question": string, "options": string[4], "answer": int } ],
  "part_b": [ { "id": "tb01", "expression_id": "e01", "situation_tr": string, "situation_en": string, "rater_note": string, "in_test": false } ]
}
```
- `part_a`: one per expression (a sample may skip expressions), wording/options different from the in-app quiz.
- `part_b`: one per expression (a sample may skip expressions), new situations never shown in the app; must NOT contain or hint the expression. Only the ones with `in_test: true` are asked.

### 3.4 `sus.json` — System Usability Scale
```json
{ "version": 1, "scale": {"min": 1, "max": 5, "labels_tr": [5 strings]}, "items": [ { "id": "sus01", "en": string, "tr": string, "positive": true } ] }
```
10 standard SUS items; odd items positive, even items negative.

## 4. Event record (local + Firestore collection `events`, doc id = `id`)

```json
{
  "id": "string 16-40 chars [A-Za-z0-9-]",
  "student": "string /^[A-Z0-9-]{3,20}$/ (uppercase)",
  "type": "session_start|card_view|quiz|sentence|test_a|test_b|survey",
  "expression_id": "string|null",
  "phase": "pre|post|delayed|null",
  "item_id": "string|null",
  "answer": "string|null (<=1000 chars)",
  "correct": "boolean|null",
  "auto_match": "boolean|null",
  "feedback": "string|null (JSON string, <=6000 chars)",
  "attempt_no": "integer>=1|null",
  "ms": "integer>=0|null",
  "ts": "ISO-8601 string (client time)",
  "v": "app version string"
}
```
Every field is always present (use `null`, never omit). Meaning per type:
| type | expression_id | phase | item_id | answer | correct | auto_match | feedback |
|---|---|---|---|---|---|---|---|
| session_start | null | null | null | null | null | null | null |
| card_view | ✓ | null | null | null | null | null | null |
| quiz (meaning question) | ✓ | null | null | option index as string | ✓ | null | null |
| quiz (exercise) | ✓ | null | `story`, `gap`, `listen`, `fits`, `reply`, `order`, `fix`, `match`, `diary`, `rev-…` (spaced review), `again-…` (second try in a review) | chosen text | ✓ | null | null |
| sentence | ✓ | null | practice id | student sentence | verdict==="correct" | pattern match | FeedbackResult JSON |
| test_a | ✓ | ✓ | test item id | option index as string | ✓ | null | null |
| test_b | ✓ | ✓ | test item id | student text | null (human-rated later) | pattern match | null |
| survey | null | null | sus item id | "1".."5" | null | null | null |

Firestore adds `server_ts` (serverTimestamp) on write. Collection `reviews` (teacher only; does the teacher agree with the automatic decision on a `sentence` event?): `{ event_id, decision: "approve"|"reject", note, ts, teacher }`.

## 5. Sentence checker (`js/check/`)
```js
// checker.js — pure, synchronous, never throws
checkSentence({ expression, guide, practiceId, sentence, l1Rules, isHidden, samplesShown }) -> FeedbackResult
// grammar.js — content-independent
checkGrammar(text, protectRanges = []) -> { issues: [{ id, sev: "error"|"tip", from, to, tr }], corrected }
// closest.js
findClosest(text, forms) -> null | { exact, words: [{ t, k: "same"|"del"|"add" }], notes: string[], corrected }
// text.js
cleanText, tokenize, diffWords(from, to) -> [{ t, k }], looksTurkish, ...
```
`FeedbackResult` (stored as JSON in `sentence` events):
```json
{
  "source": "rule", "checker": 1, "verdict": "correct|almost|try_again",
  "kind": "perfect|small_fix|mixed|alone|copied|transfer|frame|context|near|literal|synonym|turkish|missing|empty|basic",
  "used_expression": true, "pattern_match": true, "meaning_ok": true, "context_ok": true, "grammar_ok": true,
  "l1_transfer": [ { "rule_id": "t03", "severity": "error", "own": true, "wrong": "", "correct": "", "explanation_tr": "" } ],
  "issues": [ { "id": "g03", "sev": "error", "from": "go", "to": "goes", "tr": "" } ],
  "near": null, "better_version": "", "message_tr": "", "silent_rules": []
}
```
Grammar and spelling issues never lower the verdict. The verdict is learning feedback only; it is not a test score.

## 6. Core API (pure modules in `js/core/`)
```js
// normalize.js
normalize(text) -> string
// matcher.js
compilePatterns(patterns: string[]) -> RegExp[]
matchesExpression(text, expression) -> boolean
findL1Issues(text, l1Rules) -> L1Rule[]
// content.js
createContent({ expressions, l1, guide, extra, course, test, sus }) -> { learnable(), units(), unit(id), unitOf(exprId), card(exprId), cast(who), … } and { categories, all(), byId(id), taught(), byCategory(catId, {taughtOnly=true}), l1Rules(), guide(id), isHiddenRule(rule), test, sus }
// quiz.js
checkQuiz(expression, optionIndex) -> boolean
shuffledOptions(quiz, rng) -> { options: string[], answer: int }   // rng: () => [0,1)
// ids.js
normalizeStudentCode(raw) -> string|null     // trims, uppercases, validates /^[A-Z0-9-]{3,20}$/
makeId(rng?) -> string
seededRng(seedString) -> () => number          // deterministic
// store.js
createStore({ storage, backend = null, now = () => new Date(), appVersion, makeId })
  -> { setStudent(code) -> string (throws on invalid), getStudent(), clearStudent(),
       log(partialEvent) -> Event, events(filter?) -> Event[], unsyncedCount(),
       setBackend(backend), sync() -> Promise<{ sent:number, failed:number }> }
// backend contract (implemented by firestore-backend.js):
//   saveEvents(events) -> Promise<{ ok: string[], failed: string[] }>   // never throws
// progress.js
computeProgress(events, expressions, student) -> { byId: { [id]: { views, quiz_attempts, quiz_correct, sentence_attempts, sentence_ok, mastered } }, totals: { mastered, taught } }
//   quiz events with an item_id are exercises: not counted here
// review.js   spaced review, computed from the events (nothing extra is stored)
reviewPlan(events, ids, student, now?) -> { due: string[], next: days|null, byId }   // INTERVALS = 1, 3, 7, 16, 35 days
// course.js
lessonExercises(e, card, { others, sound, rng }) / reviewExercises(ids, plan, content, rng) -> Exercise[]
unitProgress(unit, events, student) -> { story: boolean, final: boolean }
// voice.js — picks a device voice by gender and accent (cast[who].voice in course.json)
pickVoice(voices, { gender, accent?, pitch? }, { online, used }?) -> { voice, lang, pitch }
castVoices(voices, cast, { online }?) -> { [who]: { voice, lang, pitch } }
// testmode.js
createTestSession({ test, content, phase, student, store, rng }) -> { items(), answer(itemId, value) -> Event, progress(), done(), scoreA() }
hasCompletedPhase(events, student, phase) -> boolean
// export.js
eventsToCSV(events) -> string   // UTF-8 BOM, CRLF, RFC4180 quoting
buildRatingSheets(events, content, rng) -> { sheetCSV, keyCSV }
```

## 7. CSV formats (exported by JS)

`events.csv` columns (exact order):
`id,student,type,expression_id,phase,item_id,answer,correct,auto_match,attempt_no,ms,ts,v,feedback`
Booleans `true`/`false`, null → empty cell.

Blind rating (only `test_b` events):
- `rating_sheet.csv`: `row_id,situation_en,target_expression,answer,score` (rows shuffled, `score` empty, no student/phase)
- `rating_key.csv`: `row_id,event_id,student,phase,item_id,expression_id`
- Raters return `rater1.csv`, `rater2.csv` with at least `row_id,score` (score 0 or 1).

`reviews.csv` (teacher export): `event_id,decision,note,ts,teacher`.
