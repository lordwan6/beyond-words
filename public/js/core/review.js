// review.js — aralıklı tekrar: öğrenilen ifade 1, 3, 7, 16 ve 35 gün sonra yeniden sorulur.
//
// Ayrı bir kayıt tutulmaz; plan her seferinde cevap kayıtlarından hesaplanır. Böylece çevrimdışı da çalışır.
// Bir ifade, anlam sorusu ilk kez doğru çözülünce plana girer. Tekrar cevapları "quiz" türünde ve
// item_id'si "rev-" ile başlayan kayıtlardır.

export const INTERVALS = [1, 3, 7, 16, 35]; // gün
export const REVIEW_SIZE = 8;               // bir oturumda en çok bu kadar ifade
const DAY = 86_400_000;

/** Yerel saate göre gün numarası (gece yarısında değişir). */
export function dayNumber(date) {
  const d = date instanceof Date ? date : new Date(date);
  return Math.floor((d.getTime() - d.getTimezoneOffset() * 60_000) / DAY);
}

/**
 * @param {object[]} events bütün kayıtlar
 * @param {string[]} ids plana girebilecek ifadeler
 * @param {string|null} student
 * @param {Date} [now]
 * @returns {{due: string[], next: number|null, byId: Record<string, {level: number, due: number}>}}
 *   due: bugün tekrar edilecekler (en çok gecikenler önce); next: sıradaki tekrara kaç gün var (yoksa null)
 */
export function reviewPlan(events, ids, student, now = new Date()) {
  const today = dayNumber(now);
  const allowed = new Set(ids);
  const byId = {};
  const list = (Array.isArray(events) ? events : [])
    .filter((ev) => ev && ev.type === "quiz" && allowed.has(ev.expression_id) && (!student || ev.student === student) && !Number.isNaN(Date.parse(ev.ts)))
    .sort((a, b) => Date.parse(a.ts) - Date.parse(b.ts));
  for (const ev of list) {
    const day = dayNumber(ev.ts), item = String(ev.item_id || ""), p = byId[ev.expression_id];
    if (!p) {
      if (!item && ev.correct === true) byId[ev.expression_id] = { level: 0, due: day + INTERVALS[0] };
    } else if (item.startsWith("rev-") && day >= p.due) {
      // Doğru: aralık uzar. Yanlış: baştan başlar. Aynı gün ikinci cevap planı değiştirmez (due ileri alındı).
      p.level = ev.correct === true ? p.level + 1 : 0;
      p.due = p.level < INTERVALS.length ? day + INTERVALS[p.level] : Infinity;
    }
  }
  const all = Object.entries(byId);
  const due = all.filter(([, p]) => p.due <= today).sort((a, b) => a[1].due - b[1].due || a[1].level - b[1].level).map(([id]) => id);
  const later = all.map(([, p]) => p.due).filter((d) => d > today && d !== Infinity);
  return { due, next: later.length ? Math.min(...later) - today : null, byId };
}
