// course.js — ders kartlarından (data/course.json) alıştırma üretir. Ekran çizmez; çizen: js/ui/exercises.js
//
// Alıştırma türleri
//   choice : bir soru, birkaç seçenek (anlam, boşluk doldurma, cevap seçme, dinleme, hatırlama)
//   order  : kelimeleri sıraya dizme
//   fits   : durum bu ifadeye uyuyor mu? (uyar / uymaz, üç durum)
//   fix    : cümledeki yanlış kelimeyi bulma
// Her alıştırmada `item` vardır: cevap kaydına item_id olarak yazılır. Anlam sorusunda item null'dır.

export function shuffle(array, rng = Math.random) {
  const a = array.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/** Cümleyi kelimelere böler; noktalama kelimenin üstünde kalır, tırnaklar atılır. */
export const words = (text) => String(text).replace(/[“”"]/g, "").split(/\s+/).filter(Boolean);

/** Kelime dizme için en uygun örnek: 4–9 kelimelik en kısa örnek cümle. */
export function orderSentence(card) {
  const fit = (card?.examples || []).filter((x) => { const n = words(x.en).length; return n >= 4 && n <= 9 && !/[.!?].*[a-z].*[.!?]$/i.test(x.en); });
  return fit.sort((a, b) => words(a.en).length - words(b.en).length).at(-1) || null;
}

const choice = (e, item, title, prompt, options, more = {}) => ({ kind: "choice", item, expression: e, title, prompt, options, answer: 0, ...more });

/** Anlam sorusu: ilerlemede ve araştırmada sayılan tek soru (item: null). */
export function meaningExercise(e) {
  return { kind: "choice", item: null, expression: e, title: "Ne demek istiyor?", prompt: e.quiz.question, options: e.quiz.options, answer: e.quiz.answer, lang: "en" };
}

/** Karttaki alıştırmalar, adına göre. Eksik bilgi varsa null döner. */
export function makeExercise(name, e, card, { others = [], rng = Math.random } = {}) {
  if (!card && name !== "recall" && name !== "listen") return null;
  switch (name) {
    case "gap": return choice(e, "gap", "Boşluğu doldur", card.gap.text, card.gap.options, { lang: "en", fill: true });
    case "reply": return choice(e, "reply", "En doğal cevap hangisi?", card.reply.line, card.reply.options, { lang: "en", speech: true, why: card.reply.why });
    case "order": {
      const x = orderSentence(card);
      return x && { kind: "order", item: "order", expression: e, title: "Kelimeleri sıraya diz", prompt: x.tr, text: x.en, words: shuffleApart(words(x.en), rng) };
    }
    case "fits": return { kind: "fits", item: "fits", expression: e, title: "Burada bu söz olur mu?", cases: shuffle(card.fits, rng) };
    case "fix": return { kind: "fix", item: "fix", expression: e, title: "Yanlış olan yere dokun", ...card.fix };
    case "listen": {
      const wrong = shuffle(others.filter((o) => o.id !== e.id), rng).slice(0, 2);
      return wrong.length === 2 ? choice(e, "listen", "Dinle: ne demek istiyor?", null, [e, ...wrong].map((o) => o.tr_meaning), { sound: e.text }) : null;
    }
    case "recall": {
      const wrong = shuffle(others.filter((o) => o.id !== e.id), rng).slice(0, 3);
      return wrong.length === 3 ? choice(e, "recall", "Bunu İngilizce nasıl dersin?", e.tr_meaning, [e, ...wrong].map((o) => o.text), { optionLang: "en" }) : null;
    }
    default: return null;
  }
}

/** Karışık sıra verir; tesadüfen doğru sırayla başlamasın. */
function shuffleApart(list, rng) {
  for (let i = 0; i < 8; i++) {
    const s = shuffle(list, rng);
    if (s.join(" ") !== list.join(" ")) return s;
  }
  return list.slice().reverse();
}

/** Bir ifadenin alıştırma dizisi: önce anlam, sonra kolaydan zora kullanım. */
export function lessonExercises(e, card, { others = [], sound = false, rng = Math.random } = {}) {
  return [meaningExercise(e), ...["gap", ...(sound ? ["listen"] : []), "fits", "reply", "order", "fix"].map((n) => makeExercise(n, e, card, { others, rng }))].filter(Boolean);
}

const REVIEW_KINDS = ["recall", "gap", "reply", "order", "fix"]; // tekrar düzeyi arttıkça zorlaşır

/** Günün tekrarı: her ifade için düzeyine uygun bir alıştırma. */
export function reviewExercises(ids, plan, content, rng = Math.random) {
  const others = content.learnable();
  return ids.map((id) => {
    const e = content.byId(id), card = content.card(id);
    const ex = makeExercise(REVIEW_KINDS[(plan.byId[id]?.level || 0) % REVIEW_KINDS.length], e, card, { others, rng }) || makeExercise("recall", e, card, { others, rng });
    return ex && { ...ex, item: `rev-${ex.item}` };
  }).filter(Boolean);
}

/** Bir bölümde neler bitti? Hikâye ve final, cevap kayıtlarından anlaşılır. */
export function unitProgress(unit, events, student) {
  const seen = { story: new Set(), match: new Set(), diary: new Set() };
  for (const ev of events) if (ev.type === "quiz" && ev.student === student && seen[ev.item_id]) seen[ev.item_id].add(ev.expression_id);
  const all = (set) => unit.expressions.every((id) => set.has(id));
  return { story: all(seen.story), final: all(seen.match) && all(seen.diary) };
}
