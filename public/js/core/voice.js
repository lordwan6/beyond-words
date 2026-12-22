// voice.js — cihazdaki seslerden her kahramana uygun olanı seçer (kadın/erkek, İngiliz/Amerikan).
//
// Tarayıcı bir sesin kadın mı erkek mi olduğunu söylemez; bunu sesin adından anlarız (Zira kadın, David erkek...).
// Adından anlaşılmıyorsa (çoğu Android telefon) tek sesi inceltip kalınlaştırırız.

const FEMALE = "aria jenny ava emma michelle zira samantha nicky allison susan joanna sonia libby hazel serena kate martha stephanie natasha karen catherine emily moira clara linda tessa fiona victoria".split(" ");
const MALE = "guy andrew brian christopher eric roger steffan david mark aaron alex tom evan nathan ryan thomas george daniel arthur oliver william james gordon lee connor liam richard".split(" ");
const find = (list, name) => list.findIndex((n) => new RegExp(`\\b${n}\\b`, "i").test(name));

/** "f", "m" ya da adından anlaşılmıyorsa null. */
export function voiceGender(voice) {
  const name = String(voice?.name || "");
  if (/female/i.test(name) || /google us english/i.test(name) || find(FEMALE, name) >= 0) return "f";
  return /\bmale\b/i.test(name) || find(MALE, name) >= 0 ? "m" : null;
}

const tag = (v) => String(v.lang).replace("_", "-");
const langOf = (v) => String(v.lang || "").replace("_", "-").toLowerCase(); // Android "en_US" yazar

/** Yüksek puan = daha uygun: önce istenen aksan, sonra ses kalitesi, sonra listedeki sıra. */
function score(v, accent) {
  const lang = langOf(v), name = String(v.name);
  const near = lang === accent.toLowerCase() ? 2 : lang === "en-us" || lang === "en-gb" ? 1 : 0;
  const quality = /natural|neural|premium|enhanced/i.test(name) ? 2 : /google|online/i.test(name) ? 1 : 0;
  const order = Math.max(find(FEMALE, name), find(MALE, name), 0);
  return near * 1000 + quality * 100 - order;
}

/**
 * Bir kişi için ses seçer.
 * @param {object[]} voices speechSynthesis.getVoices()
 * @param {{gender: "f"|"m", accent?: string, pitch?: number}} who
 * @param {{online?: boolean, used?: Set<object>}} [opts] used: başkasına verilmiş sesler (mümkünse yenisi seçilir)
 * @returns {{voice: object|null, lang: string, pitch: number}}
 */
export function pickVoice(voices, who, { online = true, used = new Set() } = {}) {
  const accent = who.accent || "en-US", pitch = who.pitch || 1;
  const english = (voices || []).filter((v) => langOf(v).startsWith("en") && (online || v.localService !== false));
  const best = (list) => list.slice().sort((a, b) => score(b, accent) - score(a, accent))[0];
  const same = english.filter((v) => voiceGender(v) === who.gender);
  const voice = best(same.filter((v) => !used.has(v))) || best(same);
  if (voice) return { voice, lang: tag(voice), pitch };
  // Uygun ses yok: adı belirsiz sesi biraz, karşı cinsin sesini daha çok kaydır.
  const unknown = best(english.filter((v) => !voiceGender(v)));
  const other = unknown || best(english) || null;
  const shift = who.gender === "f" ? (unknown || !other ? 1.2 : 1.5) : (unknown || !other ? 0.7 : 0.6);
  return { voice: other, lang: other ? tag(other) : accent, pitch: Math.min(2, pitch * shift) };
}

/** Bütün kahramanlara ses dağıtır; yeterince ses varsa hepsi farklı konuşur. */
export function castVoices(voices, cast, opts = {}) {
  const used = new Set(), out = {};
  for (const [id, c] of Object.entries(cast)) {
    if (!c.voice) continue;
    out[id] = pickVoice(voices, c.voice, { ...opts, used });
    if (out[id].voice) used.add(out[id].voice);
  }
  return out;
}
