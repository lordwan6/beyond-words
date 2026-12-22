// story.js — bölüm hikâyesi: satırlar tek tek açılır, yeni bir ifade geçince öğrenci anlamını tahmin eder.

import { h, prefersReducedMotion } from "./dom.js";
import { avatar, picture, icon } from "./art.js";
import { shuffle } from "../core/course.js";

/**
 * @param {object} unit course.json → units[]
 * @param {object} o
 * @param {object} o.content createContent() sonucu
 * @param {(text: string, e: object) => Array} o.mark ifadeyi cümlede işaretler
 * @param {((text: string, who?: string) => void)|null} o.speak kahramanın sesiyle okur; ses yoksa null
 * @param {(id: string) => void} o.onPhrase hikâyede yeni bir ifade geçince (sahnedeki resim değişir)
 * @param {(id: string, ok: boolean, answer: string) => void} o.onGuess
 * @param {() => HTMLElement} o.onEnd bitiş kutusunu döndürür
 */
export function storyView(unit, { content, mark, speak, onPhrase, onGuess, onEnd }) {
  const log = h("div", { class: "story" });
  const foot = h("div", { class: "story-foot" });
  const total = unit.story.length;
  const bar = h("div", { class: "bar", role: "progressbar", "aria-valuemin": "0", "aria-valuemax": String(total), "aria-label": "Hikâyede neredesin" }, h("i"));
  let i = 0;

  const reveal = (el) => el.scrollIntoView({ block: "end", behavior: prefersReducedMotion() ? "auto" : "smooth" });

  function lineEl(l) {
    if (l.who === "n") return h("p", { class: "narrator" }, l.text);
    const who = content.cast(l.who)?.name || "";
    const e = l.x ? content.byId(l.x) : null;
    const tr = l.tr ? h("small", { lang: "tr", hidden: true }, l.tr) : null;
    const bubble = h(l.tr ? "button" : "p", { class: "say", lang: l.tr ? "en" : "tr", "aria-expanded": l.tr ? "false" : null, onclick: l.tr ? () => {
      if (row.classList.contains("asking")) return; // tahmin etmeden çevirisi açılmaz
      tr.hidden = !tr.hidden;
      bubble.setAttribute("aria-expanded", String(!tr.hidden));
    } : null }, h("span", {}, e ? mark(l.text, e) : l.text), tr);
    const row = h("div", { class: `line ${l.who === "mia" ? "me" : ""}` }, avatar(l.who),
      h("div", { class: "line-body" }, h("p", { class: "who" }, who), bubble),
      speak && l.tr ? h("button", { class: "hear", "aria-label": `Dinle: ${l.text}`, onclick: () => speak(l.text, l.who) }, icon("sound")) : null);
    row.openTranslation = () => { row.classList.remove("asking"); if (tr) { tr.hidden = false; bubble.setAttribute("aria-expanded", "true"); } };
    return row;
  }

  function guessBox(e, row) {
    const options = content.card(e.id).guess;
    row.classList.add("asking");
    const box = h("div", { class: "guess" }, h("div", { class: "guess-art" }, picture(e.id)), h("h2", {}, "Sence burada ne demek?"));
    const buttons = shuffle(options.map((_, k) => k)).map((k) => {
      const el = h("button", { class: "opt", style: "--hot:var(--c)", onclick: () => {
        const ok = k === 0;
        for (const b of buttons) { b.el.disabled = true; if (b.k === 0) { b.el.classList.add("right"); b.el.append(icon("yes")); } else if (b.el !== el) b.el.remove(); }
        if (!ok) { el.classList.add("wrong"); el.append(icon("no")); }
        box.append(h("p", { class: "verdict", role: "status" }, ok ? "Evet, hikâyeden çıkardın!" : "Bu değildi. Doğrusu yeşil olan."));
        row.openTranslation();
        onGuess(e.id, ok, options[k]);
        next(true);
      } }, h("span", {}, options[k]));
      return { el, k };
    });
    box.append(h("div", { class: "opts" }, buttons.map((b) => b.el)));
    return box;
  }

  function next(wait = false) {
    if (wait) { foot.replaceChildren(moreBtn("Devam")); reveal(foot); return; }
    const l = unit.story[i++];
    bar.style.setProperty("--w", `${(i / total) * 100}%`);
    bar.setAttribute("aria-valuenow", String(i));
    const row = lineEl(l);
    log.append(row);
    if (l.x) {
      const e = content.byId(l.x);
      onPhrase(l.x);
      log.append(guessBox(e, row));
      foot.replaceChildren();
      reveal(log);
      return;
    }
    if (l.who === "n" && i < total && i > 1) { next(); return; } // anlatıcı tek başına durdurmaz
    foot.replaceChildren(moreBtn("Devam"));
    reveal(foot);
  }

  function moreBtn(text) {
    const done = i >= total;
    const b = h("button", { class: "btn", onclick: () => { if (done) { foot.replaceChildren(onEnd()); reveal(foot); } else next(); } }, done ? "Hikâyeyi bitir" : text);
    queueMicrotask(() => b.focus({ preventScroll: true }));
    return b;
  }

  next(); next();
  return h("div", { class: "story-page" }, bar, h("p", { class: "soft" }, "Balona dokununca Türkçesi açılır."), log, foot);
}
