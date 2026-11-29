# ALAN KAPMACALI İSTANBUL — Online 3D Multiplayer

Opera GX (veya Chromium tabanlı herhangi bir tarayıcı) için Three.js + WebSocket + SQLite ile yazılmış, **gerçekten oynanabilir** alan ele geçirme oyunu. Harita; şehir blokları, yollar, parklar, AVM / ŞOK / A101 / BİM mağazaları ve martılarla prosedürel üretilen gerçek bir 3D dünyadır. Oyuncular yılan gibi uzayan gövdelerle dolaşır; binaların içine girilemez.

---

## 1) Hızlı başlatma (bu bilgisayarda)

1. `BASLAT.bat` dosyasına çift tıkla.
2. Opera GX otomatik açılır: **http://localhost:4173**
3. Menüde adını yaz, rengini seç, **SERVER 1** veya **SERVER 2**'ye tıkla ve **SUNUCUYA GİR**.

> Node.js kurmana gerek yok: taşınabilir Node.js `runtime/` klasöründedir.
> Aynı ağdaki cihazlar `http://BU-BILGISAYARIN-IP:4173` adresiyle bağlanabilir.

## 2) Gerçek internet adresi

### Seçenek A — Ücretsiz, hesapsız (hızlı test)
`ONLINE-BASLAT.bat` dosyasına çift tıkla. `cloudflared` bir tünel açar ve konsolda şuna benzer bir adres gösterir:

```
https://rastgele-kelime-123.trycloudflare.com
```

O adresi Opera GX'te aç; bağlantıyı arkadaşlarınla paylaş. **Not:** Ücretsiz geçici tünelin adresi her açılışta değişir; bilgisayar kapanınca sunucu durur.

### Seçenek B — Kalıcı adres (önerilen)
Proje zaten konteynerize edilmiştir. `Dockerfile` / `docker-compose.yml` ile herhangi bir VPS, Render, Railway, Fly.io veya benzeri platforma dağıtabilirsin:

```bash
docker compose up -d --build
```

Ardından platformun alan adını (ör. `https://alan-kapma.example.com`) tarayıcıya yazman yeterlidir. WebSocket bağlantısı aynı alan adı üzerinden `wss://.../ws` olarak kurulur; ek ayar gerekmez. `PORT` ortam değişkeniyle port değiştirilebilir.

### Tarayıcılarda "yılan simülasyonu" aramasıyla çıkması

Oyunun başlığı, açıklaması, anahtar kelimeleri, yılan favicon'u, `manifest.webmanifest`, JSON-LD oyun şeması ve dinamik `robots.txt` / `sitemap.xml` çıktısı hazır. Yani sayfa arama motorları için doğru şekilde etiketlendi.

**Önemli:** Google/Opera aramasında gerçekten listelenmesi için oyunun **herkese açık ve kalıcı bir adreste** yayında olması gerekir. Geçici `trycloudflare.com` adresi her açılışta değiştiği için arama motorları onu güvenilir şekilde indeksleyemez. Kalıcı bir domaine dağıttıktan sonra:

1. `https://alan-kapma.example.com/sitemap.xml` adresinin açıldığını kontrol et.
2. Google Search Console ve Bing Webmaster Tools'a siteyi ekle, sitemap'i gönder.
3. Birkaç gün içinde "yılan simülasyonu", "3D yılan oyunu" gibi sorgularda çıkabilir.

Tarayıcıda sekme simgesinde yılan, HUD'daki **KARELER** sayacının yanında da yılan ikonu görünür. `BASLAT.bat` sırayla **Opera GX → Opera → Google Chrome → varsayılan tarayıcı** açar.

### Google Play Store

`PLAY-STORE.md` dosyası; uygulama adı, kısa/tam açıklama, kategori, etiketler, "yeni neler var" metni, ekran görüntüsü açıklamaları, gizlilik politikası ve yayın öncesi kontrol listesini içerir. Metinler Play Console alanlarına doğrudan kopyalanabilir. Gizlilik politikası şablonu `public/privacy.html` adresinde hazırdır; yayından önce içindeki örnek e-postayı değiştir. Pinterest'te verilen görsel `public/assets/game-photo.jpg` olarak indirildi ve menüde **yalnızca oyun fotoğrafı** olarak, ayrıca sayfa önizlemesinde kullanılıyor. Oyuncu profili kartı kaldırıldı.

### PC, Android ve iOS

Oyun PWA olarak paketlendi: `public/sw.js`, PNG uygulama ikonları, `apple-touch-icon` ve menüde **PC / TELEFONA KUR** düğmesi eklendi. Kurulum adımları ve mağaza paketleme notları `APP-KURULUM.md` dosyasında. Android için PWABuilder ile AAB üretilebilir; gerçek iOS IPA derlemesi için Mac/Xcode gerekir, bu Windows makinesinde yapılamaz.

---

## 3) Kontroller

| Tuş | İşlev |
|---|---|
| `W` `A` `S` `D` | İleri / sol / geri / sağ |
| `Mouse` | Kamera (önce ekrana tıkla, `ESC` ile bırak) |
| `SHIFT` | Hızlı koş |
| `SPACE` | Zıpla |
| `Mouse Wheel` | Kamera mesafesi |
| `ESC` | Fare kilidini bırak / çıkış menüsü |

## 4) Alan ele geçirme

- Her oyuncuya girişte kendi renginde **5 karelik** başlangıç alanı verilir (merkez + 4 komşu); oyuncu tam olarak bu 5 karenin ortasında doğar. İki sunucu da aynı kuralı kullanır.
- Kendi alanından çıkınca arkasında rengiyle bir **iz** çizilir; iz diğer oyunculara da görünür.
- Tekrar kendi alanına dönüldüğünde iz kapanır ve **kapalı şeklin içindeki tüm kareler** oyuncuya geçer.
- **Başka bir oyuncu aktif izine basarsa izi çizen oyuncu ölür**: iz silinir, oyuncu güvenli bir başlangıç noktasına ışınlanır ve 1.2 saniye dokunulmazlık kazanır. Kazanılmış kareler kaybolmaz.
- Çok küçük izler (çevre/alan eşiği altında) alan kazandırmaz; şekil kapanmadan kare verilmez.
- Kazanılan kareler SQLite veritabanına yazılır; sunucu yeniden başlasa da korunur.
- Üstteki HUD kare sayısını ve yüzdeyi, sağ alttaki mini harita tüm oyuncuların alan/izlerini gösterir.

## 5) Sunucular ve harita

| Sunucu | Görünüm | Kare | Izgara | Dünya |
|---|---|---|---|---|
| SERVER 1 | **2D üstten** (perspektifsiz) | 62500 | 250 × 250 | 250 × 250 birim |
| SERVER 2 | **3D normal** (kamera + derinlik) | 62500 | 250 × 250 | 250 × 250 birim |

SERVER 1'de kamera doğrudan yukarıdan bakar; WASD ekran eksenine göre hareket eder, fare tekerleği yakınlaştırır. SERVER 2 ise önceki 3D kamera, fare ile kamera döndürme ve zıplama görünümünü korur. Fizik, çarpışma ve alan kapma kuralları iki sunucuda da aynıdır.

**Şehir düzeni:** Kare boyutu **1 birim**; iki sunucu da **250 × 250 kare** ızgara kullanır (62500 kare). Harita karedir; deniz, kıyı, vapur ve 15 Temmuz Köprüsü kaldırıldı; menüdeki köprü/su görselleri de temizlendi. Yerlerine geniş şehir yolları, parklar ve mağazalar (AVM, ŞOK, A101, BİM) eklendi. Başlangıç alanı 5 karedir (merkez + 4 komşu); oyuncular haritanın merkezinden doğar.

**Bina çarpışması:** Şehir planı `shared/city.js` içinde tek bir tohumla üretilir; sunucu çarpışmayı, istemci aynı geometriyi çizer. Oyuncunun 1.1 birimlik gövdesi bina kutularına değdiğinde kaydırılarak dışarı itilir; bu doğrulama sunucuda yapılır, istemci aynı hesabı tahmin için kullanır. Mağazaların içine de girilemez.

İki sunucu tamamen bağımsızdır: ayrı oyuncu listeleri, ayrı alan tabloları ve ayrı anlık görüntüler (snapshot) vardır. Kare sayısını değiştirmek için `shared/config.js` içindeki `cols/rows/tileSize` değerlerini düzenlemen yeterlidir.

### Yılan oyuncular ve performans
Her oyuncu yılan gibi uzayan bir gövdeyle oynanır: baş, gözler, dil ve arkadan takip eden halkalar. Kapladıkça gövde büyür (10 kare = 1 ek halka, en fazla 26 halka). İz bırakma ve alan kapma bu gövdenin hareketiyle çalışır.

FPS sınırı **kaldırıldı**: oyun artık tarayıcının `requestAnimationFrame` hızında (monitör 120/144 Hz ise 120/144 FPS) render ediyor. Gölgeler ve antialias kapalı, piksel oranı 1'e sabitlendi, ağaç 70→40, martı 10→5, iz tamponu 900→600 noktaya indirildi, alan dokusu 12→8 piksel/kare ve mini harita güncellemesi 5→3 Hz oldu. Bina/çatı/ağaç/yol çizgileri `InstancedMesh` ile çiziliyor. Gerçek FPS üstteki HUD'da görünür.

## 6) Teknik yapı

- `server/index.js` — HTTP + WebSocket (`ws`) sunucusu, oturum yönetimi, 20 Hz fizik / 10 Hz snapshot.
- `server/world.js` — **sunucu tarafında** hareket, sınır, hız, zıplama ve alan doğrulaması; nokta-içinde-çokgen ile kare doldurma.
- `server/db.js` — `node:sqlite` ile kalıcı `data/game.db` (oyuncular, kareler, alan kayıtları).
- `public/js/game.js` — Three.js sahnesi, istemci tahmini (prediction), kamera, animasyon, FPS.
- `shared/city.js` — sunucu ve istemcinin ortak kullandığı şehir planı + bina çarpışması.
- `public/js/map.js` — şehir yolları, binalar, mağaza tabelaları, parklar ve martılar.
- `public/js/avatar.js` — yılan başı, gövde halkaları, gözler, dil ve isim etiketi.
- `public/js/territory.js` — kare boyama dokusu ve mini harita.
- İstemci pozisyon **göndermez**; sadece tuş durumu ve kamera yönünü gönderir. Yetkili konum sunucudur.
- Teleport/iz sömürüsüne karşı: mesafe örnekleme, minimum çevre/alan, iz uzunluğu sınırı, Capture cooldown'u ve mesaj hızı sınırı vardır. İz çarpışması (nokta→parça mesafesi) ve ölüm/ışınlanma da **sunucuda** hesaplanır; istemci sadece `death` olayını oynatır.

## 7) Performans

- `InstancedMesh` ile bina/ağaç/çatı grupları, 1024 px gölge haritası, pixel ratio üst sınırı 1.6.
- Shader tabanlı su ve gökyüzü; 10 Hz ağ güncellemesi + istemci enterpolasyonu.
- Düşük donanımlı Opera GX'te gölgeleri kapatmak için `game.js` içinde `this.renderer.shadowMap.enabled = false` yapılabilir.

## 8) Otomatik testler

Sunucu çalışırken:

```bash
runtime\node-v26.13.1-win-x64\node.exe tools\test-game.js
runtime\node-v26.13.1-win-x64\node.exe tools\test-capture.js
```

Bunlar WS katılımını, iki sunucunun ayrılığını, hareketi, alan kaplamayı ve veritabanı kalıcılığını doğrular.

## 9) Sorun giderme

- **Port dolu:** `set PORT=4174` ile `BASLAT.bat`'i çalıştır (veya `docker compose` portunu değiştir).
- **Tarayıcı açılmıyor:** Opera GX'te adres çubuğuna `http://localhost:4173` yaz.
- **Fare kilidi gelmiyor:** Oyun ekranına bir kez tıkla; bazı otomasyon pencerelerinde kilidin çalışması engellenir.
- **Verileri sıfırlamak:** `data/game.db` dosyasını sil ve sunucuyu yeniden başlat.
