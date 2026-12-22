// exercises.js — alıştırmaları çizer: seçmeli soru, kelime dizme, uyar/uymaz, yanlışı bulma, eşleştirme, günlük doldurma.
// Alıştırmaların içeriği js/core/course.js'ten gelir; cevapları kaydetmek çağıranın işidir (onAnswer).

import { h } from "./dom.js";
import { icon, peaState } from "./art.js";
import { shuffle, words } from "../core/course.js";

const plain = (s) => words(s).join(" ").toLowerCase().replace(/[’‘]/g, "'").replace(/[^a-z' ]/g, "").replace(/\s+/g, " ").trim();

/** Doğru/yanlış sonucu ve kısa açıklaması. */
function resultBox(ok, wrongText, why) {
  return h("div", { class: `result ${ok ? "ok" : "no"}`, role: "status" },
    h("p", { class: "verdict" }, ok ? "Doğru!" : wrongText || "Bu değildi. Doğrusu yeşil olan."), why ? h("p", {}, why) : null);
}

/**
 * Tek bir alıştırma.
 * @param {object} ex course.js'in ürettiği alıştırma
 * @param {{onAnswer: (ok: boolean, answer: string) => void, speak?: (text: string) => void}} opts
 * @returns {HTMLElement}
 */
export function renderExercise(ex, { onAnswer, speak }) {
  const box = h("div", { class: "step exercise" }, h("h2", {}, ex.title));
  const finish = (ok, answer, wrongText) => {
    box.append(resultBox(ok, wrongText, ex.why));
    onAnswer(ok, answer);
  };
  ({ choice: drawChoice, order: drawOrder, fits: drawFits, fix: drawFix })[ex.kind](ex, box, finish, speak);
  return box;
}

function drawChoice(ex, box, finish, speak) {
  let blank = null;
  if (ex.sound) box.append(h("button", { class: "btn listen", onclick: () => speak?.(ex.sound) }, icon("sound"), "Dinle"));
  else if (ex.fill) {
    const [before, after] = ex.prompt.split("___");
    blank = h("span", { class: "blank" }, h("span", { class: "sr" }, "boşluk"));
    box.append(h("p", { class: "prompt", lang: "en" }, before, blank, after));
  } else if (ex.speech) box.append(h("div", { class: "chat" }, h("p", { lang: "en" }, ex.prompt)));
  else box.append(h("p", { class: "prompt", lang: ex.lang }, ex.prompt));

  const buttons = shuffle(ex.options.map((_, i) => i)).map((i) => {
    const el = h("button", { class: "opt", lang: ex.optionLang || ex.lang, style: "--hot:var(--c)", onclick: () => {
      const ok = i === ex.answer;
      for (const b of buttons) { b.el.disabled = true; if (b.i === ex.answer) { b.el.classList.add("right"); b.el.append(icon("yes")); } }
      if (!ok) { el.classList.add("wrong"); el.append(icon("no")); }
      if (blank) { blank.replaceChildren(ex.options[ex.answer]); blank.classList.add("filled"); }
      finish(ok, ex.item === null ? String(i) : ex.options[i]);
    } }, h("span", {}, ex.options[i]));
    return { el, i };
  });
  box.append(h("div", { class: "opts" }, buttons.map((b) => b.el)));
}

function drawOrder(ex, box, finish) {
  const tray = h("div", { class: "tray", lang: "en", "aria-label": "Kurduğun cümle", "aria-live": "polite" });
  const bank = h("div", { class: "bank", lang: "en" });
  const check = h("button", { class: "btn", disabled: true, onclick: () => {
    const mine = [...tray.children].map((c) => c.textContent).join(" "), ok = plain(mine) === plain(ex.text);
    for (const c of tray.children) c.disabled = true;
    tray.classList.add(ok ? "right" : "wrong");
    check.remove(); bank.remove();
    if (!ok) box.append(h("p", { class: "prompt answer", lang: "en" }, ex.text));
    finish(ok, mine, "Sıra böyle değildi. Doğrusu yukarıda.");
  } }, "Kontrol et");
  for (const w of ex.words) bank.append(h("button", { class: "chip", onclick: (ev) => {
    const chip = ev.currentTarget;
    (chip.parentNode === bank ? tray : bank).append(chip);
    check.disabled = bank.childElementCount > 0;
    chip.focus();
  } }, w));
  box.append(h("p", { class: "prompt" }, ex.prompt), tray, bank, h("div", {}, check));
}

function drawFits(ex, box, finish) {
  let left = ex.cases.length, right = 0;
  const log = [];
  box.append(h("p", { class: "phrase", lang: "en" }, ex.expression.text), h("ul", { class: "cases" }, ex.cases.map((c, n) => {
    const row = h("div", { class: "row" });
    const li = h("li", {}, h("p", {}, c.tr), row);
    const pick = (yes) => {
      const ok = yes === c.yes;
      if (ok) right++;
      log[n] = yes ? "uyar" : "uymaz";
      row.replaceChildren(h("p", { class: ok ? "good" : "bad" }, icon(ok ? "yes" : "no"), h("span", {}, h("b", {}, c.yes ? "Uyar. " : "Uymaz. "), c.why)));
      if (--left === 0) finish(right === ex.cases.length, log.join(","), `${ex.cases.length} durumdan ${right} tanesini bildin.`);
    };
    row.append(h("button", { class: "btn quiet", onclick: () => pick(true) }, "Uyar"), h("button", { class: "btn quiet", onclick: () => pick(false) }, "Uymaz"));
    return li;
  })));
}

function drawFix(ex, box, finish) {
  const at = ex.text.search(new RegExp(`(^|[^\\w'])${ex.wrong.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(?![\\w'])`));
  const start = ex.text.slice(at).startsWith(ex.wrong) ? at : at + 1, end = start + ex.wrong.length;
  const line = h("p", { class: "prompt tap", lang: "en" });
  for (const m of ex.text.matchAll(/\S+/g)) {
    const hit = m.index < end && m.index + m[0].length > start;
    line.append(h("button", { class: "chip", onclick: () => {
      line.replaceWith(h("p", { class: "prompt diff", lang: "en" }, ex.text.slice(0, start), h("del", {}, ex.wrong), " ", h("ins", {}, ex.right), ex.text.slice(end)));
      finish(hit, m[0], "Yanlış olan başka yerdeydi.");
    } }, m[0]), " ");
  }
  box.append(line);
}

/**
 * Alıştırmaları sırayla gösterir. Yanlış yapılan sona eklenir ve bir kez daha sorulur.
 * @param {object[]} list
 * @param {object} opts
 * @param {(ex: object, ok: boolean, answer: string, attempt: number) => void} opts.onResult her cevapta
 * @param {(score: {right: number, total: number}) => HTMLElement} opts.onFinish bitiş ekranını döndürür
 * @param {(text: string) => void} [opts.speak]
 */
export function runExercises(list, { onResult, onFinish, speak }) {
  const root = h("div", { class: "runner" });
  const queue = list.map((ex) => ({ ex, attempt: 1 }));
  const marks = list.map(() => 0); // 0 bekliyor, 1 ikinci denemede, 2 ilk denemede doğru
  const track = h("div", { class: "track", "aria-hidden": "true" });
  let i = 0;
  const show = (focus = true) => {
    track.replaceChildren(...marks.map((m, k) => { const p = peaState(m === 0 ? 0 : m); if (queue[i] && list[k] === queue[i].ex) p.classList.add("now"); return p; }));
    const job = queue[i];
    if (!job) { root.replaceChildren(track, onFinish({ right: marks.filter((m) => m === 2).length, total: list.length })); return; }
    const body = renderExercise(job.ex, { speak, onAnswer: (ok, answer) => {
      const k = list.indexOf(job.ex);
      if (ok) marks[k] = job.attempt === 1 ? 2 : 1;
      else if (job.attempt === 1) queue.push({ ex: job.ex, attempt: 2 });
      else marks[k] = 1;
      onResult(job.ex, ok, answer, job.attempt);
      const next = h("button", { class: "btn", onclick: () => { i++; show(); } }, i + 1 < queue.length ? "Devam" : "Bitir");
      body.append(next);
      next.focus({ preventScroll: true });
      next.scrollIntoView({ block: "nearest" });
    } });
    if (job.attempt === 2) body.prepend(h("p", { class: "soft" }, "Bunu bir kez daha dene."));
    root.replaceChildren(track, h("p", { class: "sr", role: "status" }, `Alıştırma ${i + 1} / ${queue.length}`), body);
    if (focus) { const t = body.querySelector("h2"); t.tabIndex = -1; t.focus({ preventScroll: true }); root.scrollIntoView({ block: "nearest" }); }
  };
  show(false);
  return root;
}

/**
 * Eşleştirme: soldaki İngilizce söz ile sağdaki Türkçe anlam.
 * onPair(id, ok): her çift için ilk denemenin sonucu bir kez bildirilir.
 */
export function matchGame(pairs, { onPair, onDone }) {
  const tried = new Set();
  let picked = null, left = pairs.length;
  const cell = (id, side, text) => {
    const el = h("button", { class: "opt", lang: side === "en" ? "en" : null, "aria-pressed": "false", onclick: () => {
      if (!picked || picked.side === side) {
        picked?.el.setAttribute("aria-pressed", "false");
        picked = picked?.el === el ? null : { id, side, el };
        if (picked) el.setAttribute("aria-pressed", "true");
        return;
      }
      const other = picked, ok = other.id === id, asked = side === "en" ? id : other.id;
      picked = null;
      other.el.setAttribute("aria-pressed", "false");
      if (!tried.has(asked)) { tried.add(asked); onPair(asked, ok); }
      for (const b of [el, other.el]) {
        if (ok) { b.disabled = true; b.classList.add("right"); b.append(icon("yes")); }
        else { b.classList.add("shake"); setTimeout(() => b.classList.remove("shake"), 450); }
      }
      if (ok && --left === 0) onDone();
    } }, h("span", {}, text));
    return el;
  };
  return h("div", { class: "match" },
    h("div", { class: "opts" }, shuffle(pairs).map((p) => cell(p.id, "en", p.en))),
    h("div", { class: "opts" }, shuffle(pairs).map((p) => cell(p.id, "tr", p.tr))));
}

/** Mia'nın günlüğü: boşluğa dokun, kelime seç. onDone(sonuçlar: [{x, ok, answer}]) bir kez çağrılır. */
export function diaryGame(diary, { onDone }) {
  let active = 0;
  const filled = diary.map(() => null);
  const bank = h("div", { class: "bank", lang: "en" });
  const check = h("button", { class: "btn", disabled: true }, "Kontrol et");
  const gaps = diary.map((_, i) => h("button", { class: "blank", onclick: () => {
    if (filled[i]) { filled[i].hidden = false; filled[i] = null; }
    active = i;
    draw();
  } }));
  const draw = () => {
    gaps.forEach((g, i) => {
      g.replaceChildren(filled[i] ? filled[i].textContent : h("span", { class: "sr" }, `${i + 1}. boşluk`));
      g.classList.toggle("filled", !!filled[i]);
      g.classList.toggle("active", i === active && !filled[i]);
    });
    check.disabled = filled.some((f) => !f);
  };
  for (const d of shuffle(diary)) bank.append(h("button", { class: "chip", onclick: (ev) => {
    const chip = ev.currentTarget;
    if (filled[active]) active = filled.findIndex((f) => !f);
    if (active < 0) return;
    filled[active] = chip;
    chip.hidden = true;
    const next = filled.findIndex((f, k) => !f && k > active);
    active = next >= 0 ? next : filled.findIndex((f) => !f);
    draw();
  } }, d.gap));
  check.addEventListener("click", () => {
    const results = diary.map((d, i) => ({ x: d.x, answer: filled[i].textContent, ok: filled[i].textContent === d.gap }));
    results.forEach((r, i) => {
      gaps[i].disabled = true;
      gaps[i].classList.add(r.ok ? "right" : "wrong");
      if (!r.ok) gaps[i].after(" ", h("ins", {}, diary[i].gap));
    });
    bank.remove(); check.remove();
    onDone(results);
  }, { once: true });
  draw();
  return h("div", { class: "step" },
    h("p", { class: "diary", lang: "en" }, diary.flatMap((d, i) => { const [a, b] = d.text.split("___"); return [a, gaps[i], b, " "]; })), bank, check);
}
