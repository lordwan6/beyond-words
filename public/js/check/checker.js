// checker.js — cümle kontrol motoru. Yapay zekâ ve internet kullanmaz; aynı cümleye her zaman aynı cevabı verir.
//
// Sırayla baktığı şeyler:
//   1. Cümle İngilizce mi, boş mu?
//   2. İfade doğru kullanılmış mı? Kullanılmamışsa neresi eksik/yanlış, ya da aynı anlama gelen başka bir söz mü yazılmış?
//   3. Türkçeden kelime kelime çeviri var mı?            (data/l1_transfer.json)
//   4. İfadenin çevresi doğru mu, cevap duruma uyuyor mu? (data/guide.json)
//   5. Dil bilgisi, yazım, noktalama                      (grammar.js)
//
// Karar: 2, 3 ve 4 "correct / almost / try_again" sonucunu belirler. 5. adım yalnızca düzeltme gösterir;
// ifade doğruyken küçük bir dil bilgisi hatası öğrencinin ilerlemesini durdurmaz.

import { compilePatterns, matchesPatterns, matchesExpression, findL1Issues } from "../core/matcher.js";
import { normalize } from "../core/normalize.js";
import { cleanText, tokenize, looksTurkish } from "./text.js";
import { findClosest } from "./closest.js";
import { checkGrammar } from "./grammar.js";

export const CHECKER_VERSION = 1;
const MAX_ISSUES = 8; // ekranı ve kaydı şişirmesin
const COPY_MIN_WORDS = 7; // daha kısa cevaplar ("No way! What a small world!") doğal olarak örnekle aynı çıkabilir

const displayText = (e) => String(e?.text || "").replace(/[.!?]+$/, "").trim();

/** fix: [["regex", "yeni metin"], ...] listesini cümleye uygular ($1 kullanılabilir). */
function applyFix(text, fix) {
  return (fix || []).reduce((s, [re, to]) => s.replace(new RegExp(re, "gi"), (...m) => {
    const out = to.replace(/\$(\d)/g, (_, n) => m[n] ?? "");
    return /^\p{Lu}/u.test(m[0]) ? out.replace(/^\p{Ll}/u, (c) => c.toUpperCase()) : out;
  }), text);
}

/** İfadenin cümledeki yeri (dil bilgisi kuralları buraya dokunmasın diye). */
function phraseRange(text, expression) {
  if (normalize(text).length !== text.length) return [];
  for (const re of compilePatterns(expression?.match?.patterns || [])) {
    const m = re.exec(normalize(text));
    if (!m || !m[0]) continue;
    // Kalıp "i'm", "is" gibi kelimelerle başlayabilir; onları korumaya gerek yok, zararı da yok.
    return [[m.index, m.index + m[0].length]];
  }
  return [];
}

/** Rol ifadesi eksik mi: "I over the moon" → "I'm over the moon" */
function addMissingBe(text, phrase) {
  const re = new RegExp(`(^|[.!?,;] ?|\\b(?:because|so|but|and|that|when) )(i|you|he|she|it|we|they|(?:my|our) [a-z]+) ((?:(?:so|really|very|just|totally|always|a bit|a little) )*)(${phrase})\\b`, "gi");
  return text.replace(re, (_, pre, who, adv, rest) => `${pre}${who.toLowerCase() === "i" ? "I" : who}${{ i: "'m", you: "'re", we: "'re", they: "'re" }[who.toLowerCase()] || (who.includes(" ") ? " is" : "'s")} ${adv}${rest}`);
}

/**
 * Öğrencinin cümlesini kontrol eder. Hiçbir zaman hata fırlatmaz.
 *
 * @param {object} args
 * @param {object} args.expression  data/expressions.json kaydı
 * @param {object} [args.guide]     data/guide.json → expressions[id]
 * @param {string} [args.practiceId] durum kimliği (ör. "e16p2")
 * @param {string} args.sentence
 * @param {object[]} [args.l1Rules]
 * @param {(rule: object) => boolean} [args.isHidden] true dönen kural öğrenciye gösterilmez, kararı etkilemez
 *        (uygulamada gösterilmeyen bir ifadeye bağlı kurallar için); yalnızca kayda geçer
 * @param {boolean} [args.samplesShown] öğrenci örnek cevapları gördü mü (gördüyse kopyası kabul edilmez)
 * @returns {object} FeedbackResult (docs/contracts.md §5)
 */
export function checkSentence(args = {}) {
  try {
    return runCheck(args);
  } catch (err) {
    // Bozuk içerik dosyası bile öğrenciyi durdurmamalı: en temel kontrole dön.
    const used = matchesExpression(args.sentence, args.expression);
    return result({ used_expression: used, verdict: used ? "correct" : "try_again", kind: "basic",
      message_tr: used ? "İfadeyi kullandın." : `Cümlende “${displayText(args.expression)}” yok. İfadeyi kullanarak tekrar dene.`, error: String(err?.message || err) });
  }
}

function result(r) {
  return {
    source: "rule", checker: CHECKER_VERSION, kind: "", used_expression: false, pattern_match: r.used_expression ?? false,
    meaning_ok: null, context_ok: null, grammar_ok: null, l1_transfer: [], issues: [], near: null, better_version: "", message_tr: "", verdict: "try_again", ...r,
  };
}

function runCheck({ expression, guide = {}, practiceId = null, sentence, l1Rules = [], isHidden = () => false, samplesShown = false }) {
  const text = cleanText(sentence);
  const name = displayText(expression);
  if (tokenize(text).length === 0) return result({ kind: "empty", message_tr: "Önce bir cümle yaz, sonra kontrol edelim." });

  const used = matchesExpression(text, expression);
  if (!used && looksTurkish(text)) return result({ kind: "turkish", message_tr: "Cümlen Türkçe görünüyor. Aynı şeyi İngilizce söylemeyi dene." });

  // --- Türkçeden çeviri kuralları ---
  const hits = findL1Issues(text, l1Rules);
  const silent = hits.filter(isHidden).map((r) => r.id);
  const shown = hits.filter((r) => !isHidden(r));
  const l1_transfer = [];
  let fixed = text;
  for (const r of shown) {
    const after = applyFix(fixed, r.fix);
    // own: örnek yerine öğrencinin kendi cümlesi düzeltildi
    l1_transfer.push({ rule_id: r.id, severity: r.severity, own: after !== fixed, wrong: r.wrong, correct: r.correct, explanation_tr: r.explanation_tr });
    fixed = after;
  }
  const l1Error = shown.some((r) => r.severity === "error");
  const l1Linked = shown.some((r) => r.expression_id && r.expression_id === expression?.id);

  // --- İfadenin çevresi (data/guide.json → checks, needs_be) ---
  const issues = [];
  let frameError = false;
  for (const c of l1Linked ? [] : guide.checks || []) { // aynı hatayı iki kez anlatma
    if (!matchesPatterns(text, c.patterns) || matchesPatterns(text, c.unless || [])) continue;
    if (c.sev !== "tip") frameError = true;
    issues.push({ id: c.id, sev: c.sev || "error", from: "", to: null, tr: c.tr });
    fixed = applyFix(fixed, c.fix);
  }
  if (guide.needs_be) {
    const after = addMissingBe(fixed, guide.needs_be);
    if (after !== fixed) { frameError = true; fixed = after; issues.push({ id: "be", sev: "error", from: "", to: null, tr: `“${guide.needs_be}” önünde am, is, are ya da was gerekir.` }); }
  }

  // --- İfade yoksa: en yakın yeri bul ya da eş anlamlı sözü tanı ---
  const near = used || frameError || (l1Linked && fixed !== text) ? null : findClosest(text, guide.forms);
  if (near && !near.exact) fixed = near.corrected;
  let synonym = null;
  if (!used && !near && !l1Linked && !frameError) {
    for (const re of compilePatterns(guide.synonyms || [])) { const m = re.exec(normalize(text)); if (m) { synonym = m[0]; break; } }
  }

  // --- Durum: kişi, olumlu/olumsuz, zaman (data/guide.json → situations) ---
  const situation = guide.situations?.[practiceId] || {};
  let context_ok = null;
  const attempted = used || frameError || l1Linked || (near && !near.exact);
  if (attempted && (situation.must || situation.avoid)) {
    const failed = [...(situation.must || []).filter((c) => !matchesPatterns(fixed, c.patterns)), ...(situation.avoid || []).filter((c) => matchesPatterns(fixed, c.patterns))];
    context_ok = failed.length === 0;
    for (const c of failed) issues.push({ id: "context", sev: "error", from: "", to: null, tr: c.tr });
  }

  // --- Dil bilgisi ve yazım (ifadenin kendisine dokunmadan) ---
  const grammar = checkGrammar(fixed, phraseRange(fixed, expression));
  issues.push(...grammar.issues);
  const grammarErrors = grammar.issues.filter((x) => x.sev === "error").length;
  const grammar_ok = grammarErrors === 0;

  // --- Örneğin kopyası mı? ---
  const key = (s) => tokenize(cleanText(s)).map((t) => t.lower).join(" ");
  const copied = used && samplesShown && tokenize(text).length >= COPY_MIN_WORDS && (situation.samples || []).some((s) => key(s) === key(text));

  // --- İfade tek başına mı, cümlenin gerisi Türkçe mi? ---
  const [range] = phraseRange(text, expression);
  const rest = range ? `${text.slice(0, range[0])} ${text.slice(range[1])}` : "";
  const mixed = used && looksTurkish(rest);
  const alone = used && guide.needs_sentence === true && tokenize(rest).length < 2;

  // --- Karar ---
  let verdict, kind, message;
  const count = (n) => (n === 1 ? "bir yer" : `${n} yer`);
  if (used && !l1Error && !frameError && context_ok !== false && !copied && !mixed && !alone) {
    verdict = "correct"; kind = grammar_ok ? "perfect" : "small_fix";
    message = grammar_ok ? `“${name}” ifadesini yerinde kullandın.` : `“${name}” ifadesini yerinde kullandın. Cümlenin geri kalanında düzeltilecek ${count(grammarErrors)} var.`;
  } else if (mixed) {
    verdict = "almost"; kind = "mixed"; message = "İfade tamam. Cümlenin geri kalanını da İngilizce yaz.";
  } else if (alone) {
    verdict = "almost"; kind = "alone"; message = `“${name}” tek başına yetmez. Kim, ne yaparak? Bir cümlenin içinde kullan.`;
  } else if (copied) {
    verdict = "almost"; kind = "copied"; message = "Bu, hazır örneğin aynısı. Bir şeyini değiştirip kendi cümleni yaz.";
  } else if (used && l1Error) {
    verdict = "almost"; kind = "transfer"; message = `“${name}” ifadesini buldun. Ama cümlende Türkçeden kelime kelime çeviri var.`;
  } else if (used && frameError) {
    verdict = "almost"; kind = "frame"; message = `“${name}” ifadesini buldun. Şimdi çevresini düzelt.`;
  } else if (used) {
    verdict = "almost"; kind = "context"; message = "İfade doğru, ama verilen duruma uymuyor.";
  } else if (l1Linked) {
    verdict = "almost"; kind = "transfer"; message = `İfadeyi Türkçeden kelime kelime çevirmişsin. İngilizcede “${name}” denir.`;
  } else if (frameError) {
    verdict = "almost"; kind = "frame"; message = "İfadenin kelimeleri doğru, çevresinde bir eksik var.";
  } else if (near && !near.exact) {
    verdict = "almost"; kind = "near"; message = "Çok yaklaştın! İfadenin kelimelerine bir daha bak.";
  } else if (near) {
    verdict = "try_again"; kind = "literal"; message = guide.literal_note_tr || `Kelimeler var ama “${name}” ifadesi gibi kullanılmamış.`;
  } else if (synonym) {
    verdict = "try_again"; kind = "synonym"; message = `“${synonym}” de bunu anlatır, anlamı kavramışsın! Şimdi aynı şeyi “${name}” ile söyle.`;
  } else {
    verdict = "try_again"; kind = "missing"; message = `Cümlende “${name}” ifadesini bulamadım.`;
  }

  return result({
    kind, verdict, message_tr: message, used_expression: used, pattern_match: used,
    meaning_ok: synonym ? true : null, context_ok, grammar_ok, l1_transfer, issues: issues.slice(0, MAX_ISSUES),
    near: near && !near.exact ? { words: near.words, notes: near.notes } : null,
    // Yalnızca büyük harf/nokta farkı varsa düzeltilmiş cümle göstermeye gerek yok, ipuçları yeter.
    better_version: !mixed && key(grammar.corrected) !== key(text) ? grammar.corrected : "",
    ...(silent.length ? { silent_rules: silent } : {}),
  });
}
