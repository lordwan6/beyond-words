// art.js — uygulamadaki tüm çizimler (SVG). Dışarıdan resim dosyası yüklenmez, çevrimdışı da çalışır.
//
// Fikir: Bezelye her İngilizce ifadeyi KELİMESİ KELİMESİNE anlar. "I'm over the moon" → gerçekten ayın üstünde.
// Çizim komik (yanlış) anlamı gösterir; gerçek anlamı kartta öğrenci kendisi açar.
//
// Yeni ifade eklerken: PICTURES içine (ek ifadelerde art-more.js'e) ifadenin id'siyle 320x240'lık bir çizim ekleyin.
// Çizimi olmayan ifade için düşünen bezelye gösterilir.

import { svg } from "./dom.js";
import { morePictures, faces } from "./art-more.js";

const C = {
  ink: "#16163f", pea: "#8bd346", peaDark: "#5fae2b", leaf: "#2f8f3a", leafDark: "#23702d",
  red: "#ff4f45", redDark: "#cf3128", cream: "#fff3cf", sun: "#ffc83d", sunDark: "#ee9f12",
  blue: "#2b5cff", blueDark: "#1f45cc", ice: "#d5f1ff", iceDark: "#8fcdf0", white: "#ffffff",
  pink: "#ff9ebb", brown: "#8a4b2a", brownDark: "#653318", grey: "#c4cde6", greyDark: "#8792b8", orange: "#ff9640",
};

// --- Yüz ifadeleri (r = 40'lık bezelyeye göre) ------------------------------
const line = (d, w = 4, color = C.ink) =>
  `<path d="${d}" fill="none" stroke="${color}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"/>`;
const dots = (dx = 0, dy = 0) =>
  `<g class="look"><circle cx="${-13 + dx}" cy="${-5 + dy}" r="5" fill="${C.ink}"/><circle cx="${13 + dx}" cy="${-5 + dy}" r="5" fill="${C.ink}"/>`
  + `<circle cx="${-11.4 + dx}" cy="${-6.8 + dy}" r="1.7" fill="#fff"/><circle cx="${14.6 + dx}" cy="${-6.8 + dy}" r="1.7" fill="#fff"/></g>`;
const cheeks = `<ellipse cx="-24" cy="8" rx="6" ry="4" fill="${C.pink}"/><ellipse cx="24" cy="8" rx="6" ry="4" fill="${C.pink}"/>`;
const GRIN = `<path d="M-13 7H13Q12 23 0 23Q-12 23 -13 7Z" fill="${C.ink}"/><path d="M-7 19Q0 14 7 19Q4 23 0 23Q-4 23 -7 19Z" fill="${C.red}"/>`;

const FACES = {
  happy: dots() + cheeks + line("M-9 9Q0 19 9 9"),
  grin: dots() + cheeks + GRIN,
  calm: line("M-19 -5Q-13 1 -7 -5") + line("M7 -5Q13 1 19 -5") + cheeks + line("M-7 10Q0 16 7 10"),
  flat: dots() + line("M-8 13H8"),
  sad: dots(0, 1) + line("M-20 -15L-9 -19", 3.5) + line("M20 -15L9 -19", 3.5) + line("M-9 17Q0 8 9 17"),
  oops: dots(0, 1) + line("M-20 -14L-9 -18", 3.5) + line("M20 -14L9 -18", 3.5) + cheeks + line("M-10 14Q-5 9 0 14Q5 19 10 14"),
  wow: dots(0, -2) + cheeks + `<ellipse cx="0" cy="14" rx="6" ry="8" fill="${C.ink}"/>`,
  angry: dots(0, 1) + line("M-21 -18L-8 -12", 4.5) + line("M21 -18L8 -12", 4.5) + line("M-10 16Q0 8 10 16"),
  strain: line("M-19 -10L-9 -5L-19 0") + line("M19 -10L9 -5L19 0") + cheeks + `<rect x="-11" y="9" width="22" height="10" rx="4" fill="#fff" stroke="${C.ink}" stroke-width="3.5"/><path d="M-4 9V19M4 9V19" stroke="${C.ink}" stroke-width="2.5"/>`,
  shades: `<path d="M-27 -13H27V-8Q25 6 13 6Q3 6 1 -6H-1Q-3 6 -13 6Q-25 6 -27 -8Z" fill="${C.ink}"/><path d="M-20 -8L-12 -8M8 -8L16 -8" stroke="#fff" stroke-width="3" stroke-linecap="round" opacity=".55"/>` + line("M-9 14Q0 22 9 14"),
  open: dots(0, -5) + cheeks + `<ellipse cx="0" cy="15" rx="13" ry="12" fill="${C.ink}"/><ellipse cx="0" cy="22" rx="8" ry="4.5" fill="${C.red}"/>`,
};

/** Bezelye karakteri. limbs: kol/bacak çizgileri (yerel koordinat, r = 40). */
function pea(x, y, r = 40, face = "happy", { limbs = "", tilt = 0, front = "" } = {}) {
  return `<g transform="translate(${x} ${y}) rotate(${tilt}) scale(${r / 40})">`
    + (limbs ? line(limbs, 6.5, C.leaf) : "")
    + `<path d="M0 -38Q-1 -48 5 -54" fill="none" stroke="${C.leaf}" stroke-width="5" stroke-linecap="round"/><path d="M4 -52Q16 -62 24 -52Q14 -44 4 -52Z" fill="${C.leaf}"/>`
    + `<circle r="40" fill="${C.pea}"/><path d="M34 -21A40 40 0 0 1 -14 37.5A54 54 0 0 0 34 -21Z" fill="${C.peaDark}" opacity=".6"/>`
    + `<ellipse cx="-19" cy="-24" rx="8" ry="4.5" transform="rotate(-38 -19 -24)" fill="#fff" opacity=".6"/>`
    + (FACES[face] || FACES.happy) + front + `</g>`;
}
const LEGS = "M-14 34V56H-20M14 34V56H20";

/** Elmanın yarısı (kesik yüzü bize bakıyor). */
function appleHalf(x, y, s = 1, face = "happy", { tilt = 0, limbs = "" } = {}) {
  const body = "M0 -36C-14 -50 -54 -47 -54 -4C-54 34 -26 54 -10 51C-4 50 4 50 10 51C26 54 54 34 54 -4C54 -47 14 -50 0 -36Z";
  return `<g transform="translate(${x} ${y}) rotate(${tilt}) scale(${s})">`
    + (limbs ? line(limbs, 6.5, C.redDark) : "")
    + `<path d="M0 -34Q0 -50 7 -60" fill="none" stroke="${C.brown}" stroke-width="6" stroke-linecap="round"/><path d="M5 -50Q20 -66 34 -54Q20 -40 5 -50Z" fill="${C.leaf}"/>`
    + `<path d="${body}" fill="${C.red}"/><path d="${body}" transform="translate(0 1) scale(.86)" fill="${C.cream}"/>`
    + `<path d="M0 14Q-15 25 -7 40Q0 44 7 40Q15 25 0 14Z" fill="#f3dc9c"/><path d="M-5 27Q-8 33 -4 37Q-1 32 -5 27ZM5 27Q8 33 4 37Q1 32 5 27Z" fill="${C.brownDark}"/>`
    + `<g transform="translate(0 -9)">${FACES[face] || FACES.happy}</g></g>`;
}

// --- Nesneler ---------------------------------------------------------------
const cloud = (x, y, s = 1, fill = C.white) =>
  `<g transform="translate(${x} ${y}) scale(${s})" fill="${fill}"><circle cx="-38" cy="6" r="22"/><circle cx="-10" cy="-10" r="31"/><circle cx="26" cy="-2" r="25"/><circle cx="48" cy="10" r="17"/><rect x="-58" y="4" width="122" height="24" rx="12"/></g>`;
const drop = (x, y, s = 1, fill = C.blue) =>
  `<path transform="translate(${x} ${y}) scale(${s})" d="M0 -10Q8 1 8 6A8 8 0 0 1 -8 6Q-8 1 0 -10Z" fill="${fill}"/>`;
const star = (x, y, s = 1, fill = C.white) =>
  `<path transform="translate(${x} ${y}) scale(${s})" d="M0 -11L3.2 -3.6L11 -3L5 2.2L7 10L0 5.8L-7 10L-5 2.2L-11 -3L-3.2 -3.6Z" fill="${fill}" stroke="${fill}" stroke-width="2.5" stroke-linejoin="round"/>`;
const shadow = (x, y, rx) => `<ellipse cx="${x}" cy="${y}" rx="${rx}" ry="7" fill="${C.ink}" opacity=".14"/>`;
const bubble = (x, y, w, hh, inner = "", flip = false) =>
  `<g transform="translate(${x} ${y})"><path d="M${flip ? w - 22 : 22} ${hh - 4}l${flip ? 8 : -8} 22l${flip ? -26 : 26} -18Z" fill="#fff"/><rect width="${w}" height="${hh}" rx="18" fill="#fff"/>${inner}</g>`;
const clockFace = (x, y, r, squash = 1) =>
  `<g transform="translate(${x} ${y}) scale(${squash} 1)"><circle r="${r}" fill="${C.red}"/><circle r="${r * 0.8}" fill="#fff"/>`
  + [0, 90, 180, 270].map((a) => `<rect x="-2.5" y="${-r * 0.72}" width="5" height="9" rx="2.5" fill="${C.ink}" transform="rotate(${a})"/>`).join("")
  + `</g><g transform="translate(${x} ${y})">${line(`M0 0V${-r * 0.5}M0 0L${r * 0.34 * squash} ${r * 0.18}`, 6)}<circle r="5" fill="${C.ink}"/></g>`;
const sunShape = (x, y, r, fill = C.sun, ray = C.sunDark) =>
  `<g transform="translate(${x} ${y})">` + Array.from({ length: 10 }, (_, i) =>
    `<rect x="-5" y="${-r - 22}" width="10" height="16" rx="5" fill="${ray}" transform="rotate(${i * 36})"/>`).join("") + `<circle r="${r}" fill="${fill}"/></g>`;
const spoon = (x, y, rot, food = C.orange) =>
  `<g transform="translate(${x} ${y}) rotate(${rot})"><rect x="-4" y="14" width="8" height="58" rx="4" fill="${C.greyDark}"/><ellipse rx="15" ry="20" fill="${C.grey}"/><path d="M-13 -4Q-9 -20 2 -17Q14 -18 13 -2Q0 5 -13 -4Z" fill="${food}"/></g>`;

const cat = (x, y, rot) => `<g transform="translate(${x} ${y}) rotate(${rot})"><path d="M-22 -8L-22 -30L-8 -20ZM22 -8L22 -30L8 -20Z" fill="${C.orange}"/><circle r="23" fill="${C.orange}"/><circle cx="-8" cy="-3" r="3.4" fill="${C.ink}"/><circle cx="8" cy="-3" r="3.4" fill="${C.ink}"/><path d="M-3 4H3L0 7Z" fill="${C.ink}"/>${line("M0 7Q-4 12 -8 9M0 7Q4 12 8 9M-14 4L-26 2M-14 8L-25 11M14 4L26 2M14 8L25 11", 2.4)}</g>`;
const dog = (x, y, rot) => `<g transform="translate(${x} ${y}) rotate(${rot})"><circle r="23" fill="${C.brown}"/><path d="M-18 -16Q-36 -16 -32 12Q-20 14 -15 -8ZM18 -16Q36 -16 32 12Q20 14 15 -8Z" fill="${C.brownDark}"/><ellipse cx="0" cy="8" rx="12" ry="10" fill="${C.cream}"/><circle cx="-8" cy="-5" r="3.4" fill="${C.ink}"/><circle cx="8" cy="-5" r="3.4" fill="${C.ink}"/><ellipse cx="0" cy="3" rx="5" ry="3.6" fill="${C.ink}"/><path d="M-4 12Q0 24 5 12Z" fill="${C.red}"/></g>`;

// --- 20 ifadenin kelimesi kelimesine çizimleri (320x240) ---------------------
const PICTURES = {
  // No worries — "Hiç endişeler yok"
  e02: sunShape(258, 54, 26, C.cream, C.orange) + `<path d="M20 178Q50 164 80 178T140 178T200 178T260 178T320 178V240H0V178Z" fill="${C.blue}"/>`
    + pea(146, 128, 46, "shades", { limbs: "M-34 18L-58 6M34 18L56 -6" })
    + `<path d="M76 168A74 25 0 0 0 220 168A74 30 0 0 1 76 168Z" fill="${C.white}"/><ellipse cx="148" cy="172" rx="76" ry="22" fill="${C.red}"/><path d="M92 158L112 154L118 192L98 187ZM184 153L206 158L200 187L180 192Z" fill="#fff"/><path d="M0 200Q30 188 60 200T120 200T180 200T240 200T320 200V240H0Z" fill="${C.blueDark}"/>`
    + `<g transform="translate(206 104)"><path d="M-8 -14H14L10 16H-4Z" fill="#fff"/><path d="M-6 -4H12L10 16H-4Z" fill="${C.orange}"/>${line("M4 -14L12 -30", 4, C.red)}</g>`,
  // Take your time — "Zamanını al"
  e04: shadow(150, 214, 96) + clockFace(196, 104, 62) + pea(104, 134, 46, "happy", { limbs: `M-34 14L-50 32M36 6L62 -14M32 22L58 24${LEGS}` })
    + `<circle cx="172" cy="40" r="11" fill="${C.sun}"/><circle cx="222" cy="40" r="11" fill="${C.sun}"/><rect x="190" y="26" width="12" height="16" rx="5" fill="${C.redDark}"/>`,
  // It's on the tip of my tongue — "Dilimin ucunun üstünde"
  e05: shadow(118, 218, 78) + pea(116, 128, 76, "wow") + `<path d="M116 152Q150 196 250 162" fill="none" stroke="${C.red}" stroke-width="30" stroke-linecap="round"/><path d="M128 162Q168 184 238 164" fill="none" stroke="${C.redDark}" stroke-width="4" stroke-linecap="round" opacity=".55"/>`
    + `<g transform="translate(232 92) rotate(6)"><rect width="52" height="52" rx="12" fill="#fff"/><path d="M17 20Q18 10 27 11Q37 13 34 22Q32 27 26 29V33" fill="none" stroke="${C.blue}" stroke-width="6" stroke-linecap="round"/><circle cx="26" cy="42" r="3.8" fill="${C.blue}"/></g>`,
  // Can you give me a hand? — "Bana bir el verebilir misin?"
  e06: shadow(166, 214, 112) + `<g transform="translate(210 118)"><rect x="-14" y="6" width="28" height="60" fill="${C.blue}"/><rect x="-20" y="-2" width="40" height="13" rx="6" fill="#fff"/><g fill="${C.cream}"><rect x="-27" y="-48" width="54" height="50" rx="20"/><rect x="-27" y="-82" width="13" height="50" rx="6.5"/><rect x="-13.500" y="-92" width="13" height="58" rx="6.500"/><rect x="0" y="-90" width="13" height="56" rx="6.500"/><rect x="14" y="-80" width="13" height="48" rx="6.500"/><rect x="18" y="-34" width="34" height="14" rx="7" transform="rotate(-32 18 -34)"/></g></g>`
    + `<path d="M158 160H262L252 212H168Z" fill="${C.red}"/><rect x="150" y="150" width="120" height="20" rx="7" fill="${C.redDark}"/><rect x="202" y="150" width="17" height="62" fill="${C.sun}"/>`
    + pea(88, 142, 42, "wow", { limbs: `M-34 14L-50 -2M34 14L56 0${LEGS}` }),
  // My bad — "Benim kötüm"
  e07: shadow(162, 214, 116) + `<g transform="translate(218 206)"><path d="M-46 4L-40 -34L-20 -22L-8 -44L6 -18L14 4Z" fill="${C.blue}"/><path d="M-34 -10L-14 -6L-8 -18L2 -8L8 -8" fill="none" stroke="#fff" stroke-width="5"/><path d="M22 4L38 -26L52 4Z" fill="${C.blue}"/><path d="M-66 4L-58 -14L-48 4Z" fill="${C.blueDark}"/></g>`
    + `<g transform="translate(236 112) rotate(24)"><path d="M0 0Q-10 -26 -2 -52" fill="none" stroke="${C.leaf}" stroke-width="5" stroke-linecap="round"/><g fill="${C.pink}"><circle cx="-14" cy="-58" r="11"/><circle cx="8" cy="-66" r="11"/><circle cx="12" cy="-48" r="11"/><circle cx="-6" cy="-44" r="11"/></g><circle cx="0" cy="-55" r="9" fill="${C.sun}"/></g>`
    + pea(104, 134, 48, "oops", { limbs: `M-34 14L-56 -8M34 14L58 -6${LEGS}` }),
  // Break the ice — "Buzu kır"
  e09: shadow(170, 216, 116) + `<path d="M150 116L196 90L272 104L276 192L226 214L154 204Z" fill="${C.ice}"/><path d="M150 116L222 128L272 104L196 90Z" fill="#fff"/><path d="M222 128L272 104L276 192L226 214Z" fill="${C.iceDark}"/>${line("M196 98L204 118L188 138L206 154L192 174L200 192", 5)}${line("M206 154L224 160M188 138L172 134", 4)}`
    + `<path d="M146 92L132 82M158 78L150 62M176 72L178 54" stroke="${C.white}" stroke-width="6" stroke-linecap="round"/>`
    + pea(84, 142, 44, "strain", { limbs: `M-32 16L-46 34M32 8L46 -30${LEGS}` })
    + `<g transform="translate(142 92) rotate(38)"><rect x="-42" y="-5" width="58" height="10" rx="5" fill="${C.brown}"/><rect x="8" y="-22" width="24" height="44" rx="6" fill="${C.greyDark}"/></g>`,
  // Once in a blue moon — "Bir kere mavi bir ayda"
  e11: star(48, 64, 1.5) + star(272, 48, 1.1) + star(284, 158, 1.6) + star(36, 168, 1) + star(92, 28, .8)
    + `<circle cx="162" cy="134" r="84" fill="${C.blue}"/><path d="M232 88A84 84 0 0 1 120 206A104 104 0 0 0 232 88Z" fill="${C.blueDark}"/><circle cx="112" cy="104" r="13" fill="${C.blueDark}"/><circle cx="206" cy="176" r="15" fill="#1a3ab0"/><circle cx="120" cy="182" r="9" fill="${C.blueDark}"/>`
    + `<g transform="translate(160 136) scale(1.35)">${line("M-19 -5Q-13 1 -7 -5M7 -5Q13 1 19 -5", 4, "#fff")}${line("M-7 12Q0 18 7 12", 4, "#fff")}<ellipse cx="-24" cy="8" rx="6" ry="4" fill="${C.pink}"/><ellipse cx="24" cy="8" rx="6" ry="4" fill="${C.pink}"/></g>`
    + pea(176, 36, 24, "wow", { limbs: "M-32 12L-52 4M32 12L52 2M-14 34L-20 52M14 34L20 52" }),
  // A piece of cake — "Bir dilim kek"
  e12: `<ellipse cx="160" cy="208" rx="122" ry="16" fill="#fff"/><path d="M64 128L236 98L262 128V194H64Z" fill="${C.cream}"/><path d="M64 128H262V146H64Z" fill="${C.pink}"/><path d="M64 164H262V178H64Z" fill="${C.brown}"/><path d="M64 128L196 80Q240 84 262 128Z" fill="#ffc2d5"/><path d="M64 128H262V140Q252 154 242 142Q232 134 222 146Q210 158 200 142Q190 134 180 144Q168 154 158 142Q148 134 138 144Q124 156 114 142Q104 134 94 144Q80 154 64 140Z" fill="#ffc2d5"/>`
    + pea(196, 66, 34, "grin", { limbs: "M-32 10L-54 -12M32 10L54 -12" }) + star(70, 72, 1) + star(272, 62, .8),
  // It's raining cats and dogs — "Kediler ve köpekler yağıyor"
  e15: cloud(112, 40, 1.15, C.white) + cloud(222, 34, 1, "#e6ecff") + cat(58, 116, -18) + dog(262, 112, 20) + cat(230, 176, 14) + dog(92, 178, -14)
    + drop(132, 92, .8) + drop(188, 88, .8) + drop(24, 156, .8) + drop(298, 164, .8)
    + `<path d="M160 104V170Q160 180 152 180" fill="none" stroke="${C.ink}" stroke-width="5" stroke-linecap="round"/><path d="M100 146A60 52 0 0 1 220 146Q210 136 200 146Q190 136 180 146Q170 136 160 146Q150 136 140 146Q130 136 120 146Q110 136 100 146Z" fill="${C.red}"/><path d="M140 146Q142 112 160 94Q178 112 180 146Q170 136 160 146Q150 136 140 146Z" fill="${C.sun}"/>`
    + pea(160, 200, 28, "sad"),
  // That rings a bell — "Bu bir zil çalıyor"
  e16: line("M54 76Q36 108 50 142M32 64Q8 108 28 156M266 76Q284 108 270 142M288 64Q312 108 292 156", 6, C.white)
    + pea(172, 186, 28, "strain", { limbs: "M-18 -34L-10 -56M18 -34L8 -56" })
    + `<circle cx="160" cy="24" r="12" fill="none" stroke="${C.sunDark}" stroke-width="8"/><path d="M160 34C112 34 104 76 100 116Q98 142 78 154H242Q222 142 220 116C216 76 208 34 160 34Z" fill="${C.sun}"/><path d="M184 38C212 50 216 84 220 116Q222 142 242 154H206Q196 100 184 38Z" fill="${C.sunDark}" opacity=".7"/><rect x="70" y="146" width="180" height="16" rx="8" fill="${C.sunDark}"/><path d="M126 62Q116 84 114 112" stroke="#fff" stroke-width="8" stroke-linecap="round" fill="none" opacity=".7"/>`,
  // You made my day! — "Günümü yaptın!"
  e17: shadow(170, 216, 108) + `<rect x="140" y="38" width="138" height="172" rx="16" fill="#fff"/><path d="M140 54A16 16 0 0 1 156 38H262A16 16 0 0 1 278 54V76H140Z" fill="${C.blue}"/><rect x="166" y="26" width="11" height="26" rx="5.500" fill="${C.ink}"/><rect x="240" y="26" width="11" height="26" rx="5.500" fill="${C.ink}"/>`
    + sunShape(210, 142, 30) + `<g transform="translate(210 142) scale(.72)">${FACES.happy}</g>`
    + pea(82, 144, 44, "grin", { limbs: `M-34 14L-52 28M34 6L62 -18${LEGS}` }) + `<g transform="translate(154 122) rotate(52)"><rect x="-4" y="-2" width="8" height="46" rx="4" fill="${C.brown}"/><rect x="-7" y="-10" width="14" height="13" rx="3" fill="${C.greyDark}"/><path d="M-7 -10Q-8 -26 2 -32Q8 -22 7 -10Z" fill="${C.sunDark}"/></g>`,
  // I couldn't agree more — "Daha fazla katılamazdım"
  e20: shadow(160, 218, 116) + `<path d="M98 88L88 116L124 92ZM222 88L232 116L196 92Z" fill="#fff"/><rect x="76" y="16" width="168" height="80" rx="24" fill="#fff"/>${line("M134 56L153 75L190 36", 14, C.leaf)}`
    + pea(92, 158, 42, "grin", { limbs: `M-34 14L-52 0M34 6L66 -8${LEGS}` }) + pea(228, 158, 42, "grin", { limbs: `M34 14L52 0M-34 6L-66 -8${LEGS}` }),
  // Speak of the devil! — "Şeytandan bahset!"
  e21: shadow(166, 216, 112) + `<path d="M262 160Q302 160 292 122" fill="none" stroke="${C.redDark}" stroke-width="7" stroke-linecap="round"/><path d="M280 126L294 104L304 128Z" fill="${C.redDark}"/>`
    + `<g transform="translate(220 142)">${line(LEGS, 6.5, C.redDark)}${line("M-36 8L-58 -8", 6.5, C.redDark)}<path d="M-34 -28Q-46 -50 -34 -62Q-28 -42 -12 -40ZM34 -28Q46 -50 34 -62Q28 -42 12 -40Z" fill="${C.ink}"/><circle r="44" fill="${C.red}"/><path d="M38 -22A44 44 0 0 1 -15 41A60 60 0 0 0 38 -22Z" fill="${C.redDark}" opacity=".6"/>${line("M-22 -18L-7 -12M22 -18L7 -12", 5)}${dots(0, 2)}${GRIN}<path d="M-9 7L-5 13L-1 7ZM9 7L5 13L1 7Z" fill="#fff"/></g>`
    + `<g transform="translate(158 134)">${line("M0 -56V74", 6, C.ink)}${line("M-15 -62V-44Q-15 -34 0 -34Q15 -34 15 -44V-62M0 -34V-66", 6, C.ink)}</g>`
    + bubble(18, 18, 98, 54, `<circle cx="28" cy="27" r="6" fill="${C.ink}"/><circle cx="49" cy="27" r="6" fill="${C.ink}"/><circle cx="70" cy="27" r="6" fill="${C.ink}"/>`) + pea(76, 154, 40, "wow", { limbs: `M-34 14L-50 -4M34 14L50 -4${LEGS}` }),
  // It's a small world! — "O küçük bir dünya!"
  e22: star(54, 60, 1.2) + star(268, 54, 1.4) + star(278, 164, .9) + star(40, 170, .9)
    + `<circle cx="160" cy="178" r="50" fill="${C.blue}"/><path d="M122 146Q138 136 150 142Q160 152 146 160Q148 176 132 178Q118 172 112 164Q114 152 122 146ZM170 172Q186 162 202 172Q206 188 194 200Q180 208 176 194Q164 186 170 172ZM138 206Q148 198 160 206Q162 220 150 227Q142 222 138 206Z" fill="${C.pea}"/><path d="M204 154A50 50 0 0 1 146 226A62 62 0 0 0 204 154Z" fill="${C.ink}" opacity=".16"/>`
    + pea(160, 74, 42, "wow", { limbs: "M-34 12L-58 20M34 12L58 20M-10 36L-8 54M10 36L8 54" }),
  // Long time no see! — "Uzun zaman hiç görmek!"
  e23: shadow(160, 206, 134) + clockFace(160, 128, 58, 1.75)
    + pea(44, 146, 34, "happy", { limbs: `M34 4L54 -6M-34 10L-46 -8${LEGS}` }) + pea(276, 146, 34, "happy", { limbs: `M-34 4L-54 -6M34 10L46 -8${LEGS}` })
    + `<g transform="translate(44 141)"><rect x="-23" y="-10" width="46" height="17" rx="8" fill="${C.ink}"/></g><g transform="translate(276 141)"><rect x="-23" y="-10" width="46" height="17" rx="8" fill="${C.ink}"/></g>`,
  // I'm over the moon — "Ayın üzerindeyim"
  e24: star(44, 72, 1.3) + star(286, 86, 1.1) + star(262, 196, 1.3) + star(54, 184, .9)
    + `<path d="M206 118A66 66 0 1 0 222 204A56 56 0 0 1 206 118Z" fill="${C.sun}"/><circle cx="122" cy="168" r="8" fill="${C.sunDark}"/><circle cx="146" cy="204" r="6" fill="${C.sunDark}"/><circle cx="134" cy="136" r="5" fill="${C.sunDark}"/>`
    + `<path d="M56 134Q66 62 124 46" fill="none" stroke="#fff" stroke-width="6" stroke-linecap="round" stroke-dasharray="1 15"/>`
    + pea(176, 58, 40, "grin", { tilt: 10, limbs: "M-34 8L-60 -16M34 8L60 -16M-16 34L-36 50M16 34L38 46" }),
  // I'm a bit under the weather — "Biraz havanın altındayım"
  e25: shadow(160, 220, 74) + drop(96, 122, 1) + drop(228, 118, 1) + drop(80, 168, 1) + drop(244, 170, 1) + drop(112, 206, .8) + drop(214, 210, .8)
    + pea(160, 170, 44, "sad", { limbs: "M-36 14L-52 30M36 14L52 30" }) + `<g transform="translate(170 188) rotate(-24)"><rect x="0" y="-5" width="48" height="10" rx="5" fill="#fff"/><rect x="4" y="-2" width="30" height="4" rx="2" fill="${C.red}"/></g>`
    + cloud(160, 58, 1.45, C.greyDark) + `<path d="M184 88L168 112H182L172 134L200 104H186L196 88Z" fill="${C.sun}"/>`,
  // I'm fed up with it — "Onunla yukarı beslendim"
  e26: shadow(160, 218, 84) + pea(160, 142, 58, "angry", { limbs: LEGS }) + spoon(66, 120, 74) + spoon(254, 120, -74, C.red) + spoon(92, 46, 138, C.sun) + spoon(228, 46, -138, C.pink)
    + `<circle cx="160" cy="58" r="0"/>` + line("M138 50Q130 38 138 28Q146 18 138 8M182 50Q190 38 182 28Q174 18 182 8", 6, C.white),
  // My mouth is watering — "Ağzım sulanıyor (çiçek gibi)"
  e29: shadow(134, 216, 80) + pea(126, 146, 58, "open", { limbs: LEGS })
    + `<g transform="translate(262 96) rotate(-22)"><path d="M-28 -22H30V26Q30 32 24 32H-22Q-28 32 -28 26Z" fill="${C.blue}"/><path d="M30 -12Q60 -10 54 14Q48 26 30 20" fill="none" stroke="${C.blueDark}" stroke-width="8"/><path d="M-26 14L-66 -14L-60 -22L-26 -4Z" fill="${C.blueDark}"/><path d="M-56 -30L-76 -6L-66 -2L-50 -22Z" fill="${C.blueDark}"/></g>`
    + drop(190, 124, .9) + drop(178, 142, .8) + drop(162, 154, .8) + drop(146, 164, .8) + drop(196, 146, .7)
    + `<g transform="translate(94 74)"><g fill="#fff"><circle cx="-11" cy="0" r="9"/><circle cx="11" cy="0" r="9"/><circle cx="0" cy="-11" r="9"/><circle cx="0" cy="11" r="9"/></g><circle r="7.500" fill="${C.sun}"/></g>`,
  // Hang in there! — "Orada asılı kal!"
  e30: `<path d="M0 46Q160 78 320 46" fill="none" stroke="${C.ink}" stroke-width="5"/>`
    + `<g transform="translate(66 56)"><path d="M-22 4H22L28 66Q0 76 -28 66Z" fill="${C.red}"/><path d="M-27 48Q0 58 27 48L28 58Q0 68 -28 58Z" fill="#fff"/></g><g transform="translate(262 54)"><path d="M-20 4H4V62Q4 72 18 74Q30 78 28 88H-10Q-20 88 -20 76Z" fill="${C.blue}"/><path d="M-20 16H4V26H-20Z" fill="#fff"/></g>`
    + `<g fill="${C.sun}"><rect x="46" y="44" width="9" height="24" rx="4"/><rect x="78" y="46" width="9" height="24" rx="4"/><rect x="244" y="46" width="9" height="24" rx="4"/><rect x="258" y="44" width="9" height="24" rx="4"/></g>`
    + pea(162, 152, 46, "strain", { limbs: "M-22 -32L-24 -78M22 -32L24 -78M-14 36L-22 62M14 36L20 62" })
    + `<circle cx="134" cy="63" r="8" fill="${C.leaf}"/><circle cx="190" cy="63" r="8" fill="${C.leaf}"/>`,
};
const FALLBACK = shadow(160, 214, 70) + pea(160, 140, 54, "flat", { limbs: `M-34 14L-50 28M30 22L16 26${LEGS}` })
  + bubble(206, 26, 76, 62, line("M28 24Q28 14 38 14Q50 15 47 26Q45 32 38 34V38", 7, C.blue) + `<circle cx="38" cy="49" r="4.500" fill="${C.blue}"/>`);

const TWIN_POD = `<path d="M22 122C70 44 310 44 358 122C310 150 70 150 22 122Z" fill="${C.leafDark}"/>`
  + pea(134, 108, 56, "grin") + pea(246, 108, 56, "grin")
  + `<path d="M22 122C60 226 320 226 358 122C312 158 68 158 22 122Z" fill="${C.leaf}"/><path d="M60 158C120 204 260 204 320 158" fill="none" stroke="#fff" stroke-width="6" stroke-linecap="round" opacity=".28"/>`
  + `<path d="M24 122Q6 112 8 92" fill="none" stroke="${C.leaf}" stroke-width="10" stroke-linecap="round"/><path d="M356 122Q372 122 374 134" fill="none" stroke="${C.leaf}" stroke-width="8" stroke-linecap="round"/>`;
Object.assign(PICTURES, morePictures({ C, line, pea, appleHalf, LEGS, FACES, cloud, star, shadow, clockFace, sunShape, cat, twinPod: TWIN_POD }));

/** İfadenin kelimesi kelimesine çizimi. */
export const picture = (id) => svg("0 0 320 240", PICTURES[id] || FALLBACK, "art");

const CAST = faces({ C, line, FACES });
/** Hikâye kahramanının yüzü (mia, defne, ege, lily, nine, kaya). */
export const avatar = (who) => svg("0 0 100 100", CAST[who] || CAST.mia, "avatar");

// --- Giriş ve ana menü sahneleri ----------------------------------------------
export const podPair = () => svg("0 0 380 240", TWIN_POD, "art");

export const applePair = () => svg("0 0 380 240",
  appleHalf(118, 126, 1.42, "grin", { tilt: -7 }) + appleHalf(262, 126, 1.42, "grin", { tilt: 7 }), "art");

const POD_X = [46, 82, 118, 154, 190];
/** Yatay bezelye kabuğu: states = her ifade için 0 (boş), 1 (yarım), 2 (tamam). */
function podShape(states, dy = 0) {
  return `<g transform="translate(0 ${dy})"><path d="M6 32C34 2 202 2 230 32C202 62 34 62 6 32Z" fill="${C.leaf}"/><path d="M8 32Q-2 26 0 14" fill="none" stroke="${C.leaf}" stroke-width="6" stroke-linecap="round"/>`
    + states.map((s, i) => {
      const x = POD_X[i];
      if (s === 2) return pea(x, 32, 16, "happy").replace(/<path d="M0 -38.*?Z"[^>]*\/>/, "");
      if (s === 1) return `<circle cx="${x}" cy="32" r="16" fill="${C.leafDark}"/><path d="M${x - 16} 32A16 16 0 0 0 ${x + 16} 32Z" fill="${C.pea}"/>`;
      return `<circle cx="${x}" cy="32" r="14" fill="${C.leafDark}"/>`;
    }).join("") + `</g>`;
}
export const pod = (states) => svg("-4 0 240 64", podShape(states), "pod");
/** Tek bezelye (0 boş, 1 yarım, 2 dolu). ring: kabuk dışında boş bezelye halka olarak çizilir. */
export const peaState = (s, ring = true) => svg("-44 -44 88 88", s === 2
  ? `<circle r="40" fill="${C.pea}"/><path d="M34 -21A40 40 0 0 1 -14 37.5A54 54 0 0 0 34 -21Z" fill="${C.peaDark}" opacity=".6"/>${FACES.happy}`
  : s === 1 ? `<circle r="38" fill="${C.leafDark}"/><path d="M-38 0A38 38 0 0 0 38 0Z" fill="${C.pea}"/>`
    : ring ? `<circle r="33" fill="none" stroke="${C.ink}" stroke-width="9" stroke-dasharray="21 13.560"/>` : `<circle r="34" fill="${C.leafDark}"/>`, "pea-state");
/** Dikey kabuğun arka planı (içine 5 bezelye dizilir). */
export const podShell = () => {
  const el = svg("0 0 64 380", `<path d="M32 2C62 34 64 70 64 190C64 310 62 346 32 378C2 346 0 310 0 190C0 70 2 34 32 2Z" fill="${C.leaf}"/>`, "pod-shell");
  el.setAttribute("preserveAspectRatio", "none");
  return el;
};

const card = (x, y, rot, fill, inner = "") =>
  `<g transform="translate(${x} ${y}) rotate(${rot})"><rect x="-62" y="-84" width="124" height="168" rx="20" fill="${fill}"/>${inner}</g>`;
const qMark = (s = 1, color = C.ink) => `<g transform="scale(${s})">${line("M-14 -16Q-14 -32 2 -32Q20 -30 16 -13Q13 -4 1 -1V8", 10, color)}<circle cx="1" cy="26" r="6.500" fill="${color}"/></g>`;

const SCENES = {
  welcome: () => shadow(260, 392, 190)
    + appleHalf(384, 272, 1.55, "happy", { tilt: 5, limbs: "M-50 8L-76 26M48 8L78 -26M-16 48V72H-24M16 48V72H24" })
    + pea(182, 250, 98, "grin", { limbs: `M-36 12L-60 -18M36 10L56 26${LEGS}` }),
  learn: () => shadow(260, 394, 180) + card(150, 190, -16, "#9ad8ff", qMark(1.5)) + card(372, 190, 15, C.pink, qMark(1.5)) + card(262, 168, -1, "#fff", qMark(1.9, C.blue))
    + pea(262, 294, 74, "wow", { limbs: `M-36 4L-60 -24M36 4L60 -24${LEGS}` }),
  progress: (rows) => `<g transform="translate(40 56) scale(.97)">${rows.map((r, i) => `<g transform="translate(${i % 2 ? 236 : 0} ${Math.floor(i / 2) * 66})">${podShape(r)}</g>`).join("")}</g>`,
  test: () => shadow(270, 394, 190) + `<g transform="rotate(-4 300 200)"><rect x="196" y="44" width="236" height="320" rx="22" fill="#fff"/>`
    + [100, 166, 232, 298].map((y, i) => `<rect x="226" y="${y - 15}" width="32" height="32" rx="9" fill="none" stroke="${C.blue}" stroke-width="6"/>${line(`M278 ${y}H${[398, 370, 390, 350][i]}`, 11, "#d9e2ff")}`).join("")
    + line("M233 99L241 109L262 82M233 165L241 175L262 148", 8, C.leaf) + `</g>`
    + pea(142, 270, 84, "flat", { limbs: `M-34 14L-52 30M36 6L66 -8${LEGS}` })
    + `<g transform="translate(288 246) rotate(38)"><rect x="-13" y="-120" width="26" height="126" fill="${C.sun}"/><rect x="-13" y="-120" width="9" height="126" fill="${C.sunDark}"/><rect x="-13" y="-138" width="26" height="22" rx="8" fill="${C.pink}"/><path d="M-13 6H13L0 34Z" fill="${C.cream}"/><path d="M-5 23H5L0 34Z" fill="${C.ink}"/></g>`,
  survey: () => shadow(260, 330, 226) + ["angry", "sad", "flat", "happy", "grin"].map((f, i) => pea(68 + i * 97, 262 - i * 26 + (i === 4 ? -8 : 0), 44 + i * 5, f)).join("")
    + line("M34 356H486", 10, "#fff") + [68, 165, 262, 359, 456].map((x) => `<circle cx="${x}" cy="356" r="13" fill="#fff"/>`).join("") + `<circle cx="456" cy="356" r="21" fill="${C.sun}" stroke="#fff" stroke-width="7"/>`,
};
export const scene = (name, arg) => svg("0 0 520 420", (SCENES[name] || SCENES.welcome)(arg), "art");

export const cheer = () => svg("0 0 220 180", pea(110, 96, 50, "grin", { limbs: `M-34 6L-62 -26M34 6L62 -26${LEGS}` }), "art");
export const thinking = () => svg("0 0 320 240", FALLBACK, "art");

// --- Simgeler (24x24, yazı rengini alır) ---------------------------------------
const ICONS = {
  learn: `<path d="M4 3h16a3 3 0 0 1 3 3v9a3 3 0 0 1-3 3h-7l-6 5v-5H4a3 3 0 0 1-3-3V6a3 3 0 0 1 3-3Z" fill="currentColor"/>`,
  progress: `<path d="M1 12C5 3 19 3 23 12C19 21 5 21 1 12Z" fill="currentColor"/><g fill="var(--icon-hole)"><circle cx="7.200" cy="12" r="2.300"/><circle cx="12" cy="12" r="2.600"/><circle cx="16.800" cy="12" r="2.300"/></g>`,
  test: `<path d="M16.500 2.200a2.600 2.600 0 0 1 3.700 0l1.600 1.600a2.600 2.600 0 0 1 0 3.700L9 20.300 2 22l1.700-7Z" fill="currentColor"/>`,
  survey: `<path d="M12 1.800l3.100 6.500 7.100.9-5.200 4.900 1.300 7.100L12 17.800l-6.300 3.400L7 14.100 1.800 9.200l7.100-.9Z" fill="currentColor" stroke="currentColor" stroke-width="1.500" stroke-linejoin="round"/>`,
  sound: `<path d="M3 9h4l6-5v16l-6-5H3Z" fill="currentColor"/><path d="M16.500 8.500q3 3.500 0 7M19.500 5.500q5.500 6.500 0 13" fill="none" stroke="currentColor" stroke-width="2.200" stroke-linecap="round"/>`,
  back: `<path d="M14.500 5L7.500 12L14.500 19" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>`,
  yes: `<path d="M4.500 12.500L10 18L20 7" fill="none" stroke="currentColor" stroke-width="3.400" stroke-linecap="round" stroke-linejoin="round"/>`,
  no: `<path d="M6 6L18 18M18 6L6 18" fill="none" stroke="currentColor" stroke-width="3.400" stroke-linecap="round"/>`,
};
export const icon = (name) => svg("0 0 24 24", ICONS[name] || "", "icon");
