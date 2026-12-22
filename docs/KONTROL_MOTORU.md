# Cümle kontrol motoru (yapay zekâsız)

Öğrencinin yazdığı İngilizce cümleyi kontrol eder, hatanın yerini gösterir ve nedenini Türkçe açıklar.
Yapay zekâ, internet, API anahtarı ve ücretli hizmet kullanmaz. Aynı cümleye her zaman aynı cevabı verir.

## Nasıl karar veriyor?

Cümle sırayla beş adımdan geçer:

| Adım | Ne yapar? | Örnek |
|---|---|---|
| 1. Ön kontrol | Boş mu, Türkçe mi, örnek cevabın kopyası mı? | "Çok mutluyum" → *Cümlen Türkçe görünüyor* |
| 2. İfadeyi arar | İfade tam mı, eksik mi, yanlış kelimeyle mi yazılmış? Aynı anlamı başka sözle mi anlatmış? | *once on blue moon* → "on" değil "in", "a" eksik |
| 3. Türkçeden çeviri | Kelimesi kelimesine çevrilmiş kalıpları yakalar (58 kural) | *fed up from this dog* → *fed up with* |
| 4. Kalıp ve durum | İfade cümleye doğru oturmuş mu, sorulan duruma uyuyor mu? | *I over the moon* → *I'm over the moon* |
| 5. Dil bilgisi ve yazım | Sık yapılan hataları düzeltir | *it don't stops* → *it doesn't stop* |

Kararı 1-4. adımlar verir: **doğru**, **neredeyse** ya da **bir daha dene**. 5. adımdaki bir hata cevabı yanlış yapmaz,
yalnızca düzeltmesi gösterilir. Çünkü uygulama önce ifadeyi öğretiyor.

**Temel ilke:** Emin değilsek susarız. Doğru cümleye "yanlış" demek, bir hatayı kaçırmaktan daha zararlıdır.

## Neyi yapamaz?

- Anlamı gerçekten anlamaz. *"I'm over the moon because my cat is dead"* cümlesini doğru sayar.
- Listede olmayan bir hatayı fark etmez, o konuda bir şey söylemez.
- Bu yüzden **test puanlarında kullanılmaz**; testin yazma bölümünü iki insan puanlar.

Ne kadar doğru çalıştığı tahmin edilmez, ölçülür: öğretmen panelindeki **Otomatik cümle kontrolünü denetle** bölümünde öğretmen,
rastgele cümlelerde karara katılıp katılmadığını işaretler. Oran, araştırma raporuna yazılır.

## Başka projede kullanmak

Şu dosyaları klasör yapısını bozmadan kopyala:

```
js/check/checker.js   js/check/grammar.js   js/check/closest.js   js/check/text.js
js/core/matcher.js    js/core/normalize.js
data/l1_transfer.json                         (Türkçeden çeviri kuralları)
```

**Yalnızca dil bilgisi gerekiyorsa** (ör. bir yazma uygulaması):

```js
import { checkGrammar } from "./js/check/grammar.js";
import { cleanText } from "./js/check/text.js";

const sonuc = checkGrammar(cleanText("She have two brother."));
sonuc.corrected;  // "She has two brothers."
sonuc.issues;     // [{ id, sev, from: "have", to: "has", tr: "Geniş zamanda he, she, it'ten sonra…" }, …]
```

**İfade de kontrol edilecekse:** `checkSentence({ expression, guide, practiceId, sentence, l1Rules })`.
Dönen alanlar [contracts.md](contracts.md) bölüm 5'te yazılı. Örnek kullanım: `public/js/app.js`.

## Yeni bir ifade eklemek

1. `public/data/expressions.json` içine ifadeyi ekle (anlam, diyalog, soru, 2 durum, `match` kalıpları).
2. `public/data/guide.json` içine aynı kodla bir kayıt ekle:

| Alan | Anlamı |
|---|---|
| `frame`, `frame_tr` | Öğrenciye gösterilen kalıp ve Türkçe açıklaması |
| `forms` | İfadenin kelime sırası. `*` olan kelime mutlaka bulunmalı, `a\|b` ikisi de olur; `{poss}` my/your…, `{obj}` me/you…, `{be}` am/is/are… |
| `synonyms` | Aynı anlama gelen basit sözler ("very happy" gibi) |
| `checks` | Bu ifadeye özgü hatalar: `patterns`, `fix`, `tr` |
| `situations` | Her durum için 3 örnek cevap (`samples`), isteğe bağlı `must` / `avoid` |
| `dialogues` | 2 ek diyalog |

3. Türkçeden kelimesi kelimesine çevrilen hâlini `public/data/l1_transfer.json` içine kural olarak ekle.
4. Kontrol et:

```powershell
python tools/validate_content.py
```

```powershell
npm test
```

## Kaçan bir hatayı eklemek

1. Cümleyi `tests/fixtures/student-sentences.txt` dosyasına, beklediğin karar ve düzeltmeyle yaz.
2. Kuralı ekle: genel dil bilgisi `grammar.js`, tek ifadeye özgüyse `guide.json`, Türkçeden çeviriyse `l1_transfer.json`.
3. `npm test` çalıştır. Testler, yeni kuralın projedeki 1000'den fazla doğru cümlede yanlış alarm vermediğini de kontrol eder.

Yanlış alarm görürsen o doğru cümleyi `tests/fixtures/correct-sentences.txt` dosyasına ekle, sonra kuralı daralt.
