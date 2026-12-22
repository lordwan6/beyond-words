// Ses seçimi: Defne kadın, Ege erkek sesiyle konuşmalı; cihazda hangi sesler varsa ona göre.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { voiceGender, pickVoice, castVoices } from "../../public/js/core/voice.js";

const course = JSON.parse(readFileSync(new URL("../../public/data/course.json", import.meta.url), "utf8"));
const { cast } = course;
const v = (name, lang = "en-US", localService = true) => ({ name, lang, localService });
const WINDOWS_CHROME = [v("Microsoft David - English (United States)"), v("Microsoft Mark - English (United States)"), v("Microsoft Zira - English (United States)"), v("Microsoft Tolga - Turkish (Turkey)", "tr-TR"),
  v("Google Deutsch", "de-DE", false), v("Google US English", "en-US", false), v("Google UK English Female", "en-GB", false), v("Google UK English Male", "en-GB", false)];
const EDGE = [...WINDOWS_CHROME.slice(0, 4), ...["Ana", "Aria", "Guy", "Jenny", "Michelle"].map((n) => v(`Microsoft ${n} Online (Natural) - English (United States)`, "en-US", false)), ...["Libby", "Maisie", "Ryan", "Sonia"].map((n) => v(`Microsoft ${n} Online (Natural) - English (United Kingdom)`, "en-GB", false))];
const IPHONE = [v("Albert"), v("Bad News"), v("Daniel", "en-GB"), v("Fred"), v("Karen", "en-AU"), v("Moira", "en-IE"), v("Samantha"), v("Tessa", "en-ZA"), v("Zarvox"), v("Yelda", "tr-TR")];
const ANDROID = [v("English United States", "en_US"), v("English United Kingdom", "en_GB"), v("Turkish Turkey", "tr_TR")];
const names = (voices, opts) => Object.fromEntries(Object.entries(castVoices(voices, cast, opts)).map(([k, x]) => [k, x.voice?.name]));

test("hikâyede İngilizce konuşan herkesin sesi tanımlı; kadınlar f, Ege m", () => {
  const speakers = new Set(course.units.flatMap((u) => u.story.filter((l) => l.tr && l.who !== "n").map((l) => l.who)));
  for (const who of speakers) assert.ok(cast[who].voice, `${who} için ses yok`);
  assert.deepEqual(Object.entries(cast).filter(([, c]) => c.voice).map(([k, c]) => k + c.voice.gender).sort(), ["defnef", "egem", "kayaf", "lilyf", "miaf"]);
});

test("ses adından kadın/erkek ayrılır", () => {
  assert.equal(voiceGender(v("Google UK English Female")), "f");
  assert.equal(voiceGender(v("Google UK English Male")), "m");
  assert.equal(voiceGender(v("Microsoft David - English (United States)")), "m");
  assert.equal(voiceGender(v("Samantha (Enhanced)")), "f");
  assert.equal(voiceGender(v("English United States")), null);
  assert.equal(voiceGender(v("Zarvox")), null);
});

for (const [name, voices] of Object.entries({ "Windows Chrome": WINDOWS_CHROME, Edge: EDGE, iPhone: IPHONE })) {
  test(`${name}: her kahraman kendi cinsiyetinde ve ayrı bir sesle konuşur`, () => {
    const out = castVoices(voices, cast);
    for (const [who, x] of Object.entries(out)) {
      assert.equal(voiceGender(x.voice), cast[who].voice.gender, `${who} → ${x.voice?.name}`);
      assert.match(x.lang, /^en/);
      assert.ok(x.pitch >= 0.85 && x.pitch <= 1.25, "uygun ses varken ton bozulmaz");
    }
    assert.notEqual(names(voices).defne, names(voices).mia, "Mia ile Defne ayrı ses");
  });
}

test("Windows Chrome: İngiltereli Mia İngiliz aksanıyla; internetsizken cihazın kendi sesi", () => {
  assert.equal(names(WINDOWS_CHROME).mia, "Google UK English Female");
  assert.equal(names(WINDOWS_CHROME).defne, "Google US English");
  const off = castVoices(WINDOWS_CHROME, cast, { online: false });
  assert.equal(off.defne.voice.name, "Microsoft Zira - English (United States)");
  assert.equal(voiceGender(off.ege.voice), "m");
  assert.ok(Object.values(off).every((x) => x.voice.localService));
});

test("sesin cinsiyeti bilinmiyorsa ya da yalnızca karşı cins varsa ton kaydırılır", () => {
  const a = castVoices(ANDROID, cast);
  assert.ok(a.ege.pitch < 0.8 && a.defne.pitch > 1.1);
  assert.equal(a.mia.lang, "en-GB");
  const onlyDavid = pickVoice([WINDOWS_CHROME[0]], { gender: "f" });
  assert.equal(onlyDavid.pitch, 1.5);
  assert.deepEqual(pickVoice([], { gender: "m" }), { voice: null, lang: "en-US", pitch: 0.7 });
});
