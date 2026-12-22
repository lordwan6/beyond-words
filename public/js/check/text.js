// text.js — cümle kontrolünün ortak metin araçları: temizleme, kelimelere ayırma, karşılaştırma.
// Saf modül: DOM yok, internet yok. Başka projelere olduğu gibi taşınabilir.

import { normalize } from "../core/normalize.js";

/** Tırnakları düzeltir, fazla boşlukları siler. Büyük/küçük harfe dokunmaz. */
export function cleanText(text) {
  if (text === null || text === undefined) return "";
  return String(text).normalize("NFC")
    .replace(/[’‘ʼ´`]/g, "'").replace(/[“”]/g, '"')
    .replace(/\s+/g, " ").trim();
}

/**
 * Metni kelimelere ayırır. "don't" ve "mouth-watering" tek kelimedir.
 * before: kelimeden önceki boşluk/noktalama. start: cümlecik başında mı?
 */
export function tokenize(text) {
  const out = [];
  const re = /[\p{L}\p{N}]+(?:'[\p{L}]+)*(?:-[\p{L}]+)*/gu;
  let m, last = 0;
  while ((m = re.exec(text))) {
    out.push({ text: m[0], lower: normalize(m[0]), start: m.index, end: m.index + m[0].length, before: text.slice(last, m.index), i: out.length });
    last = m.index + m[0].length;
  }
  return out;
}

/** İki kelime arasındaki harf farkı (yan yana iki harfin yer değiştirmesi 1 sayılır). */
export function editDistance(a, b) {
  const d = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)]);
  for (let j = 1; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++) {
    for (let j = 1; j <= b.length; j++) {
      const same = a[i - 1] === b[j - 1] ? 0 : 1;
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + same);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
    }
  }
  return d[a.length][b.length];
}

/** Sesi ya da yazılışı benzediği için karıştırılan kelimeler. */
const CONFUSED = new Set(["ones once", "peace piece", "their there", "mouse mouth", "wood would", "word world", "daily day", "maked made", "breaked broke", "gived gave", "taked took", "ringed rang", "feded fed", "not no"]);

/** "word" yanlış yazılmış bir "target" olabilir mi? Kısa kelimelerde hata payı yoktur. */
export function looksLike(word, target) {
  if (word === target || CONFUSED.has(`${word} ${target}`)) return true;
  if (word === target + "s" || word + "s" === target) return true;
  const limit = target.length >= 7 ? 2 : target.length >= 4 ? 1 : 0;
  return limit > 0 && word.length >= 3 && editDistance(word, target) <= limit;
}

/** İlk harfi büyütür (Türkçe "i → İ" kuralı uygulanmaz). */
export const capitalize = (s) => s.replace(/^(["'(]*)([a-z])/, (_, q, c) => q + c.toUpperCase());

/**
 * İki cümle arasındaki farkı kelime kelime verir: [{ t: "metin", k: "same" | "del" | "add" }]
 * Ekranda silinen kelimeler üstü çizili, eklenenler yeşil gösterilir.
 */
export function diffWords(from, to) {
  const a = from.split(" ").filter(Boolean), b = to.split(" ").filter(Boolean);
  const n = a.length, m = b.length;
  const bare = (w) => w.replace(/[.,!?]+$/, ""); // yalnızca noktalaması değişen kelime "değişti" sayılmaz
  const same = (i, j) => bare(a[i]) === bare(b[j]);
  const lcs = Array.from({ length: n + 1 }, () => new Array(m + 1).fill(0));
  for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--) lcs[i][j] = same(i, j) ? lcs[i + 1][j + 1] + 1 : Math.max(lcs[i + 1][j], lcs[i][j + 1]);
  const out = [];
  const push = (t, k) => { const last = out[out.length - 1]; if (last && last.k === k) last.t += " " + t; else out.push({ t, k }); };
  let i = 0, j = 0;
  while (i < n || j < m) {
    if (i < n && j < m && same(i, j)) { push(b[j], "same"); i++; j++; }
    else if (i < n && (j >= m || lcs[i + 1][j] >= lcs[i][j + 1])) push(a[i++], "del");
    else push(b[j++], "add");
  }
  return out;
}

const TURKISH_WORDS = new Set(("ve bir bu şu çok biz siz için ama değil yok gibi daha nasıl ile kadar bana sana beni seni benim senin onun bizim " +
  "evet hayır teşekkür teşekkürler ederim merhaba arkadaş arkadaşım lütfen bugün dün yarın şimdi sonra zaman iyi güzel kötü hasta mutlu yağmur yağıyor hava " +
  "sorun yardım edebilir misin musun mısın mi mı neden niye çünkü oldu olur olsun gün günaydın selam anne baba kardeşim öğretmenim bence acele etme " +
  "bilmiyorum istiyorum seviyorum yapıyorum gidiyorum geldi gitti var hiç her şey biraz dayan ağzım sulandı bıktım").split(" ").map(normalize));
const ENGLISH_WORDS = new Set(("the a an is are am was were i i'm you he she it it's we they my your his her our their this that these those to in on at of and or but for with " +
  "have has had do does did don't not no can could will would should be been so very me him us them what when where who why how if because there here").split(" "));

/** Cümle Türkçe mi yazılmış? */
export function looksTurkish(text) {
  const tokens = tokenize(text);
  let tr = 0, en = 0;
  for (const t of tokens) {
    if (ENGLISH_WORDS.has(t.lower)) en++;
    else if (TURKISH_WORDS.has(t.lower) || (/[çğşöü]/.test(t.text) && !/^\p{Lu}/u.test(t.text)) || /.(?:yorum|yorsun|yoruz|yorlar|iyor|uyor)$/.test(t.lower)) tr++;
  }
  return tr >= 2 ? tr > en : tr === 1 && en === 0;
}
