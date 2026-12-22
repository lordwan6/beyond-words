// store.js — olay (event) kaydı: önce cihaza (localStorage), sonra buluta (Firestore).
// Offline-first: log() always works, even with no internet and no Firebase.
// Pure module: storage, backend, clock and id maker are injected (contracts §6).

import { normalizeStudentCode, makeId as defaultMakeId } from "./ids.js";

export const EVENT_TYPES = [
  "session_start", "card_view", "quiz", "sentence", "test_a", "test_b", "survey",
];
export const PHASES = ["pre", "post", "delayed"];
export const MAX_ANSWER_CHARS = 1000;
export const MAX_FEEDBACK_CHARS = 6000;
export const MAX_SYNC_ATTEMPTS = 5;
export const SYNC_BATCH_SIZE = 400;

// localStorage keys (all JSON, all start with "bw:")
const KEY_STUDENT = "bw:student";
const KEY_EVENTS = "bw:events"; // Event[]
const KEY_SYNC = "bw:sync"; // { [eventId]: { state: "unsynced"|"synced"|"dead", attempts: number } }

const ID_RE = /^[A-Za-z0-9-]{16,40}$/;

/**
 * Make sure a feedback value fits the 6000-character limit of the contract.
 *
 * Accepts an object (it is JSON.stringify-ed) or a JSON string.
 * If the JSON is too long we do NOT cut the JSON text (that would break it);
 * instead we shorten the longest text fields step by step (…), then long
 * arrays, so the result is always valid JSON of at most 6000 characters.
 *
 * @param {object|string|null|undefined} value
 * @returns {string|null} JSON string (<= 6000 chars) or null
 * @throws {TypeError} if value is not an object / valid JSON string
 */
export function limitFeedback(value) {
  if (value === null || value === undefined) return null;
  let obj;
  if (typeof value === "string") {
    try {
      obj = JSON.parse(value);
    } catch {
      throw new TypeError("feedback must be an object or a JSON string");
    }
    if (value.length <= MAX_FEEDBACK_CHARS) return value; // already fine, keep as is
  } else if (typeof value === "object") {
    obj = value;
  } else {
    throw new TypeError("feedback must be an object or a JSON string");
  }

  let json = JSON.stringify(obj);
  if (json.length <= MAX_FEEDBACK_CHARS) return json;

  // 1) shorten long strings (message_tr, better_version, explanations...)
  for (const maxLen of [2000, 1000, 500, 250, 120, 60]) {
    obj = shortenStrings(obj, maxLen);
    json = JSON.stringify(obj);
    if (json.length <= MAX_FEEDBACK_CHARS) return json;
  }
  // 2) shorten long arrays (e.g. too many l1_transfer items)
  for (const maxItems of [10, 5, 2]) {
    obj = shortenArrays(obj, maxItems);
    json = JSON.stringify(obj);
    if (json.length <= MAX_FEEDBACK_CHARS) return json;
  }
  // 3) last resort: keep only small top-level values
  const small = { truncated: true };
  if (obj && typeof obj === "object" && !Array.isArray(obj)) {
    for (const [k, v] of Object.entries(obj)) {
      if (v === null || typeof v === "boolean" || typeof v === "number") small[k] = v;
      else if (typeof v === "string" && v.length <= 60) small[k] = v;
    }
  }
  json = JSON.stringify(small);
  return json.length <= MAX_FEEDBACK_CHARS ? json : '{"truncated":true}';
}

function shortenStrings(value, maxLen) {
  if (typeof value === "string") {
    return value.length > maxLen ? value.slice(0, maxLen - 1) + "…" : value;
  }
  if (Array.isArray(value)) return value.map((v) => shortenStrings(v, maxLen));
  if (value && typeof value === "object") {
    const out = {};
    for (const [k, v] of Object.entries(value)) out[k] = shortenStrings(v, maxLen);
    return out;
  }
  return value;
}

function shortenArrays(value, maxItems) {
  if (Array.isArray(value)) return value.slice(0, maxItems).map((v) => shortenArrays(v, maxItems));
  if (value && typeof value === "object") {
    const out = {};
    for (const [k, v] of Object.entries(value)) out[k] = shortenArrays(v, maxItems);
    return out;
  }
  return value;
}

// ---- small validation helpers (throw TypeError on programming mistakes) ----

function optString(name, v) {
  if (v === undefined || v === null) return null;
  if (typeof v !== "string") throw new TypeError(`${name} must be a string or null`);
  return v;
}

function optBoolean(name, v) {
  if (v === undefined || v === null) return null;
  if (typeof v !== "boolean") throw new TypeError(`${name} must be true, false or null`);
  return v;
}

/**
 * Check and clean the fields the caller may set. Unknown keys are ignored.
 * id / student / ts / v are always filled by the store itself.
 */
function cleanFields(partial) {
  if (!partial || typeof partial !== "object") throw new TypeError("log() needs an object");
  const p = partial;

  if (!EVENT_TYPES.includes(p.type)) throw new TypeError(`Unknown event type: ${p.type}`);

  const phase = p.phase === undefined || p.phase === null ? null : p.phase;
  if (phase !== null && !PHASES.includes(phase)) throw new TypeError(`Unknown phase: ${p.phase}`);

  // answer: string (numbers allowed, e.g. option index 2 → "2"), max 1000 chars
  let answer = p.answer === undefined || p.answer === null ? null : p.answer;
  if (typeof answer === "number" && Number.isFinite(answer)) answer = String(answer);
  if (answer !== null && typeof answer !== "string") throw new TypeError("answer must be a string or null");
  if (answer !== null && answer.length > MAX_ANSWER_CHARS) answer = answer.slice(0, MAX_ANSWER_CHARS);

  // attempt_no: integer >= 1
  let attempt_no = p.attempt_no === undefined ? null : p.attempt_no;
  if (attempt_no !== null && !(Number.isInteger(attempt_no) && attempt_no >= 1)) {
    throw new TypeError("attempt_no must be an integer >= 1 or null");
  }

  // ms: time in milliseconds → rounded, never negative
  let ms = p.ms === undefined ? null : p.ms;
  if (ms !== null) {
    if (typeof ms !== "number" || !Number.isFinite(ms)) throw new TypeError("ms must be a number or null");
    ms = Math.max(0, Math.round(ms));
  }

  return {
    type: p.type,
    expression_id: optString("expression_id", p.expression_id),
    phase,
    item_id: optString("item_id", p.item_id),
    answer,
    correct: optBoolean("correct", p.correct),
    auto_match: optBoolean("auto_match", p.auto_match),
    feedback: limitFeedback(p.feedback),
    attempt_no,
    ms,
  };
}

const SYNC_STATES = ["unsynced", "synced", "dead"];

/**
 * Create the event store.
 *
 * @param {object} opts
 * @param {{getItem(k:string):string|null, setItem(k:string,v:string):void, removeItem(k:string):void}|null} opts.storage
 *        usually window.localStorage; null → memory only
 * @param {{saveEvents(events: object[]): Promise<{ok: string[], failed: string[]}>}|null} [opts.backend]
 * @param {() => Date} [opts.now] clock (injectable for tests)
 * @param {string} [opts.appVersion] written to every event as `v`
 * @param {(rng?: () => number) => string} [opts.makeId] id generator
 */
export function createStore({
  storage = null,
  backend = null,
  now = () => new Date(),
  appVersion = "dev",
  makeId = defaultMakeId,
} = {}) {
  let currentBackend = backend;
  let storageOk = Boolean(storage); // false: no storage or last write failed (quota full) → memory only
  let inFlight = null; // the running sync() promise, shared by concurrent callers

  // ---------- safe storage access (never throws) ----------
  function readJSON(key, fallback) {
    if (!storage) return fallback;
    let raw;
    try {
      raw = storage.getItem(key);
    } catch {
      return fallback;
    }
    if (raw === null || raw === undefined) return fallback;
    try {
      return JSON.parse(raw);
    } catch {
      // keep a copy of broken data instead of silently losing research data
      try { storage.setItem(key + ":corrupt", raw); } catch { /* ignore */ }
      return fallback;
    }
  }

  function writeJSON(key, value) {
    if (!storage) return false;
    try {
      storage.setItem(key, JSON.stringify(value));
      return true;
    } catch {
      return false; // QuotaExceededError, private mode, ... → keep working in memory
    }
  }

  // ---------- load saved data ----------
  let student = normalizeStudentCode(readJSON(KEY_STUDENT, null));
  /** @type {object[]} */
  const all = [];
  const ids = new Set();
  /** @type {Record<string, {state: string, attempts: number}>} */
  let syncState = {};

  function addLoaded(list) {
    if (!Array.isArray(list)) return;
    for (const e of list) {
      if (e && typeof e === "object" && typeof e.id === "string" && !ids.has(e.id)) {
        all.push(e);
        ids.add(e.id);
      }
    }
  }

  // Add saved sync states for ids we do not know yet (memory wins for known ids).
  // Worst case an event is sent twice: harmless, because the Firestore doc id = event id.
  function mergeSyncState(saved) {
    if (!saved || typeof saved !== "object") return;
    for (const [id, st] of Object.entries(saved)) {
      if (syncState[id] || !st || !SYNC_STATES.includes(st.state)) continue;
      syncState[id] = { state: st.state, attempts: Number(st.attempts) || 0 };
    }
  }

  addLoaded(readJSON(KEY_EVENTS, []));
  mergeSyncState(readJSON(KEY_SYNC, {}));

  /** Sync state of one event (missing = never synced). */
  function stateOf(id) {
    return syncState[id] || { state: "unsynced", attempts: 0 };
  }

  /**
   * Save everything to storage. Before writing we merge what is already in
   * storage (another browser tab may have added events), so nothing is lost.
   */
  function persist() {
    if (!storage) return;
    addLoaded(readJSON(KEY_EVENTS, []));
    mergeSyncState(readJSON(KEY_SYNC, {}));
    let ok1 = writeJSON(KEY_EVENTS, all);
    if (!ok1) ok1 = writeJSON(KEY_EVENTS, compactSynced(all)); // disk full → try a smaller copy
    const ok2 = writeJSON(KEY_SYNC, syncState);
    storageOk = ok1 && ok2;
  }

  /**
   * Smaller copy of the events for a full disk: events that are already in the
   * cloud keep only {verdict, source, compacted} in `feedback` (enough for
   * progress). Events in memory are not changed.
   */
  function compactSynced(list) {
    return list.map((e) => {
      if (!e.feedback || e.feedback.length < 200 || stateOf(e.id).state !== "synced") return e;
      let small = null;
      try {
        const fb = JSON.parse(e.feedback);
        small = JSON.stringify({ verdict: fb.verdict ?? null, source: fb.source ?? null, compacted: true });
      } catch { /* keep null */ }
      return { ...e, feedback: small };
    });
  }

  function newId() {
    for (let i = 0; i < 5; i++) {
      const id = String(makeId());
      if (ID_RE.test(id) && !ids.has(id)) return id;
    }
    // injected makeId is broken or keeps repeating → use the safe default
    for (let i = 0; i < 5; i++) {
      const id = defaultMakeId();
      if (!ids.has(id)) return id;
    }
    throw new Error("Could not create a unique event id");
  }

  function timestamp() {
    const d = now();
    return (d instanceof Date ? d : new Date(d)).toISOString();
  }

  // ---------- sync ----------
  async function runSync() {
    const result = { sent: 0, failed: 0 };
    try {
      if (!currentBackend || typeof currentBackend.saveEvents !== "function") return result;
      const pending = all.filter((e) => stateOf(e.id).state === "unsynced");
      if (pending.length === 0) return result;

      const failedIds = [];
      for (let i = 0; i < pending.length; i += SYNC_BATCH_SIZE) {
        const batch = pending.slice(i, i + SYNC_BATCH_SIZE);
        let res = null;
        try {
          res = await currentBackend.saveEvents(batch.map((e) => ({ ...e })));
        } catch {
          res = null; // contract says saveEvents never throws, but be safe
        }
        const okIds = new Set(res && Array.isArray(res.ok) ? res.ok : []);
        for (const e of batch) {
          if (okIds.has(e.id)) {
            syncState[e.id] = { state: "synced", attempts: stateOf(e.id).attempts };
            result.sent++;
          } else {
            failedIds.push(e.id); // in `failed`, or simply missing from the answer
            result.failed++;
          }
        }
      }

      // Count a failed attempt only if the backend was reachable (something was
      // saved in this sync). If NOTHING was saved we are probably offline or the
      // backend is down: we must not kill events just because Wi-Fi is gone.
      if (result.sent > 0) {
        for (const id of failedIds) {
          const attempts = stateOf(id).attempts + 1;
          syncState[id] = { state: attempts >= MAX_SYNC_ATTEMPTS ? "dead" : "unsynced", attempts };
        }
      }
      persist();
    } catch {
      // never throw from sync()
    }
    return result;
  }

  return {
    /**
     * Set the current student (validated with normalizeStudentCode).
     * @param {string} code e.g. "ogr-07"
     * @returns {string} the cleaned code, e.g. "OGR-07"
     * @throws {Error} if the code is invalid
     */
    setStudent(code) {
      const clean = normalizeStudentCode(code);
      if (!clean) throw new Error("Invalid student code (use 3-20 letters, digits or '-')");
      student = clean;
      writeJSON(KEY_STUDENT, clean);
      return clean;
    },

    /** @returns {string|null} current student code */
    getStudent() {
      return student;
    },

    /** Forget the current student (events stay saved). */
    clearStudent() {
      student = null;
      if (storage) {
        try { storage.removeItem(KEY_STUDENT); } catch { /* ignore */ }
      }
    },

    /**
     * Save one event. Fills id, student, ts, v and null for every missing field.
     * Long `answer` is cut to 1000 chars; `feedback` (object or JSON string) is
     * shortened field by field to <= 6000 chars (see limitFeedback).
     * @param {object} partialEvent e.g. { type: "card_view", expression_id: "e01" }
     * @returns {object} a copy of the saved event
     * @throws {Error} if no student is set; TypeError on invalid fields
     */
    log(partialEvent) {
      if (!student) throw new Error("No student set: call setStudent(code) first");
      const f = cleanFields(partialEvent);
      const event = {
        id: newId(),
        student,
        type: f.type,
        expression_id: f.expression_id,
        phase: f.phase,
        item_id: f.item_id,
        answer: f.answer,
        correct: f.correct,
        auto_match: f.auto_match,
        feedback: f.feedback,
        attempt_no: f.attempt_no,
        ms: f.ms,
        ts: timestamp(),
        v: String(appVersion),
      };
      all.push(event);
      ids.add(event.id);
      syncState[event.id] = { state: "unsynced", attempts: 0 };
      persist();
      return { ...event };
    },

    /**
     * Get copies of saved events.
     * @param {object|((e: object) => boolean)} [filter] e.g. { student: "OGR-07", type: "quiz" }
     *        or a function. Object filter: every given key must be equal.
     * @returns {object[]}
     */
    events(filter) {
      let list = all;
      if (typeof filter === "function") {
        list = list.filter((e) => filter({ ...e }));
      } else if (filter && typeof filter === "object") {
        const pairs = Object.entries(filter).filter(([, v]) => v !== undefined);
        list = list.filter((e) => pairs.every(([k, v]) => e[k] === v));
      }
      return list.map((e) => ({ ...e }));
    },

    /** @returns {number} events waiting to be sent (not synced, not dead) */
    unsyncedCount() {
      return all.filter((e) => stateOf(e.id).state === "unsynced").length;
    },

    /**
     * Extra (not in contract): counts per sync state + whether storage works.
     * @returns {{unsynced: number, synced: number, dead: number, storageOk: boolean}}
     */
    syncInfo() {
      const info = { unsynced: 0, synced: 0, dead: 0, storageOk };
      for (const e of all) info[stateOf(e.id).state]++;
      return info;
    },

    /** Extra (not in contract): give "dead" events another 5 tries. @returns {number} how many */
    retryDead() {
      let n = 0;
      for (const e of all) {
        if (stateOf(e.id).state === "dead") {
          syncState[e.id] = { state: "unsynced", attempts: 0 };
          n++;
        }
      }
      if (n) persist();
      return n;
    },

    /** Use another backend (or null for offline only). */
    setBackend(b) {
      currentBackend = b || null;
    },

    /**
     * Send unsynced events to the backend in batches of <= 400.
     * Only one sync runs at a time: calling it again while it runs returns
     * the same promise. Never throws. No backend → { sent: 0, failed: 0 }.
     * @returns {Promise<{sent: number, failed: number}>}
     */
    sync() {
      if (!inFlight) {
        inFlight = runSync().finally(() => {
          inFlight = null;
        });
      }
      return inFlight;
    },
  };
}
