// art-more.js — ek ifadelerin (x01–x30) çizimleri ve hikâye kahramanlarının yüzleri.
// Çizim araçları (bezelye, bulut, gölge...) art.js'ten gelir. Kural aynı: resim, komik olan kelimesi kelimesine anlamı gösterir.

export function morePictures({ C, line, pea, appleHalf, LEGS, FACES, cloud, star, shadow, clockFace, sunShape, cat, twinPod }) {
  const g = (x, y, inner, rot = 0, s = 1) => `<g transform="translate(${x} ${y}) rotate(${rot}) scale(${s})">${inner}</g>`;
  const heart = "M0 -18C-14 -48 -58 -36 -50 -2C-45 20 -18 36 0 52C18 36 45 20 50 -2C58 -36 14 -48 0 -18Z";
  const ear = (x, y, rot, s = 1) => g(x, y, `<path d="M0 22C-6 6 -20 2 -20 -16C-20 -36 14 -40 20 -20C24 -4 10 2 10 14C10 28 2 32 0 22Z" fill="${C.cream}"/>${line("M-9 -14C-8 -26 8 -26 9 -16C9 -8 0 -8 0 2", 4, "#e2b878")}`, rot, s);
  const butterfly = (x, y, rot, a, b, s = 1) => g(x, y, `<path d="M0 0C-8 -22 -30 -22 -28 -6C-28 4 -14 6 0 0ZM0 0C8 -22 30 -22 28 -6C28 4 14 6 0 0Z" fill="${a}"/><path d="M0 0C-18 2 -22 18 -12 20C-4 20 0 10 0 0ZM0 0C18 2 22 18 12 20C4 20 0 10 0 0Z" fill="${b}"/>${line("M0 -8V13M0 -8L-6 -18M0 -8L6 -18", 3.5)}`, rot, s);
  const wing = (x, y, flip = 1, s = 1) => g(x, y, `<path transform="scale(${flip} 1)" d="M0 10C10 -34 52 -46 84 -40C82 -28 74 -22 66 -20C70 -8 58 0 50 0C50 12 34 18 26 14C18 24 2 24 0 10Z" fill="#fff"/><path transform="scale(${flip} 1)" d="M20 -8Q40 -18 66 -20M18 4Q34 -2 50 0" fill="none" stroke="${C.grey}" stroke-width="4" stroke-linecap="round"/>`, 0, s);
  const bean = (x, y, rot, fill = C.brown) => g(x, y, `<path d="M-12 2C-14 -12 4 -14 10 -6C18 4 10 12 2 8C-4 6 -10 12 -12 2Z" fill="${fill}"/><path d="M-6 -3Q0 -8 5 -4" fill="none" stroke="#fff" stroke-width="2.500" stroke-linecap="round" opacity=".6"/>`, rot);
  const bush = (x, y, s) => g(x, y, `<g fill="${C.leaf}"><circle cx="-46" cy="6" r="36"/><circle cx="-10" cy="-24" r="44"/><circle cx="38" cy="-8" r="40"/><circle cx="58" cy="20" r="26"/><rect x="-80" y="2" width="162" height="44" rx="22"/></g><g fill="${C.leafDark}"><circle cx="-34" cy="14" r="7"/><circle cx="4" cy="-22" r="7"/><circle cx="34" cy="16" r="7"/><circle cx="46" cy="-18" r="6"/></g><g fill="${C.redDark}"><circle cx="-54" cy="-6" r="5"/><circle cx="-14" cy="-46" r="5"/><circle cx="12" cy="8" r="5"/><circle cx="62" cy="4" r="5"/></g>`, 0, s);
  const horse = `<path d="M-52 -8Q-78 0 -72 34" fill="none" stroke="${C.brownDark}" stroke-width="12" stroke-linecap="round"/>${line("M-34 16V52M-14 20V52M18 20V52M38 14V52", 13, C.brown)}${line("M-34 50V54M-14 50V54M18 50V54M38 50V54", 13, C.ink)}<ellipse rx="54" ry="30" fill="${C.brown}"/><path d="M24 -6L46 -62L72 -50L58 6Z" fill="${C.brown}"/><path d="M44 -70Q34 -80 40 -86L52 -76Z" fill="${C.brown}"/><path d="M50 -74C70 -84 88 -56 100 -44Q104 -28 88 -28Q66 -30 52 -46Z" fill="${C.brown}"/><path d="M84 -52Q104 -46 101 -36Q98 -27 86 -28Q76 -34 84 -52Z" fill="${C.cream}"/><circle cx="68" cy="-58" r="4.500" fill="${C.ink}"/><path d="M46 -78Q26 -56 30 -14" fill="none" stroke="${C.brownDark}" stroke-width="11" stroke-linecap="round"/>`;

  return {
    // --- Bölüm 5 (sarı zemin) ---
    // I could eat a horse — "Bir at yiyebilirim"
    x01: shadow(166, 222, 126) + `<ellipse cx="206" cy="204" rx="104" ry="19" fill="#fff"/><ellipse cx="206" cy="201" rx="76" ry="11" fill="#e6ecff"/>` + g(196, 142, horse, 0, .98)
      + pea(62, 150, 42, "grin", { limbs: `M-34 14L-46 30M34 8L50 -14${LEGS}`, front: `<path d="M-26 26Q0 40 26 26L18 52Q0 60 -18 52Z" fill="#fff"/><path d="M-10 38H10M-8 46H8" stroke="${C.red}" stroke-width="4" stroke-linecap="round"/>` })
      + g(116, 116, line("M0 34V-8M-9 -30V-16Q-9 -8 0 -8Q9 -8 9 -16V-30M0 -30V-8", 5.5, C.greyDark), 14),
    // I have a sweet tooth — "Tatlı bir dişim var"
    x02: shadow(178, 220, 100) + g(196, 118, `<path d="M-58 -30C-62 -76 -22 -72 0 -58C22 -72 62 -76 58 -30C56 6 44 30 40 78C38 98 20 98 18 78C16 54 10 44 0 44C-10 44 -16 54 -18 78C-20 98 -38 98 -40 78C-44 30 -56 6 -58 -30Z" fill="#fff"/><path d="M-59 -34C-62 -76 -22 -72 0 -58C22 -72 62 -76 59 -34C52 -18 42 -18 38 -30C30 -14 18 -14 14 -28C4 -8 -10 -10 -14 -26C-20 -12 -34 -12 -38 -28C-44 -18 -54 -20 -59 -34Z" fill="${C.pink}"/>${[[-42, -48, C.blue, 20], [-24, -40, C.leaf, 70], [-4, -44, C.red, 10], [18, -48, C.blue, -40], [38, -46, C.leaf, 30], [48, -32, C.red, 80]].map(([x, y, f, r]) => `<rect x="-7" y="-2.500" width="14" height="5" rx="2.500" fill="${f}" transform="translate(${x} ${y}) rotate(${r})"/>`).join("")}<circle cx="2" cy="-72" r="13" fill="${C.red}"/>${line("M4 -84Q8 -98 20 -100", 4, C.leaf)}<g transform="translate(0 12)">${FACES.grin}</g>`)
      + pea(70, 156, 38, "wow", { limbs: `M-34 14L-50 28M34 6L62 -10${LEGS}` }),
    // It's not my cup of tea — "Benim bir fincan çayım değil"
    x03: shadow(170, 220, 118) + line("M196 58Q186 44 196 30M224 54Q214 38 224 22M252 58Q242 44 252 30", 6, C.white)
      + `<path d="M152 82H286V130Q286 188 240 190H198Q152 188 152 130Z" fill="#fff"/><path d="M286 98Q318 96 314 130Q308 160 276 158" fill="none" stroke="#fff" stroke-width="14"/><ellipse cx="219" cy="84" rx="67" ry="13" fill="${C.brown}"/><ellipse cx="219" cy="204" rx="86" ry="12" fill="#e6ecff"/>` + g(219, 140, appleHalf(0, 0, .56, "happy"))
      + pea(74, 146, 46, "flat", { limbs: `M-34 14L-50 30M34 4L52 -14${LEGS}` }) + line("M122 108L136 122M136 108L122 122", 6, C.redDark),
    // It costs an arm and a leg — "Bir kola ve bir bacağa mal oluyor"
    x04: shadow(170, 222, 110) + g(206, 116, `<path d="M-84 0L-52 -66H78Q90 -66 90 -54V54Q90 66 78 66H-52Z" fill="#fff"/><circle cx="-52" cy="0" r="10" fill="${C.ink}"/>${line("M-52 0Q-80 -24 -74 -66", 5, C.ink)}`
      + g(-8, 0, `<path d="M-10 42V-4Q-24 -10 -22 -28L-18 -42M-10 -4" fill="none" stroke="#f0b98a" stroke-width="17" stroke-linecap="round" stroke-linejoin="round"/><circle cx="-16" cy="-42" r="12" fill="#f0b98a"/><rect x="-22" y="20" width="24" height="30" rx="6" fill="${C.blue}"/>`) + `${line("M24 -10V14M12 2H36", 7, C.ink)}`
      + g(60, 0, `${line("M-4 -40V22", 19, "#f0b98a")}<path d="M-14 8H6V30H20Q28 32 28 44H-14Z" fill="${C.red}"/>`))
      + pea(74, 152, 42, "wow", { limbs: `M-34 10L-54 -10M34 10L50 -8${LEGS}` }),
    // It's on me — "O benim üstümde"
    x05: shadow(160, 222, 84) + pea(160, 172, 44, "strain", { limbs: "M-34 -8L-58 -40M34 -8L58 -40M-14 34V48H-20M14 34V48H20" })
      + `<rect x="58" y="110" width="204" height="13" rx="6.500" fill="${C.blue}"/>` + g(104, 78, `<path d="M-32 30L0 -40L32 30Z" fill="${C.orange}"/><path d="M-26 20L0 -36L26 20Z" fill="#ffe08a"/><circle cx="-6" cy="8" r="6" fill="${C.red}"/><circle cx="8" cy="-4" r="6" fill="${C.red}"/><circle cx="0" cy="-20" r="5" fill="${C.red}"/>`)
      + g(170, 78, `<path d="M-20 -24H20L14 32H-14Z" fill="#fff"/><path d="M-18 -8H18L14 32H-14Z" fill="${C.brown}"/>${line("M4 -24L12 -50", 5, C.red)}`) + g(226, 84, `<path d="M-26 0H26L20 26H-20Z" fill="${C.pink}"/><circle cx="-12" cy="-8" r="15" fill="${C.cream}"/><circle cx="12" cy="-8" r="15" fill="${C.brown}"/><circle cx="0" cy="-26" r="14" fill="#fff"/><circle cx="2" cy="-42" r="6" fill="${C.red}"/>`),

    // --- Bölüm 6 (mavi zemin) ---
    // My lips are sealed — "Dudaklarım mühürlü"
    x06: shadow(160, 224, 88) + pea(160, 130, 80, "flat", { front: `<path d="M-14 6H14V20H-14Z" fill="${C.pea}"/>` })
      + g(160, 158, `<path d="M-46 0Q-24 -22 0 -12Q24 -22 46 0Q24 26 0 24Q-24 26 -46 0Z" fill="${C.red}"/>${line("M-40 0Q0 8 40 0", 4, C.redDark)}<g fill="${C.sun}" transform="rotate(-10)"><circle r="21"/><circle cx="-17" cy="9" r="8"/><circle cx="16" cy="12" r="9"/><circle cx="14" cy="-14" r="8"/><circle cx="-12" cy="-16" r="8"/></g><circle r="14" fill="${C.sunDark}"/><path transform="scale(.17)" d="${heart}" fill="#fff"/>`),
    // Spill the beans — "Fasulyeleri dök"
    x07: shadow(170, 222, 122) + g(206, 84, `<path d="M-44 -34H44V34H-44Z" fill="${C.greyDark}"/><path d="M-30 -34H30V34H-30Z" fill="${C.red}"/><ellipse cx="44" cy="0" rx="12" ry="34" fill="#aab4d4"/><ellipse cx="-44" cy="0" rx="12" ry="34" fill="${C.ink}"/><circle r="19" fill="#fff"/>`, -32)
      + [[166, 128, 20], [150, 150, 80], [176, 156, -30], [154, 178, 10], [184, 184, 60], [140, 200, -20], [170, 206, 30], [202, 208, 0], [232, 210, 70], [118, 210, 40], [196, 164, 100]].map(([x, y, r], i) => bean(x, y, r, i % 3 ? C.brown : C.redDark)).join("")
      + pea(70, 144, 42, "wow", { limbs: `M-34 10L-54 -8M34 10L54 -8${LEGS}` }),
    // I'm all ears — "Tamamen kulağım"
    x08: shadow(160, 224, 80) + ear(78, 104, -62, 1.15) + ear(244, 104, 62, 1.15) + ear(108, 52, -28, 1.05) + ear(214, 52, 28, 1.05) + ear(92, 168, -110, 1) + ear(230, 168, 110, 1) + ear(160, 32, 0, 1)
      + pea(160, 128, 62, "grin", { limbs: LEGS }) + ear(160, 200, 180, .72),
    // Cat got your tongue? — "Dilini kedi mi aldı?"
    x09: shadow(166, 220, 126) + pea(84, 128, 60, "wow", { limbs: `M-34 14L-46 32M32 20L48 34${LEGS}` })
      + `<path d="M84 150Q150 190 206 150" fill="none" stroke="${C.red}" stroke-width="22" stroke-linecap="round"/><path d="M98 158Q150 178 194 154" fill="none" stroke="${C.redDark}" stroke-width="4" stroke-linecap="round" opacity=".6"/>`
      + `<path d="M286 188Q316 170 300 136" fill="none" stroke="${C.orange}" stroke-width="13" stroke-linecap="round"/><path d="M212 206Q206 152 250 150Q294 152 288 206Z" fill="${C.orange}"/>` + g(248, 108, cat(0, 0, 0), 0, 1.55) + line("M228 172L208 152M240 184L216 160", 14, C.orange),
    // Keep an eye on my bag — "Çantamın üstünde bir göz tut"
    x10: shadow(178, 222, 104) + `<path d="M168 130Q168 98 204 98Q240 98 240 130" fill="none" stroke="${C.redDark}" stroke-width="11"/><path d="M130 128H278L290 204Q290 214 280 214H128Q118 214 118 204Z" fill="${C.red}"/><rect x="118" y="150" width="172" height="14" fill="${C.redDark}"/><rect x="192" y="142" width="24" height="30" rx="7" fill="${C.sun}"/>`
      + g(204, 74, `<path d="M-60 0Q-32 -44 0 -44Q32 -44 60 0Q32 44 0 44Q-32 44 -60 0Z" fill="#fff"/><g class="look"><circle r="28" fill="${C.leaf}"/><circle r="15" fill="${C.ink}"/><circle cx="7" cy="-8" r="5.500" fill="#fff"/></g>${line("M-48 -26L-60 -38M-24 -42L-30 -58M0 -46V-62M24 -42L30 -58M48 -26L60 -38", 6)}`)
      + pea(62, 160, 38, "happy", { limbs: `M-34 14L-50 28M34 6L54 -8${LEGS}` }),

    // --- Bölüm 7 (mercan zemin) ---
    // I have butterflies in my stomach — "Karnımda kelebekler var"
    x11: shadow(160, 226, 90) + pea(160, 122, 88, "flat", { front: `<path d="M-14 8H14V18H-14Z" fill="${C.pea}"/>` })
      + g(160, 92, `<g transform="scale(1.1)">${line("M-10 12Q-5 7 0 12Q5 17 10 12", 4)}</g>`) + `<ellipse cx="160" cy="162" rx="52" ry="38" fill="#eaffd0"/><ellipse cx="160" cy="162" rx="52" ry="38" fill="none" stroke="${C.leaf}" stroke-width="5" stroke-dasharray="1 11" stroke-linecap="round"/>`
      + butterfly(140, 160, -18, C.blue, "#7fa0ff", .8) + butterfly(182, 150, 20, C.sun, C.orange, .7) + butterfly(168, 182, 6, C.pink, "#ff6f9b", .6) + butterfly(272, 62, 24, C.blue, "#7fa0ff", .8) + butterfly(48, 74, -24, C.sun, C.orange, .75),
    // By heart — "Kalpten biliyorum"
    x12: shadow(160, 222, 96) + g(190, 112, `<path d="${heart}" fill="#fff" transform="scale(1.42)"/><path d="${heart}" fill="${C.redDark}" transform="scale(1.24)"/>${line("M-34 -14H-8M8 -14H34M-34 4H-6M8 4H30M-22 22H-6M6 22H18", 7, "#fff")}${line("M0 -18V52", 4, "#8f1d16")}`)
      + pea(84, 152, 44, "calm", { limbs: `M-34 14L-50 28M32 0L62 -10M30 18L58 14${LEGS}` }) + star(284, 52, 1.2) + star(114, 44, 1),
    // Cold feet — "Soğuk ayaklar"
    x13: shadow(160, 224, 112) + pea(160, 84, 50, "strain", { limbs: "M-36 8L-52 -4L-40 -14M36 8L52 -4L40 -14M-16 34V76M16 34V76" })
      + `<path d="M76 148L112 132H222L250 148V214H76Z" fill="${C.ice}" opacity=".93"/><path d="M76 148H224L250 148V214H76Z" fill="${C.iceDark}" opacity=".45"/>` + g(134, 186, `<path d="M-12 -26H12V0H12Q12 16 -4 16H-26Q-34 4 -12 -4Z" fill="${C.leaf}"/>`) + g(190, 186, `<path d="M12 -26H-12V0H-12Q-12 16 4 16H26Q34 4 12 -4Z" fill="${C.leaf}"/>`)
      + line("M92 162V200M236 160V190M108 146H140", 6, C.white) + line("M88 62L74 54M86 84H70M232 62L246 54M234 84H250", 5, C.white),
    // Break a leg — "Bir bacak kır"
    x14: `<path d="M0 0H320V26Q300 44 280 26Q260 44 240 26Q220 44 200 26Q180 44 160 26Q140 44 120 26Q100 44 80 26Q60 44 40 26Q20 44 0 26Z" fill="${C.redDark}"/><path d="M0 0H34Q44 110 6 226H0ZM320 0H286Q276 110 314 226H320Z" fill="${C.redDark}"/>` + shadow(162, 222, 92)
      + pea(160, 118, 52, "oops", { limbs: "M-36 12L-54 30M36 12L52 20M-14 34V72H-22" }) + g(178, 186, `<rect x="-15" y="-26" width="30" height="50" rx="12" fill="#fff"/><path d="M-15 12H22Q32 14 30 28H-15Z" fill="#fff"/>${line("M-9 -14L9 -8M-9 -2L9 4", 4, C.grey)}<path transform="translate(2 16) scale(.14)" d="${heart}" fill="${C.red}"/>`)
      + line("M232 128L240 216M218 130H248M224 170H248", 8, C.brown),
    // You stole the show — "Gösteriyi çaldın"
    x15: shadow(160, 224, 92) + pea(160, 172, 46, "grin", { limbs: "M-34 -8L-60 -44M34 -8L60 -44M-14 34L-26 50M14 34L30 46", front: `<path d="M-37 -16Q0 -26 37 -16V2Q22 10 4 0H-4Q-22 10 -37 2Z" fill="${C.ink}"/><circle cx="-14" cy="-6" r="6" fill="#fff"/><circle cx="14" cy="-6" r="6" fill="#fff"/><circle cx="-12" cy="-6" r="3" fill="${C.ink}"/><circle cx="16" cy="-6" r="3" fill="${C.ink}"/>` })
      + `<rect x="64" y="14" width="192" height="106" rx="12" fill="${C.blue}"/><path d="M78 28H242V106H78Z" fill="#fff"/><path d="M78 28H118Q116 76 88 106H78ZM242 28H202Q204 76 232 106H242Z" fill="${C.redDark}"/><path d="M78 28H242V38Q230 48 218 38Q204 48 190 38Q176 48 160 38Q144 48 130 38Q116 48 102 38Q90 48 78 38Z" fill="${C.red}"/>` + star(160, 76, 2.1, C.sun) + `<rect x="58" y="112" width="204" height="13" rx="6" fill="${C.blueDark}"/>`,

    // --- Bölüm 8 (pembe zemin) ---
    // I'm a night owl — "Ben bir gece baykuşuyum"
    x16: star(48, 54, 1.3) + star(120, 34, .9) + star(286, 118, 1) + `<path d="M280 26A40 40 0 1 0 296 84A34 34 0 0 1 280 26Z" fill="${C.sun}"/><rect x="0" y="194" width="320" height="16" rx="8" fill="${C.brownDark}"/><path d="M286 194Q300 176 316 180Q310 196 286 198Z" fill="${C.leaf}"/>`
      + g(186, 126, `<path d="M-52 -46L-46 -78L-18 -62ZM52 -46L46 -78L18 -62Z" fill="${C.brown}"/><path d="M0 -70C46 -70 60 -30 58 14C56 52 32 70 0 70C-32 70 -56 52 -58 14C-60 -30 -46 -70 0 -70Z" fill="${C.brown}"/><path d="M0 0C28 0 36 22 34 40C30 60 14 66 0 66C-14 66 -30 60 -34 40C-36 22 -28 0 0 0Z" fill="${C.cream}"/>${line("M-14 24L-8 30L-2 24M2 24L8 30L14 24M-6 40L0 46L6 40", 4, C.brown)}<circle cx="-22" cy="-24" r="24" fill="#fff"/><circle cx="22" cy="-24" r="24" fill="#fff"/><g class="look"><circle cx="-20" cy="-24" r="12" fill="${C.ink}"/><circle cx="20" cy="-24" r="12" fill="${C.ink}"/><circle cx="-16" cy="-29" r="4" fill="#fff"/><circle cx="24" cy="-29" r="4" fill="#fff"/></g><path d="M-8 -10H8L0 6Z" fill="${C.sunDark}"/>${line("M-18 70V76M-10 70V76M10 70V76M18 70V76", 6, C.sunDark)}`)
      + pea(76, 160, 36, "grin", { limbs: "M34 4L54 -8M-34 10L-50 0" }),
    // The early bird catches the worm — "Erkenci kuş solucanı yakalar"
    x17: g(276, 168, sunShape(0, 0, 32)) + `<path d="M0 196Q80 178 160 196T320 196V240H0Z" fill="${C.leaf}"/>`
      + g(148, 108, `<path d="M-54 6L-96 -14L-90 14L-98 30L-52 26Z" fill="${C.blueDark}"/><ellipse rx="62" ry="48" fill="${C.blue}"/><path d="M-20 -4Q10 -10 22 12Q0 34 -34 20Z" fill="${C.blueDark}"/><circle cx="50" cy="-34" r="33" fill="${C.blue}"/><circle cx="58" cy="-40" r="9" fill="#fff"/><circle cx="60" cy="-40" r="5" fill="${C.ink}"/><path d="M80 -40L110 -26L80 -18Z" fill="${C.sun}"/>${line("M44 -66Q42 -80 52 -84M52 -66Q56 -78 66 -78", 5, C.blue)}${line("M-8 46V84M12 46V84M-16 88H0M4 88H20", 6, C.sunDark)}`)
      + `<path d="M252 84Q268 96 256 112Q242 126 256 140Q270 152 258 168" fill="none" stroke="${C.redDark}" stroke-width="13" stroke-linecap="round"/><circle cx="252" cy="86" r="2.500" fill="#fff"/>` + pea(46, 188, 28, "wow", { limbs: "M-32 10L-50 0M32 10L52 -4" }),
    // I slept like a log — "Bir kütük gibi uyudum"
    x18: shadow(160, 224, 126) + `<rect x="26" y="96" width="14" height="124" rx="7" fill="${C.blueDark}"/><rect x="280" y="140" width="14" height="80" rx="7" fill="${C.blueDark}"/><rect x="30" y="172" width="260" height="30" rx="10" fill="${C.blue}"/><rect x="42" y="132" width="84" height="44" rx="18" fill="#fff"/>`
      + `<rect x="72" y="106" width="196" height="66" rx="33" fill="${C.brown}"/><circle cx="106" cy="139" r="33" fill="${C.cream}"/><circle cx="106" cy="139" r="33" fill="none" stroke="${C.brownDark}" stroke-width="6"/><circle cx="106" cy="139" r="22" fill="none" stroke="#e2b878" stroke-width="3"/>${line("M238 118H254M226 156H248", 4, C.brownDark)}<path d="M150 98H268Q290 104 290 136V182H150Q138 140 150 98Z" fill="${C.redDark}"/><path d="M150 98Q138 140 150 182H168Q156 140 168 98Z" fill="#fff"/>`
      + g(106, 141, `<g transform="scale(.76)">${FACES.calm}</g>`) + line("M152 50H176L152 74H176M194 26H212L194 44H212M132 82H146L132 96H146", 6, C.ink),
    // In the nick of time — "Zamanın çentiğinde"
    x19: shadow(160, 224, 92) + clockFace(160, 128, 88) + `<path d="M160 128L196 38L262 82Z" fill="${C.ink}"/>` + pea(214, 80, 30, "strain", { limbs: "M-30 14L-46 24M30 10L46 -6M-12 34L-26 48M14 34L20 52" }) + line("M264 48L278 36M276 70L294 64M242 30L248 14", 6, C.white),
    // Better late than never — "Hiç olmamasından geç daha iyi"
    x20: shadow(166, 222, 128) + `<path d="M34 214Q30 196 60 194H230Q262 190 264 148Q264 128 282 126Q304 128 300 156Q294 214 236 216H44Q34 218 34 214Z" fill="${C.cream}"/>${line("M276 130L268 100M290 130L300 102", 6, C.cream)}<circle cx="268" cy="98" r="6" fill="${C.ink}"/><circle cx="300" cy="100" r="6" fill="${C.ink}"/>${line("M276 158Q284 166 292 158", 4)}<circle cx="282" cy="146" r="3.500" fill="${C.ink}"/>`
      + `<circle cx="146" cy="152" r="54" fill="${C.orange}"/><path d="M146 152m-36 0a36 36 0 1 1 36 36a24 24 0 1 1 12 -46a13 13 0 1 1 -14 14" fill="none" stroke="${C.brown}" stroke-width="8" stroke-linecap="round"/>`
      + pea(136, 66, 34, "grin", { limbs: "M-34 10L-52 22M34 8L58 0M-14 34L-30 48M14 34L30 48" }) + g(204, 54, `<rect x="-24" y="-18" width="48" height="40" rx="5" fill="${C.blue}"/><rect x="-5" y="-18" width="10" height="40" fill="${C.sun}"/><path d="M0 -20Q-20 -38 -20 -22Q-16 -16 0 -18Q16 -16 20 -22Q20 -38 0 -20Z" fill="${C.sun}"/>`),

    // --- Bölüm 9 (sarı zemin) ---
    // Beat around the bush — "Çalının etrafına vur"
    x21: shadow(170, 222, 126) + bush(190, 156, 1.16) + `<path d="M84 92Q170 8 276 86" fill="none" stroke="#fff" stroke-width="7" stroke-linecap="round" stroke-dasharray="1 16"/><path d="M286 98L262 90L282 70Z" fill="#fff"/>`
      + pea(64, 158, 40, "strain", { limbs: `M-34 14L-50 26M34 0L52 -20${LEGS}` }) + g(118, 128, `<rect x="-6" y="-58" width="12" height="76" rx="6" fill="${C.brown}"/>`, 48) + line("M150 80L142 66M168 74L168 58", 6, C.white),
    // I put my foot in my mouth — "Ayağımı ağzıma koydum"
    x22: shadow(150, 226, 100) + line("M126 196V216H112", 13, C.leaf) + pea(142, 118, 82, "open")
      + line("M192 180Q262 214 262 160Q258 128 206 146", 14, C.leaf) + g(168, 152, `<path d="M40 -18H18Q-4 -14 -20 -4Q-32 10 -16 18H40Z" fill="${C.blue}"/><path d="M-24 10H40V18H-16Q-24 18 -24 10Z" fill="#fff"/>`, -6),
    // A mountain out of a molehill — "Köstebek yuvasından dağ"
    x23: cloud(66, 52, .7) + `<path d="M104 214L206 34L312 214Z" fill="#7d86ad"/><path d="M206 34L312 214H236L214 128Z" fill="#646d98"/><path d="M206 34L240 92L222 84L208 100L192 82L172 94Z" fill="#fff"/><path d="M0 206H320V240H0Z" fill="${C.leaf}"/>`
      + g(78, 206, `<path d="M-48 4Q-36 -36 0 -36Q36 -36 48 4Z" fill="${C.brown}"/><ellipse cx="0" cy="-34" rx="22" ry="8" fill="${C.brownDark}"/><path d="M-20 -36Q-20 -72 0 -72Q20 -72 20 -36Z" fill="#5b5470"/><circle cx="-7" cy="-56" r="3" fill="#fff"/><circle cx="7" cy="-56" r="3" fill="#fff"/><ellipse cx="0" cy="-48" rx="6" ry="4.500" fill="${C.pink}"/><path d="M-26 -34L-14 -44M26 -34L14 -44" stroke="${C.pink}" stroke-width="7" stroke-linecap="round"/>`)
      + pea(170, 192, 30, "wow", { limbs: "M-32 8L-50 -10M32 8L50 -10M-12 34V50M12 34V50" }),
    // You're pulling my leg — "Bacağımı çekiyorsun"
    x24: shadow(160, 222, 134) + pea(84, 112, 48, "wow", { limbs: "M-34 6L-56 -14M34 6L52 -18M-14 34V84H-22" }) + line("M100 152Q130 178 208 164", 9, C.leaf) + g(214, 160, `<path d="M-8 -20Q14 -22 14 -4V14H-12Z" fill="${C.blue}"/>`, -14)
      + appleHalf(262, 130, .86, "grin", { limbs: "M-48 14L-60 30M-46 26L-58 40M-16 48L-30 82M18 48L34 80" }) + line("M132 116L146 108M134 136L150 134", 5, C.white),
    // When pigs fly — "Domuzlar uçunca"
    x25: cloud(54, 116, .66) + cloud(268, 172, .74) + wing(142, 88, -1, 1.02) + g(170, 114, `<path d="M-60 10Q-78 6 -74 -8Q-66 -18 -62 -6" fill="none" stroke="#ff7ba5" stroke-width="6" stroke-linecap="round"/>${line("M-34 34L-44 54M-10 40L-16 60M20 40L24 60M40 32L52 50", 13, "#ff7ba5")}<ellipse rx="62" ry="44" fill="${C.pink}"/><path d="M28 -44L30 -70L52 -52ZM64 -44L76 -64L84 -42Z" fill="#ff7ba5"/><circle cx="56" cy="-18" r="36" fill="${C.pink}"/><ellipse cx="72" cy="-10" rx="17" ry="13" fill="#ff7ba5"/><circle cx="66" cy="-10" r="3.500" fill="${C.ink}"/><circle cx="78" cy="-10" r="3.500" fill="${C.ink}"/><circle cx="48" cy="-28" r="4.500" fill="${C.ink}"/><circle cx="74" cy="-30" r="4.500" fill="${C.ink}"/>${line("M58 8Q68 14 76 8", 4)}`)
      + wing(166, 84, -1, 1.1) + pea(56, 194, 30, "wow", { limbs: "M-32 8L-48 -10M32 8L48 -12M-12 34V50M12 34V50" }),

    // --- Bölüm 10 (mavi zemin) ---
    // Time flies — "Zaman uçar"
    x26: cloud(56, 178, .72) + cloud(276, 48, .64) + wing(210, 100, 1, 1.18) + wing(110, 100, -1, 1.18) + clockFace(160, 118, 60) + g(160, 118, `<g transform="translate(0 4)">${cheeksOnly(C)}</g>`) + pea(262, 194, 30, "oops", { limbs: "M-32 4L-50 -14M32 4L48 -14M-12 34V48M12 34V48" }) + line("M66 128H44M74 146H58M66 110H50", 6, C.white),
    // Like two peas in a pod — "Bir kabuktaki iki bezelye"
    x27: g(0, 18, twinPod, 0, .842) + star(48, 44, 1.2) + star(276, 40, 1),
    // I've got your back — "Sırtın bende"
    x28: shadow(160, 222, 118) + pea(108, 138, 50, "happy", { limbs: `M-34 14L-54 6${LEGS}` }) + appleHalf(216, 140, .92, "angry", { limbs: "M48 10L68 0M-16 48V74H-24M16 48V74H24" })
      + g(276, 132, `<path d="M-26 -38Q0 -34 26 -44Q32 18 0 42Q-32 22 -26 -38Z" fill="${C.sun}"/><path d="M0 -36Q14 -38 26 -44Q32 18 0 42Z" fill="${C.sunDark}"/><path transform="translate(1 -4) scale(.24)" d="${heart}" fill="${C.redDark}"/>`) + line("M58 74L44 60M76 58L70 40", 6, C.white),
    // A blessing in disguise — "Kılık değiştirmiş nimet"
    x29: shadow(166, 222, 100) + g(186, 144, `<rect x="-68" y="-34" width="136" height="106" rx="12" fill="${C.red}"/><rect x="-76" y="-52" width="152" height="30" rx="9" fill="${C.redDark}"/><rect x="-13" y="-34" width="26" height="106" fill="${C.sun}"/><rect x="-13" y="-52" width="26" height="30" fill="${C.sunDark}"/><path d="M-54 -52Q-50 -98 0 -98Q50 -98 54 -52Z" fill="${C.ink}"/><rect x="-82" y="-58" width="164" height="12" rx="6" fill="${C.ink}"/><circle cx="-26" cy="0" r="21" fill="#fff"/><circle cx="26" cy="0" r="21" fill="#fff"/><g class="look"><circle cx="-24" cy="1" r="8" fill="${C.ink}"/><circle cx="28" cy="1" r="8" fill="${C.ink}"/></g><circle cx="-26" cy="0" r="21" fill="none" stroke="${C.ink}" stroke-width="7"/><circle cx="26" cy="0" r="21" fill="none" stroke="${C.ink}" stroke-width="7"/>${line("M-5 -2Q0 -6 5 -2", 6)}<path d="M0 26C-10 18 -40 26 -48 44C-34 50 -10 50 0 38C10 50 34 50 48 44C40 26 10 18 0 26Z" fill="${C.brownDark}"/>`)
      + pea(62, 162, 38, "flat", { limbs: `M-34 14L-50 28M30 14L20 26${LEGS}` }),
    // Keep in touch — "Dokunuşta kal"
    x30: shadow(66, 214, 54) + shadow(256, 214, 54) + pea(62, 136, 46, "happy", { limbs: `M-34 14L-50 26M36 0Q62 -34 82 -14${LEGS}` }) + pea(258, 136, 46, "happy", { limbs: `M34 14L50 26M-36 0Q-62 -34 -82 -14${LEGS}` })
      + star(160, 120, 1.7, C.sun) + line("M160 92V78M136 100L126 88M184 100L194 88M160 148V160", 6, C.white) + `<path d="M70 58Q160 6 250 58" fill="none" stroke="#fff" stroke-width="6" stroke-linecap="round" stroke-dasharray="1 15"/>`,
  };
}

const cheeksOnly = (C) => `<ellipse cx="-30" cy="18" rx="7" ry="4.500" fill="${C.pink}"/><ellipse cx="30" cy="18" rx="7" ry="4.500" fill="${C.pink}"/>`;

/** Hikâye kahramanlarının yüzleri (100x100). */
export function faces({ C, line, FACES }) {
  const head = (fill, shade, face, extra = "", top = "") => top + `<circle cx="50" cy="54" r="40" fill="${fill}"/><path d="M84 33A40 40 0 0 1 36 91.500A54 54 0 0 0 84 33Z" fill="${shade}" opacity=".55"/><g transform="translate(50 56)">${FACES[face]}</g>` + extra;
  const stem = `<path d="M50 16Q50 8 56 3" fill="none" stroke="${C.brown}" stroke-width="5" stroke-linecap="round"/><path d="M54 10Q66 -2 76 7Q66 18 54 10Z" fill="${C.leaf}"/>`;
  const sprout = `<path d="M50 16Q49 8 55 3" fill="none" stroke="${C.leaf}" stroke-width="5" stroke-linecap="round"/><path d="M53 6Q65 -5 73 5Q64 13 53 6Z" fill="${C.leaf}"/>`;
  const glasses = `<g fill="none" stroke="${C.ink}" stroke-width="4"><circle cx="37" cy="51" r="12"/><circle cx="63" cy="51" r="12"/><path d="M49 51H51"/></g>`;
  return {
    mia: head(C.pea, C.peaDark, "happy", "", sprout),
    defne: head(C.red, C.redDark, "happy", "", stem),
    ege: head(C.orange, "#d96a10", "grin", "", stem),
    lily: head("#d3f59a", C.pea, "happy", `<g transform="translate(74 24)"><g fill="#fff"><circle cx="-7" cy="0" r="7"/><circle cx="7" cy="0" r="7"/><circle cx="0" cy="-7" r="7"/><circle cx="0" cy="7" r="7"/></g><circle r="5.500" fill="${C.sun}"/></g>`, sprout),
    nine: head("#ffd95a", C.sunDark, "calm", `<path d="M8 58C4 8 96 8 92 58C84 26 16 26 8 58Z" fill="${C.pink}"/><g fill="#fff"><circle cx="24" cy="30" r="3.500"/><circle cx="42" cy="21" r="3.500"/><circle cx="61" cy="22" r="3.500"/><circle cx="78" cy="32" r="3.500"/></g>`),
    kaya: head("#a58bf0", "#6d4fd0", "happy", glasses, stem),
  };
}
