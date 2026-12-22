# Beyond Words — Yayına Alma Rehberi (adım adım)

Bu rehber, uygulamayı **ücretsiz** Firebase Spark planıyla internete koymayı anlatır.
Sonunda uygulamanız `https://<proje-kimliği>.web.app` adresinde çalışır ve telefonlara "uygulama gibi" yüklenebilir.
**Kredi kartı gerekmez, hiçbir adımda faturalandırma (Blaze) açmayın.**

> Firebase konsolundaki menü adları zaman zaman değişebilir. Bir düğmeyi bulamazsanız, sayfadaki arama
> kutusuna adını (ör. "App Check") yazın.

---

## 0. Gerekenler

- Bir Google hesabı
- Bilgisayarda **Node.js** ve **Firebase CLI** (`firebase --version` komutu bir sürüm numarası yazmalı).
  Kurulu değilse: `npm install -g firebase-tools`
- **Python 3** (yalnızca yerel test için)
- Komutları **proje klasöründe** (bu dosyanın bir üst klasörü) çalıştırın.

---

## 1. Firebase projesi oluşturun (Spark — ücretsiz)

1. https://console.firebase.google.com adresine gidin → **Proje oluştur** (Create a project).
2. Bir ad verin, ör. `beyond-words`. Altında görünen **proje kimliğini (project ID)** not alın
   (ör. `beyond-words-1a2b3`). Uygulamanın adresi bu kimlikten oluşur.
3. Google Analytics sorulursa **kapalı** bırakabilirsiniz (gerekmiyor).
4. Proje açılınca sol alttaki plan adının **Spark** olduğundan emin olun. "Upgrade / Blaze" düğmelerine basmayın.

## 2. Web uygulaması ekleyin ve ayarları `config.js`'e kopyalayın

1. Proje ana sayfasında **</>** (Web) simgesine tıklayın → uygulama adı: `Beyond Words`.
   "Firebase Hosting'i de kur" kutusunu işaretlemeniz gerekmez (CLI ile yapacağız).
2. Ekranda şuna benzer bir kod çıkar:

```js
const firebaseConfig = {
  apiKey: "AIza...",
  authDomain: "beyond-words-1a2b3.firebaseapp.com",
  projectId: "beyond-words-1a2b3",
  storageBucket: "beyond-words-1a2b3.firebasestorage.app",
  messagingSenderId: "1234567890",
  appId: "1:1234567890:web:abc123"
};
```

3. `public/js/config.js` dosyasını açın ve `FIREBASE_CONFIG = null` satırını şöyle değiştirin
   (süslü parantezin içini kendi değerlerinizle doldurun):

```js
export const FIREBASE_CONFIG = {
  apiKey: "AIza...",
  authDomain: "beyond-words-1a2b3.firebaseapp.com",
  projectId: "beyond-words-1a2b3",
  storageBucket: "beyond-words-1a2b3.firebasestorage.app",
  messagingSenderId: "1234567890",
  appId: "1:1234567890:web:abc123"
};
```

> Bu değerler **gizli değildir**; web sitelerinde herkes görebilir. Verileri `firestore.rules` ve App Check korur.
> Daha sonra bu ayarlara konsolda ⚙️ **Proje ayarları → Genel → Uygulamalarınız** bölümünden tekrar ulaşabilirsiniz.

## 3. Firestore veritabanını oluşturun

1. Sol menü → **Firestore Database** → **Veritabanı oluştur** (Create database).
2. Sorulursa **Standard edition** seçin.
3. Konum (location): Türkiye'ye yakın bir Avrupa konumu seçin, ör. **`eur3 (Europe)`** veya **`europe-west3 (Frankfurt)`**.
   ⚠️ Konum sonradan **değiştirilemez**.
4. Güvenlik kuralları için **Production mode** (üretim modu) seçin. (Gerçek kurallarımızı 6. adımda yükleyeceğiz;
   o zamana kadar her şey kapalıdır, bu doğru.)

## 4. Öğretmen girişi (Authentication)

1. Sol menü → **Authentication** → **Başlayın** (Get started).
2. **Sign-in method** sekmesi → **E-posta/Şifre** (Email/Password) → **Etkinleştir** → Kaydet.
   ("E-posta bağlantısı / şifresiz giriş" seçeneğini açmayın.)
3. **Users** sekmesi → **Kullanıcı ekle** (Add user) → öğretmenin e-posta adresini ve güçlü bir şifre girin.
   Öğrenciler hesap **açmaz**; yalnızca bu öğretmen hesabı vardır.
4. Proje klasöründeki **`firestore.rules`** dosyasını açın ve şu satırı bulun:

```
      return ["ogretmen@example.com"];
```

   Kendi öğretmen e-postanızla değiştirin (**küçük harflerle**), ör.:

```
      return ["ayse.ogretmen@example.com"];
```

   Birden fazla öğretmen: `["birinci@example.com", "ikinci@example.com"]`.

5. (Önerilir) Başkalarının kendi kendine hesap açmasını kapatın: **Authentication → Settings → User actions**
   bölümü varsa **"Enable create (sign-up)"** kutusunun işaretini kaldırın. Öğretmen hesabını konsoldan
   eklediğiniz için bu sizi etkilemez.

> ⚠️ Öğretmen e-postasını `firestore.rules`'a yazmadan **önce** 3. maddedeki kullanıcıyı mutlaka oluşturun.

## 5. App Check (isteğe bağlı)

**Bu adımı atlayabilirsiniz, uygulama onsuz tam çalışır.** App Check, veritabanına yalnızca sizin sitenizden yazılmasını
sağlayan ek bir korumadır. Site herkese açılacaksa eklemek iyi olur.

1. **reCAPTCHA v3 anahtarı alın:** https://www.google.com/recaptcha/admin/create adresine gidin
   (Google sizi Google Cloud'daki reCAPTCHA sayfasına yönlendirebilir; ikisi de olur).
   - Tür: **Score based (v3)** / **Puana dayalı (v3)**
   - Alan adları (domains), her satıra bir tane:
     - `<proje-kimliği>.web.app` (ör. `beyond-words-1a2b3.web.app`)
     - `<proje-kimliği>.firebaseapp.com`
   - Gönderin. İki anahtar verilir: **site key** (site anahtarı) ve **secret key** (gizli anahtar).
2. Firebase konsolu → **App Check** → **Apps** sekmesi → web uygulamanız → **reCAPTCHA** → **secret key**'i yapıştırın → Kaydet.
3. `public/js/config.js` içinde **site key**'i yazın (gizli anahtarı DEĞİL):

```js
export const APP_CHECK = { siteKey: "6Lc...site-key...", provider: "recaptcha-v3", debug: false };
```

4. 6. adımdaki yayından sonra **App Check → APIs** sekmesinde isteklerin "doğrulanmış" göründüğünü kontrol edin.
5. (Sonra) **Cloud Firestore** için **Enforce** (Zorunlu kıl) açabilirsiniz. Önce App Check sayfasındaki
   "doğrulanmış istek" oranının ~%100 olduğunu birkaç gün izleyin; aksi halde bazı öğrencilerin verisi gönderilemez.

### Bilgisayarınızda (localhost) denemek için debug token

`localhost`'ta reCAPTCHA çalışmaz; bunun yerine **debug token** kullanılır. Uygulama localhost'ta debug modunu
**kendisi açar**:

1. Yerel sunucuyu başlatın (9. adım), sayfayı açın, tarayıcıda **F12 → Console** sekmesine bakın.
2. `App Check debug token: xxxxxxxx-xxxx-...` şeklinde bir satır görürsünüz; kopyalayın.
3. Firebase konsolu → **App Check → Apps** → web uygulamanızın yanındaki **⋮** menüsü → **Manage debug tokens**
   → **Add debug token** → yapıştırın → Kaydet.
4. Bu token bir şifre gibidir: kimseyle paylaşmayın, işiniz bitince silebilirsiniz.

## 6. Yayınlama (Firebase CLI)

Proje klasöründe sırasıyla:

```powershell
firebase login
```

(Zaten giriş yaptıysanız "Already logged in" der; sorun değil.)

```powershell
firebase use --add
```

Listeden projenizi seçin; takma ad (alias) sorulunca `default` yazın. Bu, klasörde `.firebaserc` dosyası oluşturur.

```powershell
firebase deploy --only hosting,firestore
```

Bu komut:
- `public/` klasörünü **Hosting**'e yükler,
- `firestore.rules` (güvenlik kuralları) ve `firestore.indexes.json` (öğretmen panelinin sorgu dizini) dosyalarını yükler.

Sonunda `Hosting URL: https://<proje-kimliği>.web.app` yazar. 🎉
Dizin (index) oluşması birkaç dakika sürebilir; bu sürede öğretmen panelinde "dizin eksik" uyarısı görülebilir.

> Kuralları yayından önce denemek isterseniz: konsol → **Firestore → Rules** → **Rules Playground**.
> Otomatik kural testleri `tests/rules/` klasöründedir (Java 21 veya üstü gerekir).

Sadece kuralları güncellemek için: `firebase deploy --only firestore:rules`
Sadece siteyi güncellemek için: `firebase deploy --only hosting`

## 7. Kullanım: adres ve telefona yükleme

Uygulama adresi: **`https://<proje-kimliği>.web.app`** (ör. `https://beyond-words-1a2b3.web.app`).
Bu adresi öğrencilerle paylaşın (QR kod da yapabilirsiniz).

**Android (Chrome):**
1. Adresi Chrome ile açın.
2. Uygulamadaki **"Uygulamayı yükle"** düğmesine basın, ya da sağ üstteki **⋮** menüsünden
   **"Uygulamayı yükle"** / **"Ana ekrana ekle"** seçin → **Yükle**.
3. Ana ekranda "Beyond Words" simgesi çıkar; oradan açınca tam ekran uygulama gibi çalışır.

**iPhone / iPad (Safari):**
1. Adresi **Safari** ile açın.
2. Alttaki **Paylaş** düğmesine (yukarı ok olan kare) basın.
3. Listeyi kaydırıp **"Ana Ekrana Ekle"**yi seçin → **Ekle**.

İlk açılış **internetle** yapılmalıdır. Sonrasında uygulama internetsiz de açılır; internetsizken yapılan
çalışmalar telefonda saklanır ve internet gelince otomatik gönderilir. Cümle kontrolü internetsiz de aynı şekilde çalışır.

## 8. Maliyet ve ücretsiz sınırlar

Her şey **Spark (ücretsiz) planı** içindedir. Spark planında kart tanımlı olmadığı için **sürpriz fatura olamaz**;
bir sınır aşılırsa o hizmet o gün için durur, para çekilmez. (Sınırlar Google tarafından değiştirilebilir;
güncel değerleri konsolda **Usage and billing** sayfasında görebilirsiniz.)

| Hizmet | Ücretsiz sınır (yaklaşık) | Bu proje için |
|---|---|---|
| Hosting | 10 GB depolama, günde 360 MB aktarım | Uygulama ~1–2 MB; ilk açılıştan sonra telefon önbelleğinden açılır |
| Firestore | 1 GiB depolama; günde 50.000 okuma, 20.000 yazma | 30 öğrenci × günde ~100 kayıt ≈ 3.000 yazma |
| Authentication | E-posta/şifre ücretsiz | Sadece öğretmen hesabı |
| App Check (reCAPTCHA v3) | Ayda ~10.000 değerlendirme ücretsiz | Token saatlerce geçerli; az değerlendirme harcanır |

- **Öğretmen paneli** her açılışta tüm kayıtları okur (her kayıt = 1 okuma). Ör. 10.000 kayıt varsa bir açılış
  10.000 okuma eder; günde birkaç kez açmak sorun değildir.
- **Cümle kontrolü** öğrencinin cihazında çalışır; kotası, anahtarı ve ücreti yoktur.
- **Gizlilik:** Öğrenciler yalnızca kod (ör. `OGR-07`) kullanır. Cümleler başka bir şirkete gönderilmez, yalnızca projenin kendi
  veritabanına yazılır. Yine de cümlelerine **ad, okul, telefon gibi kişisel bilgi yazmamalarını** söyleyin.

## 9. Bilgisayarda yerel test

```powershell
python -m http.server 8080 --directory public
```

Tarayıcıda **http://localhost:8080** adresini açın. Durdurmak için terminalde `Ctrl + C`.

- `FIREBASE_CONFIG = null` iken uygulama **tamamen yerel** çalışır: Firebase yüklenmez, internet gerekmez,
  kayıtlar tarayıcıda (localStorage) kalır. Tasarım ve içerik denemeleri için idealdir.
- `FIREBASE_CONFIG` doluysa localhost'tan gerçek Firestore'a yazar; denemelerde hiçbir öğrenciye verilmemiş bir kod kullanın.
- Service worker dosyaları önbelleğe alır. Kodu değiştirdiğinizde eski hali görürseniz: F12 → **Application** →
  **Service Workers** → **Update on reload** kutusunu işaretleyin (ya da sayfayı iki kez yenileyin).
- Otomatik testler (JavaScript): `node --test "tests/**/*.test.js"`. Python araçlarının testleri için `tools/` klasörüne bakın (`python -m unittest`).

## 10. Güncelleme yayınlamak

1. `public/js/config.js` → `APP_VERSION`'ı artırın (ör. `"0.1.0"` → `"0.1.1"`).
2. `public/sw.js` → en üstteki `CACHE_VERSION`'ı aynı yapın (`"bw-v0.1.1"`). (Testler ikisinin aynı olmasını kontrol eder.)
3. `firebase deploy --only hosting`
4. Telefonlar yeni sürümü, uygulama tamamen kapatılıp tekrar açıldığında alır.

## Sorun giderme

| Belirti | Olası neden / çözüm |
|---|---|
| Öğretmen: "Bu verileri görme yetkiniz yok" | `firestore.rules`'taki e-posta, giriş yapılan e-postayla aynı mı (küçük harf)? Değiştirdikten sonra `firebase deploy --only firestore:rules` çalıştırdınız mı? |
| Öğretmen: "Firestore dizini eksik" | `firebase deploy --only firestore:indexes` çalıştırıp birkaç dakika bekleyin. |
| Öğrenci kayıtları panelde yok | Öğrencinin telefonu internete bağlandı mı? Kayıtlar internet gelince gönderilir. `config.js` dolu ve yayınlanmış mı? |
| Güncelleme sonrası eski sürüm görünüyor | `CACHE_VERSION`'ı artırdınız mı? Uygulamayı tamamen kapatıp açın. |
| "E-posta/şifre ile giriş etkin değil" | 4. adımdaki Email/Password sağlayıcısını etkinleştirin. |
