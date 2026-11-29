# Google Play Store — listeleme metni

Aşağıdaki metinler doğrudan **Google Play Console → Store presence → Store listing** alanlarına kopyalanabilir.

## 1) Uygulama bilgileri

| Alan | İçerik |
|---|---|
| **Uygulama adı** | `Yılan Simülasyonu: Alan Kapma` |
| **Kısa açıklama** | `3D yılan oyunu: iz çiz, şehri boya, gerçek rakiplerle alan kap!` |
| **Kategori** | `Oyun → Strateji` |
| **Etiketler** | `yılan oyunu, yılan simülasyonu, 3D yılan, alan kapma, çok oyunculu, İstanbul, strateji, Chrome, Opera GX` |
| **İçerik derecesi** | `Herkes` (şiddet/kan yok; "ölüm" yalnızca oyun mekaniğidir) |
| **Paket adı önerisi** | `com.yilansim.alankapma` (Play'de başkası almışsa değiştir) |
| **İzin** | Yalnızca `INTERNET` (sunucuya bağlanmak için) |

> Google Play'de ayrı bir "anahtar kelime" alanı yoktur. Etiketler ve yukarıdaki kelimeler açıklamanın içinde doğal olarak geçer.

---

## 2) Tam açıklama

Yılanınla şehri boya! **ALAN KAPMACALI İSTANBUL**, gerçek zamanlı çok oyunculu 3D yılan simülasyonudur. Kendi alanından çıkıp iz çiz; kapalı bir şekil oluşturduğunda içindeki kareleri ele geçir. Rakibin senin izine basarsa **sen ölürsün** — dikkatli manevra yap!

### İKİ AYRI SUNUCU

- **SERVER 1 — 2D üstten:** Perspektifsiz, sade ve hızlı görünüm. WASD ekran eksenine göre hareket eder; fare tekerleği yakınlaştırır.
- **SERVER 2 — 3D normal:** Kamera derinliği, fare ile kamera döndürme ve zıplama hissi korunur.

Her sunucuda **100 × 150 ızgara, 15.000 kare** ve birbirinden bağımsız kalıcı dünya vardır. Oyuna başlarken kendi renginde **5 karelik** bir alanda doğarsın.

### NASIL OYNANIR

- **WASD** ile hareket et.
- **SHIFT** ile koş, **SPACE** ile zıpla (3D modda).
- Fare ile kamerayı döndür, tekerlekle yakınlaş (3D modda).
- Kendi renginin dışına çıkınca iz bırakırsın. Geri dönüp çevreyi kapatınca içindeki kareler senin olur.
- Binaların ve mağazaların içine giremezsin. **AVM, ŞOK, A101 ve BİM** yolları daraltır.

### ÖZELLİKLER

- Gerçek oyuncularla WebSocket üzerinden anlık yarış.
- Yılan gibi uzayan gövde: **10 kare = 1 ek halka**, en fazla 26 halka.
- İz üzerine basma kuralı: iz sahibi ölür, güvenli noktaya döner ve **1,2 saniye** dokunulmazlık kazanır. Kazanılan kareler kaybolmaz.
- SQLite sayesinde ele geçirdiğin kareler sunucuda korunur.
- Deniz, vapur ve köprü yok; tamamen şehir haritası.
- 4 mağaza + 11 ev, parklar, ağaçlar ve martılar.
- Ücretsizdir, reklam yoktur, satın alma yoktur.

Adını ve rengini seç, sunucunu belirle, oyna!

---

## 3) "Yeni neler var" metni

İlk sürüm: iki bağımsız sunucu eklendi (SERVER 1'de sade 2D üstten görünüm, SERVER 2'de 3D normal kamera). Yılan gövdesi, iz çizme, kapalı alan kapma, mağaza çarpışmaları, kalıcı kareler ve iz üzerine basma ölüm kuralı hazır.

---

## 4) Ekran görüntüsü açıklamaları

1. `Yılanınla şehri boya — gerçek zamanlı 3D mod`
2. `SERVER 1: sade 2D üstten görünüm`
3. `İz çiz, kapalı alanı yakala`
4. `AVM, ŞOK, A101 ve BİM ile şehir haritası`
5. `Canlı oyuncular, HUD ve ele geçirilen kareler`

> En az 2, önerilen 4–8 ekran görüntüsü yükle. 16:9 oranı ve 320 px üzeri kısa kenar kullan.

**Oyun fotoğrafı:** `public/assets/game-photo.jpg` (Pinterest pinindeki görsel). Bu dosya menüde **yalnızca oyun fotoğrafı** olarak, ayrıca sayfanın `og:image` / `twitter:image` önizlemesinde kullanılır. Oyuncu profili/HUD alanıyla ilgisi yoktur. Play Console'da **Feature graphic** için 1024 × 500 px'e kırpılmış hâlini yükle; **App icon** için yılan ikonunu (`public/assets/snake.svg`) koru.

> Telif notu: Görsel Pinterest'teki bir Pin'den alındı. Mağazada yayınlamadan önce görselin sahibinden izin al veya telifsiz bir görselle değiştir.

---

## 5) Gizlilik politikası

Play Console **Privacy policy** alanına kalıcı adresini gir, örnek:

`https://SENIN-DOMAININ.com/privacy.html`

Bu projede hazır şablon: `public/privacy.html`. Yayına almadan önce içindeki `destek@example.com` adresini kendi e-postanla değiştir.

Kısaca: oyun e-posta/telefon istemez, reklam ve analiz SDK'sı kullanmaz. Oyuncu adı ve rengi cihazda `localStorage` ile saklanır; oturum boyunca sunucuda tutulur. Ele geçirilen kareler SQLite veritabanında kalıcı olarak saklanır. Yazı tipi için Google Fonts isteği yapılabilir.

---

## 6) Yayın öncesi kontrol listesi

- [ ] Google Play Developer hesabı açıldı (ücretli, tek seferlik).
- [ ] Oyun kalıcı bir HTTPS adresinde yayında (`trycloudflare.com` geçici olduğu için uygun değil).
- [ ] Imzalı **AAB** dosyası hazır ve paket adı benzersiz.
- [ ] Uygulama adı 30 karakterden kısa, kısa açıklama 80 karakterden kısa.
- [ ] En az 2 ekran görüntüsü yüklendi.
- [ ] Gizlilik politikası URL'i açılıyor.
- [ ] İçerik derecesi anketinde **Herkes** seçildi.
- [ ] Veri güvenliği bölümünde "reklam yok, analiz yok, kişisel veri toplanmıyor" beyan edildi.
- [ ] Test cihazında sunucuya bağlanılıp SERVER 1 ve SERVER 2 açıldı.

---

## 7) Karakter sayıları (Play sınırları)

- Uygulama adı: **29 / 30** karakter (sınır: 30).
- Kısa açıklama: **63 / 80** karakter (sınır: 80).
- Tam açıklama: yaklaşık **1506 / 4000** karakter (sınır: 4000).
- Yeni neler var: **~290 / 500** karakter (sınır: 500).

Doğrulamak için:

```bash
node -e "const t='Yılan Simülasyonu: Alan Kapma', k='3D yılan oyunu: iz çiz, şehri boya, gerçek rakiplerle alan kap!'; console.log('ad:',t.length,'/30  kısa:',k.length,'/80')"
```
