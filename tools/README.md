# Beyond Words: Python araçları

İçerik dosyalarını kontrol eden ve uygulama ikonlarını üreten iki betik.

- **Gereken:** Python 3.11 veya üstü. Yalnızca `make_icons.py` için Pillow gerekir.
- **Komutlar proje ana klasöründen** çalıştırılır.
- Dosyalar UTF-8'dir. Kurallar [docs/contracts.md](../docs/contracts.md) dosyasındadır (§2 metin normalleştirme
  ve kalıplar, §3 içerik dosyaları).

> Araştırma sürdüğü için analiz betikleri ve testin gerçek soruları bu repoda yoktur.
> `public/data/test.json` uydurma sorulardan oluşan kısa bir örnektir.

## `validate_content.py`: içerik doğrulama

```powershell
python tools/validate_content.py
```

`public/data` içindeki `expressions.json`, `l1_transfer.json`, `test.json`, `sus.json`, `extra.json` ve `course.json`
dosyalarını kontrol eder. Her kontrol için ✓ / ✗ satırı yazar. ⚠ satırları uyarıdır (çalışmayı durdurmaz),
ℹ satırları bilgidir. Başka bir klasör için: `--data <klasör>`.

Kontrol edilenlerden bazıları:

- **Kimlikler:** `e01`, `ta01`, `tb01`, `sus01`…, alıştırmalar `e02p1` / `e02p2`; tekrar yok.
- **Sabit değerler:** category, level, similarity, group; soru cevabının indeksi; tekrar eden seçenek.
- **Kalıplar:** derleniyor mu, JavaScript ile Python'da farklı çalışan bir yapı var mı, `match.positive` cümlelerinin hepsi
  eşleşiyor mu, `match.negative` cümlelerinin hiçbiri eşleşmiyor mu, en az bir diyalog satırı eşleşiyor mu.
- **Cevap sızıntısı:** alıştırma ve Bölüm B durumları (Türkçe + İngilizce) ifadenin kendisini içermemeli; test soruları
  derslerde kullanılmamalı.
- **Türkçeden çeviri kuralları:** olumlu/olumsuz örnekler ve **yanlış alarm** kontrolü. Kurallar ifade metinlerinde,
  diyaloglarda ve doğru örnek cümlelerde tetiklenmemeli.
- **Dersler:** her ifade tam bir bölümde mi, hikâyede beş ifade de geçiyor mu, kartlar tam mı.

`test.json` içinde `"sample": true` varsa her ifade için soru aranmaz.

Çıkış kodu: hata yoksa `0`, en az bir hata varsa `1`.

## `make_icons.py`: ikonlar

```powershell
python tools/make_icons.py
```

`public/icons/` içindeki dört PNG dosyasını üretir.

## Testler

```powershell
python -m unittest discover -s tools/tests -t .
```

`tools/tests/fixtures/` içindeki içerik uydurmadır ve `fixture_builder.py` ile üretilir (30 "renk + hayvan" ifadesi).
Değiştirirseniz JSON'ları yeniden üretin: `python tools/tests/fixtures/fixture_builder.py`.

## Teknik notlar

- `common.normalize()` JavaScript'teki `normalize()` ile birebir aynı çalışır: NFC →
  tırnakları birleştir → küçük harf → `İ`/`ı` düzeltmesi (`i̇` → `i`, `ı` → `i`) →
  boşlukları tek boşluğa indir (JavaScript'in `\s` kümesiyle).
- Kalıplar Python'da `re.IGNORECASE | re.ASCII` ile derlenir: JavaScript `i` bayrağıyla
  (`u` olmadan) `\w` ve `\b` yalnızca ASCII harfleri tanır; `re.ASCII` aynı davranışı sağlar.
  Python'a özgü yapılar (atomik grup, sahiplenici niceleyici, `\Z`, `{,n}`) da reddedilir.
