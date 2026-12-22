// grammar.js — sık yapılan dil bilgisi ve yazım hatalarını bulur, düzeltmesini önerir.
// İlke: emin değilsek susarız. Yanlış uyarı, kaçırılan hatadan daha zararlıdır.
// Bu yüzden özne-fiil kuralları yalnızca özne cümlecik başındaysa çalışır ("Does he go" gibi yapılar elenir).
// Saf modül: içerikten bağımsızdır, başka projelerde olduğu gibi kullanılabilir.

import { tokenize, capitalize } from "./text.js";
import { normalize } from "../core/normalize.js";

const set = (s) => new Set(s.split(/\s+/));
const map = (s) => new Map(s.trim().split(/\s+/).map((p) => p.split(":")).map(([a, b]) => [a, b.replace(/_/g, " ")]));

// ---------------------------------------------------------------------------
// Kelime listeleri
// ---------------------------------------------------------------------------
const BASE = set(`go come want need like love hate know think feel live work play eat drink write see watch look listen speak talk say tell ask give take
  make do have get buy sell help try use find keep run walk sleep wake study learn teach start stop open close wait call visit cook clean wash drive ride swim
  sing dance draw win lose forget remember understand believe hope wish enjoy prefer bring send meet leave stay sit stand smile laugh cry bark seem travel
  finish happen break fall turn invite carry pay wear agree`);
const IRREGULAR_PAST = map(`went:go gone:go saw:see seen:see came:come had:have made:make took:take taken:take got:get gave:give given:give knew:know known:know
  thought:think told:tell ate:eat eaten:eat bought:buy found:find forgot:forget forgotten:forget broke:break broken:break said:say felt:feel left:leave lost:lose
  met:meet won:win wrote:write written:write heard:hear slept:sleep spoke:speak spoken:speak did:do done:do drank:drink kept:keep brought:bring ran:run sat:sit
  stood:stand taught:teach understood:understand woke:wake wore:wear paid:pay sent:send sang:sing swam:swim drove:drive rode:ride fell:fall sold:sell began:begin`);

const isCy = (v) => /[^aeiou]y$/.test(v);
function sForm(v) {
  if (v === "have") return "has";
  if (/(?:ch|sh|s|x|z|o)$/.test(v)) return v + "es";
  return isCy(v) ? v.slice(0, -1) + "ies" : v + "s";
}
function ingForm(v) {
  if (/^(?:run|swim|sit|stop|win|get|forget)$/.test(v)) return v + v.slice(-1) + "ing";
  return (/[^eo]e$/.test(v) ? v.slice(0, -1) : v) + "ing";
}
function edForm(v) {
  if (/e$/.test(v)) return v + "d";
  if (isCy(v)) return v.slice(0, -1) + "ied";
  return v === "stop" ? "stopped" : v + "ed";
}
const S_TO_BASE = new Map([...BASE].map((v) => [sForm(v), v]));
const PAST_TO_BASE = new Map(IRREGULAR_PAST);
const irregularBases = new Set(IRREGULAR_PAST.values());
for (const v of BASE) if (!irregularBases.has(v)) PAST_TO_BASE.set(edForm(v), v);

/** "buyed" → "bought": düzensiz fiile -ed eklenmiş hâli. */
const WRONG_PAST = map("winned:won runned:ran sitted:sat getted:got forgetted:forgot swimmed:swam beginned:began");
for (const [past, base] of IRREGULAR_PAST) if (!WRONG_PAST.has(edForm(base))) WRONG_PAST.set(edForm(base), past);
/** "go" → "went", "play" → "played" */
const pastForm = (v) => WRONG_PAST.get(edForm(v)) || edForm(v);
const FAMILY = set("mum mom mother father dad brother sister cousin friend teacher uncle aunt grandmother grandfather grandma grandpa neighbour neighbor dog cat");

const STATIVE = set("want need know think understand believe remember forget hope love hate have see hear");
const ACTION = set("go come play work study eat drink watch listen wait run walk sleep live learn clean help talk write try start stop use sing dance swim drive");
const ADJ = set("happy sad hungry thirsty ill sick late busy angry sorry afraid ready sure nervous proud lonely sleepy tired");
const ADJ_ED = set("excited bored scared surprised worried upset interested"); // fiil de olabilir: "he scared me"
const ADJ_IT = set("good bad hot cold hard easy difficult nice beautiful big small boring fun funny delicious important expensive");
const DEGREE = set("very so really too");
const FILLER = set("really even ever also just always still never");
const COUNTABLE = set("friends people books things students problems questions games days words mistakes films movies songs exams lessons cars houses places animals toys photos");
const NO_PLURAL = map("informations:information homeworks:homework advices:advice furnitures:furniture musics:music knowledges:knowledge luggages:luggage equipments:equipment");
const BAD_PLURAL = map("childs:children childrens:children mans:men womans:women mens:men womens:women foots:feet tooths:teeth peoples:people mouses:mice");
const COMPARATIVE = set("better worse bigger smaller easier harder faster slower taller shorter older younger happier cheaper hotter colder stronger nicer");
const SHORT_ADJ = map("easy:easier cheap:cheaper big:bigger small:smaller fast:faster tall:taller old:older happy:happier hot:hotter cold:colder strong:stronger hard:harder nice:nicer long:longer short:shorter");
const NO_APOSTROPHE = map(`dont:don't doesnt:doesn't didnt:didn't cant:can't isnt:isn't arent:aren't wasnt:wasn't werent:weren't havent:haven't hasnt:hasn't
  couldnt:couldn't wouldnt:wouldn't shouldnt:shouldn't im:I'm ive:I've youre:you're youve:you've theyre:they're shes:she's thats:that's whats:what's wont:won't`);
const TEXTING = map("u:you ur:your pls:please plz:please thx:thanks bc:because coz:because cuz:because");
const WEEKDAY = set("monday tuesday wednesday thursday friday saturday sunday");
const PROPER = new Map([...WEEKDAY, "january", "february", "april", "june", "july", "august", "september", "october", "november", "december", "english", "turkish"]
  .map((w) => [w, w[0].toUpperCase() + w.slice(1)]));
const SPELLING = map(`becouse:because beacuse:because becuse:because becaus:because becasue:because tommorow:tomorrow tomorow:tomorrow tommorrow:tomorrow
  yesterda:yesterday yesturday:yesterday realy:really freind:friend frend:friend freinds:friends beatiful:beautiful beautifull:beautiful beutiful:beautiful
  diffrent:different diferent:different difficut:difficult dificult:difficult intresting:interesting interesing:interesting favorit:favorite recieve:receive
  beleive:believe belive:believe wich:which wether:whether wheather:weather weater:weather thier:their untill:until allways:always alwasy:always somethink:something
  everythink:everything anythink:anything nothink:nothing tought:thought thougt:thought enought:enough enogh:enough restourant:restaurant restorant:restaurant
  restaurent:restaurant scholl:school shcool:school schol:school teacer:teacher techer:teacher studing:studying writting:writing comming:coming swiming:swimming
  runing:running geting:getting stoped:stopped planing:planning happend:happened hapened:happened tyred:tired hungy:hungry hugry:hungry thristy:thirsty
  delicous:delicious delicius:delicious delicios:delicious excercise:exercise exersice:exercise exemple:example exmple:example importent:important
  familly:family famly:family brohter:brother brothr:brother sistr:sister mather:mother fater:father grandmather:grandmother hollyday:holiday holliday:holiday
  weekand:weekend wekend:weekend birtday:birthday brithday:birthday firend:friend peple:people poeple:people pepole:people litle:little liitle:little
  lisen:listen lissen:listen anser:answer awnser:answer qestion:question questin:question lesson's:lessons languge:language langauge:language
  englis:English engilish:English turkis:Turkish sory:sorry sorrry:sorry thansk:thanks tanks:thanks thnks:thanks thak:thank plase:please pleas:please
  alot:a_lot infront:in_front tooo:too verry:very goog:good giude:guide finaly:finally usualy:usually probaly:probably definately:definitely
  suprised:surprised suprise:surprise exited:excited excitd:excited embarassed:embarrassed wierd:weird freez:freeze hevy:heavy havy:heavy`);
const TURKISH_FOOD_OK = set("mantı simit börek köfte döner lahmacun ayran çay baklava künefe pide abi abla teyze amca hoca bayram kebap çiğ gözleme pilav");

const PRONOUN_3 = set("he she it");
const PRONOUN_BASE = set("i you we they");
const CLAUSE_WORDS = set("because but so when if that while although then think know hope says say said maybe today now sorry yes no oh well");

// ---------------------------------------------------------------------------
// Yardımcılar
// ---------------------------------------------------------------------------
/** Kelime yeni bir cümlecik mi başlatıyor? "and" yalnızca virgülden sonraysa sayılır ("My mum and I are…"). */
function startsClause(t, tokens) {
  if (t.i === 0 || /[.!?,;:()"—–]/.test(t.before)) return true;
  const prev = tokens[t.i - 1];
  return CLAUSE_WORDS.has(prev.lower) || (prev.lower === "and" && prev.before.includes(","));
}
const sameSentence = (t) => t && !/[.!?;:,]/.test(t.before);
/** fiilden önceki zarfları atlar: "she really like" → like */
function verbAfter(tokens, i) {
  let k = i + 1;
  while (tokens[k] && sameSentence(tokens[k]) && FILLER.has(tokens[k].lower)) k++;
  return sameSentence(tokens[k]) ? tokens[k] : null;
}
const keepCase = (from, to) => (/^\p{Lu}/u.test(from) ? capitalize(to) : to);

function vowelSound(word) {
  const w = word.lower;
  if (/^(?:uni|use|usu|eu|one|once|ut)/.test(w)) return false;
  return /^(?:[aeiou]|hour|honest|hono)/.test(w);
}

// ---------------------------------------------------------------------------
// Kurallar: her biri (tokens, text, report) alır. report(id, ilkKelime, sonKelime, yeniMetin, açıklama)
// ---------------------------------------------------------------------------
const TOKEN_RULES = [
  // Özne + be uyumu
  function beAgreement(tokens, text, report) {
    const conditional = tokens.some((t) => /^(?:if|wish|though)$/.test(t.lower));
    for (const t of tokens) {
      const v = tokens[t.i + 1];
      if (!sameSentence(v) || !startsClause(t, tokens)) continue;
      let to = null;
      if (t.lower === "i" && (v.lower === "is" || v.lower === "are")) to = "am";
      else if (t.lower === "i" && v.lower === "were" && !conditional) to = "was";
      else if (PRONOUN_3.has(t.lower) && (v.lower === "am" || v.lower === "are")) to = "is";
      else if (PRONOUN_3.has(t.lower) && v.lower === "were" && !conditional) to = "was";
      else if (/^(?:you|we|they)$/.test(t.lower) && (v.lower === "is" || v.lower === "am")) to = "are";
      else if (/^(?:you|we|they)$/.test(t.lower) && v.lower === "was") to = "were";
      if (to) report("g01", v, v, to, `“${t.text}” ile “${to}” kullanılır: ${t.text} ${to}.`);
    }
  },
  // he/she/it + fiil-s
  function thirdPerson(tokens, text, report) {
    for (const t of tokens) {
      // "…and they likes": çoğul öznede fiil -s alamayacağı için "and" sonrasında da güvenle söylenebilir.
      const afterAnd = /^(?:they|we)$/.test(t.lower) && tokens[t.i - 1]?.lower === "and" && S_TO_BASE.has(tokens[t.i + 1]?.lower);
      if (!startsClause(t, tokens) && !afterAnd) continue;
      const v = verbAfter(tokens, t.i);
      if (!v) continue;
      const noun = verbAfter(tokens, v.i);
      if (/^(?:my|your|his|her|our)$/.test(t.lower) && FAMILY.has(v.lower) && v.i === t.i + 1 && noun && BASE.has(noun.lower)) report("g03", noun, noun, sForm(noun.lower), `“${t.text} ${v.text}” tek kişi; geniş zamanda fiile -s gelir.`);
      else if (PRONOUN_3.has(t.lower) && /^don'?t$/.test(v.lower)) report("g02", v, v, "doesn't", "he, she, it ile “doesn't” kullanılır.");
      else if (PRONOUN_BASE.has(t.lower) && /^doesn'?t$/.test(v.lower)) report("g02", v, v, "don't", "I, you, we, they ile “don't” kullanılır.");
      else if (PRONOUN_3.has(t.lower) && BASE.has(v.lower)) report("g03", v, v, sForm(v.lower), "Geniş zamanda he, she, it'ten sonra fiile -s gelir.");
      else if (PRONOUN_BASE.has(t.lower) && S_TO_BASE.has(v.lower)) report("g03", v, v, S_TO_BASE.get(v.lower), "Fiile -s yalnızca he, she, it ile gelir.");
    }
  },
  // did/don't/can + yalın fiil
  function auxiliaryBase(tokens, text, report) {
    for (const t of tokens) {
      const next = tokens[t.i + 1];
      if (!sameSentence(next)) continue;
      const base = (w) => (w ? PAST_TO_BASE.get(w.lower) || S_TO_BASE.get(w.lower) : null);
      if (/^(?:didn'?t|doesn'?t|don'?t)$/.test(t.lower)) {
        const v = verbAfter(tokens, t.i);
        if (base(v)) report("g04", v, v, base(v), `“${t.text}” sonrasında fiil yalın kalır: ${t.text} ${base(v)}.`);
      } else if (/^(?:did|do|does)$/.test(t.lower) && (startsClause(t, tokens) || /^(?:what|where|when|why|how|who)$/.test(tokens[t.i - 1]?.lower))) {
        const v = /^(?:i|you|he|she|it|we|they)$/.test(next.lower) ? verbAfter(tokens, next.i) : null;
        if (base(v)) report("g04", v, v, base(v), `Soruda “${t.text}” varken fiil yalın kalır: ${base(v)}.`);
      } else if (/^(?:can|can't|could|couldn't|will|won't|would|wouldn't|should|shouldn't|must|mustn't|might)$/.test(t.lower) && !/^(?:a|the|my|your|his|her)$/.test(tokens[t.i - 1]?.lower)) {
        const after = tokens[t.i + 2];
        if (next.lower === "to" && sameSentence(after) && (BASE.has(after.lower) || after.lower === "be")) report("g05", next, after, after.text, `“${t.text}” sonrasında “to” gelmez.`);
        else {
          const v = /^(?:i|you|he|she|it|we|they|not)$/.test(next.lower) ? verbAfter(tokens, next.i) : verbAfter(tokens, t.i);
          if (base(v)) report("g04", v, v, base(v), `“${t.text}” sonrasında fiil yalın kalır: ${base(v)}.`);
        }
      } else if (/^(?:want|wants|wanted|need|needs|needed|have|has|had|going|like|love|try|tried|trying|forgot|hope|decided|used|started)$/.test(t.lower) && next.lower === "to") {
        const v = tokens[t.i + 2];
        if (sameSentence(v) && PAST_TO_BASE.has(v.lower)) report("g04", v, v, PAST_TO_BASE.get(v.lower), "“to” sonrasında fiil yalın kalır.");
      }
    }
  },
  // "I am go", "I'm want"
  function beWithVerb(tokens, text, report) {
    for (const t of tokens) {
      const m = /^(i|he|she|we|you|they)(?:'(m|s|re))?$/.exec(t.lower);
      if (!m || !startsClause(t, tokens)) continue;
      const be = m[2] ? t : tokens[t.i + 1];
      if (!m[2] && !(sameSentence(be) && /^(?:am|is|are)$/.test(be.lower))) continue;
      const v = tokens[be.i + 1];
      if (!sameSentence(v)) continue;
      const subject = keepCase(t.text, m[1] === "i" ? "I" : m[1]);
      if (STATIVE.has(v.lower)) {
        const verb = /^(?:he|she)$/.test(m[1]) ? sForm(v.lower) : v.lower;
        report("g06", t, v, `${subject} ${verb}`, `“${v.lower}” zaten bir fiil; önüne am, is, are gelmez.`);
      } else if (ACTION.has(v.lower)) {
        report("g06", v, v, ingForm(v.lower), `am, is, are sonrasında fiil -ing alır. Genel bir şey anlatıyorsan am, is, are olmadan söyle: “${subject} ${/^(?:he|she)$/.test(m[1]) ? sForm(v.lower) : v.lower}”.`);
      }
    }
  },
  // "I very happy" → am eksik
  function missingBe(tokens, text, report) {
    for (const t of tokens) {
      if (!/^(?:i|he|she|we|you|they|it)$/.test(t.lower) || !startsClause(t, tokens)) continue;
      let k = t.i + 1, degree = false;
      while (tokens[k] && sameSentence(tokens[k]) && (DEGREE.has(tokens[k].lower) || /^(?:not|always|still)$/.test(tokens[k].lower))) { if (DEGREE.has(tokens[k].lower)) degree = true; k++; }
      const adj = tokens[k], after = tokens[k + 1];
      if (!sameSentence(adj)) continue;
      const endsHere = !after || !sameSentence(after) || /^(?:of|about|because|with|and|but|for|now|today|to|when)$/.test(after.lower);
      const ok = t.lower === "it" ? degree && ADJ_IT.has(adj.lower) : ADJ.has(adj.lower) || (ADJ_ED.has(adj.lower) && (degree || endsHere));
      if (!ok) continue;
      const be = t.lower === "i" ? "am" : PRONOUN_3.has(t.lower) ? "is" : "are";
      report("g07", t, t, `${t.lower === "i" ? "I" : t.text} ${be}`, `Türkçede yok ama İngilizcede gerekir: sıfattan önce “${be}” kullan.`);
    }
  },
  // "-mek için": for break → to break
  function purpose(tokens, text, report) {
    for (const t of tokens) {
      const v = tokens[t.i + 1], after = tokens[t.i + 2];
      if (t.lower !== "for" || !sameSentence(v) || !sameSentence(after) || !BASE.has(v.lower)) continue;
      if (/^(?:the|a|an|my|your|his|her|our|their|me|you|him|them|us|it|some|english|to)$/.test(after.lower)) report("g14", t, t, "to", `“-mek için” derken fiilden önce “to” gelir: to ${v.lower}.`);
    }
  },
  // a / an
  function articles(tokens, text, report) {
    for (const t of tokens) {
      const next = tokens[t.i + 1];
      if ((t.lower !== "a" && t.lower !== "an") || !sameSentence(next) || !/^ /.test(next.before)) continue;
      if (/^\p{Lu}{1,4}$/u.test(next.text) || /^\d/.test(next.text) || /^(?:in|on|is|and|or|at|as|if|of|it|i|a|other)$/.test(next.lower) || /["“]/.test(next.before)) continue;
      if (t.lower === "a" && vowelSound(next)) report("g08", t, t, keepCase(t.text, "an"), `Sesli harf sesiyle başlayan kelimeden önce “an” gelir: an ${next.text}.`);
      else if (t.lower === "an" && !vowelSound(next)) report("g08", t, t, keepCase(t.text, "a"), `Sessiz harf sesiyle başlayan kelimeden önce “a” gelir: a ${next.text}.`);
    }
  },
  // Çoğullar, karşılaştırma, much/many, iki kez olumsuz, tekrar
  function words(tokens, text, report) {
    for (const t of tokens) {
      const next = tokens[t.i + 1], w = t.lower;
      if (NO_PLURAL.has(w)) report("g09", t, t, keepCase(t.text, NO_PLURAL.get(w)), `“${NO_PLURAL.get(w)}” sayılmaz, çoğul eki almaz.`);
      if (WRONG_PAST.has(w)) report("g15", t, t, keepCase(t.text, WRONG_PAST.get(w)), `Düzensiz fiil, -ed almaz: ${WRONG_PAST.get(w)}.`);
      if (BAD_PLURAL.has(w)) report("g09", t, t, keepCase(t.text, BAD_PLURAL.get(w)), `Bu kelimenin çoğulu düzensizdir: ${BAD_PLURAL.get(w)}.`);
      if (w === "more" && sameSentence(next) && COMPARATIVE.has(next.lower)) report("g10", t, next, next.text, `“${next.text}” zaten “daha” demek; “more” gerekmez.`);
      if (w === "more" && sameSentence(next) && SHORT_ADJ.has(next.lower)) report("g10", t, next, SHORT_ADJ.get(next.lower), `Kısa sıfatlar -er alır: ${SHORT_ADJ.get(next.lower)}.`);
      if (w === "much" && sameSentence(next) && COUNTABLE.has(next.lower)) report("g11", t, t, keepCase(t.text, "many"), "Sayılabilen şeylerle “many” kullanılır.");
      if (/^(?:don'?t|doesn'?t|didn'?t|can'?t|won'?t|haven'?t)$/.test(w)) {
        for (let k = t.i + 1; k <= t.i + 4 && sameSentence(tokens[k]); k++) {
          const fix = { nothing: "anything", nobody: "anybody", nowhere: "anywhere" }[tokens[k].lower];
          if (fix) { report("g12", tokens[k], tokens[k], fix, `İngilizcede tek olumsuz yeter: ${t.text} … ${fix}.`); break; }
        }
        if (sameSentence(next) && next.lower === "never") report("g12", t, next, "never", "“never” zaten olumsuz; yanına don't gelmez.");
      }
      if (next && next.lower === w && /^ $/.test(next.before) && !/^(?:very|so|really|no|ha|haha|bye|that|had|many|long|please|yeah|la|go|too|much)$/.test(w)) report("g13", t, next, t.text, "Kelime iki kez yazılmış.");
    }
  },
  // Yazım
  function spelling(tokens, text, report) {
    for (const t of tokens) {
      const w = t.lower;
      if (/ı/.test(t.text) && !/[çğşöü]/.test(w) && !TURKISH_FOOD_OK.has(t.text.toLocaleLowerCase("tr")) && !/^\p{Lu}/u.test(t.text)) {
        report("s01", t, t, t.text.replace(/ı/g, "i").replace(/^i(?=$|')/, "I"), "Türkçe klavyedeki “ı” yerine “i” yaz.", "tip"); continue;
      }
      if (NO_APOSTROPHE.has(w)) report("s02", t, t, keepCase(t.text, NO_APOSTROPHE.get(w)), "Kısaltmada kesme işareti gerekir.");
      else if (SPELLING.has(w)) report("s03", t, t, keepCase(t.text, SPELLING.get(w)), `Yazımı: ${SPELLING.get(w)}.`);
      else if (TEXTING.has(w) && t.text === w) report("s04", t, t, TEXTING.get(w), "Mesaj kısaltması yerine kelimenin tamamını yaz.", "tip");
      else if (PROPER.has(t.text)) report("s05", t, t, PROPER.get(t.text), "Gün, ay ve dil adları büyük harfle başlar.", "tip");
      else if (/[çğışöü]/.test(t.text) && !/^\p{Lu}/u.test(t.text) && !TURKISH_FOOD_OK.has(t.text)) report("s06", t, t, null, `“${t.text}” Türkçe görünüyor. İngilizcesini biliyor musun?`, "tip");
      if (w === "its" && tokens[t.i + 1] && sameSentence(tokens[t.i + 1]) && /^(?:a|an|the|raining|ok|okay|so|very|not|really|been|my|your|too|just|on|fine|hard|easy|great|good)$/.test(tokens[t.i + 1].lower)) report("s02", t, t, keepCase(t.text, "it's"), "“it is” demek istiyorsan: it's.");
    }
  },
];

/** Kalıp kuralları: [kod, regex, yeni metin (veya fonksiyon), açıklama]. İlk grup, değişmeyen ön parçadır. */
const DAY = "(?:monday|tuesday|wednesday|thursday|friday|saturday|sunday)";
const WHO = "(?:me|you|him|her|us|them)";
const PATTERN_RULES = [
  ["p01", new RegExp(`\\b(?:in|at)( ${DAY})`, "gi"), "on$1", "Günlerle “on” kullanılır: on Monday."],
  ["p01", /\b(?:in|at|on) (?:the )?(morning|afternoon|evening)s?\b(?! of)/gi, (m, part) => (/^in the /i.test(m) || /^on /i.test(m) ? m : `in the ${part}`), "“in the morning, in the afternoon, in the evening” denir."],
  ["p02", /\b(go|goes|going|went|come|comes|coming|came) to (?:the )?home\b/gi, "$1 home", "“home” önüne “to” gelmez: go home."],
  ["p02", /\b(go|goes|going|went) to (shopping|swimming|running|camping|fishing|skiing)\b/gi, "$1 $2", "“go” ve -ing arasına “to” gelmez: go shopping."],
  ["p03", /\b(listen|listens|listened|listening) (music|me|him|her|us|them|this|my|the)\b/gi, "$1 to $2", "“listen” her zaman “to” ile kullanılır."],
  ["p03", new RegExp(`\\b(wait|waits|waited|waiting) (${WHO}|my|the)\\b`, "gi"), "$1 for $2", "“Birini beklemek” wait for ile söylenir."],
  ["p04", new RegExp(`\\b(ask|asks|asked) to (${WHO})\\b(?! to)`, "gi"), "$1 $2", "“ona sormak” desek de İngilizcede “to” yok: ask him."],
  ["p04", new RegExp(`\\b(tell|tells|told|help|helps|helped) to (${WHO})\\b`, "gi"), "$1 $2", "Bu fiilden sonra kişi doğrudan gelir, “to” gelmez."],
  ["p04", new RegExp(`\\b(?:say|said) (${WHO})\\b(?=[.,!?]|$| (?:that|hello|hi|goodbye|something|everything|yes|no)\\b)`, "gi"), (m, who) => `${/^said/i.test(m) ? "told" : "tell"} ${who}`, "“Birine söylemek” tell ile kurulur: tell me."],
  ["p04", new RegExp(`\\b(explain|explains|explained) (${WHO})\\b`, "gi"), "$1 to $2", "“explain” sonrasında kişi “to” ile gelir: explain to me."],
  ["p05", /\b(thank) to you\b/gi, "$1 you", "Doğrusu: thank you."],
  ["p05", /\bthanks you\b/gi, "thank you", "Ya “thanks” ya “thank you” denir."],
  ["p06", /\b(discuss|discusses|discussed|discussing) about\b/gi, "$1", "“discuss” sonrasında “about” gelmez."],
  ["p07", /\bi have (\d+) years?(?: old)?\b/gi, "I am $1 years old", "Yaş “be” ile söylenir: I am 15 years old."],
  ["p08", /\b(make|makes|making|made) ((?:my |your |his |her |our |the )?homework)\b/gi, (m, v, rest) => `${{ make: "do", makes: "does", making: "doing", made: "did" }[v.toLowerCase()]} ${rest}`, "Ödev “do” ile kullanılır: do homework."],
  ["p08", /\b(?:make|do) (?:a )?(photo|picture)s? of\b/gi, "take a $1 of", "Fotoğraf “take” ile çekilir: take a photo."],
  ["p09", /\bbecause of (i|he|she|it|we|they) (?=\w)/gi, "because $1 ", "Arkasından cümle geliyorsa sadece “because” kullan."],
  ["p11", /\b(to) (cinema|theatre|theater|park|beach|toilet|doctor|dentist|supermarket|gym|library|zoo|museum|mall|bank|seaside)\b/gi, "$1 the $2", "Bu yerlerin önüne “the” gelir: go to the cinema."],
  ["p12", /\b(i'm|i am|he's|she's|is|was|feel|feels|felt) bit\b/gi, "$1 a bit", "“biraz” demek için: a bit."],
  ["p12", /\b(i'm|i am|feel|felt) little (?=under|tired|sick|sad|ill|cold|hungry|nervous|bored)/gi, "$1 a little ", "“biraz” demek için: a little."],
  ["p17", /\b(this|that|my|your|his|her) (?!(?:people|children|men|women|police|they|you|we|i)\b)(\w*[^s\W]) don'?t\b/gi, "$1 $2 doesn't", "Tek kişi ya da tek şey için “doesn't” kullanılır."],
  ["p18", /\b(two|three|four|five|six|seven|eight|nine|ten|\d\d?) (week|day|month|year|hour|minute|friend|book|exam|ticket|brother|sister|lesson|question)(?=[.,!?]|$| (?:ago|later|left|and|because|is|are|in|with)\b)/gi, (m, n, w) => (n === "1" ? m : `${m}s`), "Birden fazlaysa isim çoğul olur: six weeks."],
  ["p19", /\b(this|that) (desks|chairs|books|bags|boxes|shoes|clothes|friends|people|children|questions|answers|tickets|photos|exams|lessons|games|songs|films|movies|words|flowers|dogs|cats|cakes|cookies|places|things|problems|messages|students|teachers|days|weeks)\b(?! (?:is|was)\b)/gi, (m, d, n) => `${d.toLowerCase() === "this" ? "these" : "those"} ${n}`, "Birden çok şey için “these / those” kullanılır."],
  ["p13", /\bthis (\w+[^su'\W]s) are\b/gi, "these $1 are", "Birden çok şey için “these” kullanılır."],
  ["p14", /\ban? other\b/gi, "another", "“bir başka” tek kelimedir: another."],
  ["p15", /\bmuch times\b/gi, "much time", "“zaman” anlamındaki time çoğul olmaz: much time."],
  ["p16", /\b(be|am|is|are|was|feel|i'm|he's|she's) (scare|bore|excite|surprise|tire)\b/gi, "$1 $2d", "Nasıl hissettiğini söylerken -d eklenir: scared, bored, excited."],
  ["p20", /\b(want|wants|wanted|need|needs|have|has|would like) to can\b/gi, "$1 to be able to", "“can” başka bir fiille yan yana gelmez: want to be able to."],
  ["p21", /\b(yesterday,? (?:i|you|he|she|we|they)) ([a-z]+)\b/gi, (m, front, v) => { const b = BASE.has(v.toLowerCase()) ? v.toLowerCase() : S_TO_BASE.get(v.toLowerCase()); return b ? `${front} ${pastForm(b)}` : m; }, "“yesterday” geçmişi anlatır, fiil de geçmiş zamanda olur."],
  ["p10", /\bthere is (many|two|three|four|five|a lot of (?:people|students|books|cars|things))\b/gi, "there are $1", "Birden çok şey için “there are” kullanılır."],
];

const WRITING_RULES = [
  ["w01", /(^|[^\p{L}'’])i(?=$|[^\p{L}])/gu, "$1I", "“I” (ben) her zaman büyük yazılır."],
  ["w02", / +([,.!?])/g, "$1", "Noktalama işaretinden önce boşluk bırakılmaz."],
  ["w02", /([,!?])(?=\p{L})/gu, "$1 ", "Noktalama işaretinden sonra boşluk bırak."],
];

// ---------------------------------------------------------------------------

/**
 * Cümledeki dil bilgisi ve yazım sorunlarını bulur.
 * @param {string} text cleanText'ten geçmiş cümle
 * @param {Array<[number, number]>} [protect] dokunulmayacak aralıklar (ifadenin kendisi: "Long time no see" kurala uymaz ama doğrudur)
 * @returns {{ issues: Array<{id: string, sev: "error"|"tip", from: string, to: string|null, tr: string}>, corrected: string }}
 */
export function checkGrammar(text, protect = []) {
  const found = [];
  const add = (issue) => {
    // Yazım düzeltmesi ("couldnt" → "couldn't") ifadenin içinde de yapılır, dil bilgisi kuralları yapılmaz.
    if (!issue.id.startsWith("s") && protect.some(([a, b]) => issue.start < b && issue.end > a)) return;
    if (found.some((f) => issue.start < f.end && issue.end > f.start)) return; // aynı yer için tek uyarı
    found.push(issue);
  };
  const tokens = tokenize(text);
  const report = (id, first, last, to, tr, sev = "error") =>
    add({ id, sev, start: first.start, end: last.end, from: text.slice(first.start, last.end), to, tr });

  // Yazım önce: "dont" düzeltilmeden dil bilgisi kuralları aynı yere ikinci uyarı vermesin.
  for (const rule of [...TOKEN_RULES].reverse()) rule(tokens, text, report);
  for (const [id, re, to, tr] of PATTERN_RULES) {
    for (const m of text.matchAll(re)) {
      const next = typeof to === "function" ? to(...m) : to.replace(/\$(\d)/g, (_, n) => m[n] ?? "");
      if (next === m[0] || (next === "" && m[0] === "")) continue;
      add({ id, sev: "error", start: m.index, end: m.index + m[0].length, from: m[0], to: keepCase(m[0], next), tr });
    }
  }

  found.sort((a, b) => a.start - b.start);
  let corrected = "", pos = 0;
  for (const f of found) {
    if (f.to === null) continue;
    corrected += text.slice(pos, f.start) + f.to;
    pos = f.end;
  }
  corrected += text.slice(pos);
  const issues = found.map(({ id, sev, from, to, tr }) => ({ id, sev, from, to, tr }));

  // Yazı düzeni: küçük ipuçları (kararı etkilemez)
  for (const [id, re, to, tr] of WRITING_RULES) {
    const next = corrected.replace(re, to);
    if (next !== corrected) { if (!issues.some((x) => x.id === id)) issues.push({ id, sev: "tip", from: "", to: "", tr }); corrected = next; }
  }
  const sentenceCase = capitalize(corrected);
  if (sentenceCase !== corrected) { issues.push({ id: "w03", sev: "tip", from: "", to: "", tr: "Cümle büyük harfle başlar." }); corrected = sentenceCase; }
  if (corrected && !/[.!?…]["')]*$|[\p{Extended_Pictographic}):(]$/u.test(corrected)) { issues.push({ id: "w04", sev: "tip", from: "", to: "", tr: "Cümlenin sonuna nokta, ünlem ya da soru işareti koy." }); corrected += "."; }
  return { issues, corrected };
}

/** Testler ve belgeler için: kelime listesiyle çalışan yardımcılar. */
export const _forms = { sForm, ingForm, edForm, normalize };
