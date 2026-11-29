# PC, Android ve iOS kurulumu

Oyun tek kod tabanında çalışır: tarayıcı + WebSocket sunucusu. Ayrıca **PWA** olarak yüklenebilir; yani gerçek uygulama gibi ana ekrana/masaüstüne eklenir.

## Önce şart

Oyunun kalıcı, herkese açık bir HTTPS adresi olmalı:

```text
https://alan-kapma.onrender.com
```

Şu anki `trycloudflare.com` adresi geçicidir; PWA ve mağaza yayını için kullanmayın.

---

## 1) PC — Windows / macOS / Linux

**Opera GX / Chrome / Opera:**

1. Oyun adresini aç.
2. Adres çubuğunun sağındaki **yükle** simgesine tıkla  
   veya menü → **Yılan Simülasyonu → Uygulamayı yükle**.
3. Masaüstünde kısayol oluşur; iki tıklamayla açılır.

Fare kilidi ve klavye kontrolleri (WASD / SHIFT / SPACE) masaüstünde tam çalışır.

---

## 2) Android

**Chrome:**

1. Oyun adresini aç.
2. Sağ üst menü → **Ana ekrana ekle** veya **Uygulamayı yükle**.
3. Ana ekranda yılan ikonu çıkar; dokunarak açılır.

 Oyunda **sanal joystick** (sol altta), **KOŞ** ve **ZIPLA** düğmeleri (sağ altta) otomatik görünür. 3D sunucuda ekranın boş bir yerini parmakla sürükleyerek kamerayı çevirebilirsin.

---

## 3) iOS — iPhone / iPad

**Safari kullanman gerekir** (iOS Chrome PWA yüklemesini desteklemez):

1. Safari’de oyun adresini aç.
2. Alttaki **Paylaş** düğmesine dokun.
3. **Ana Ekrana Ekle** → **Ekle**.

Uygulama ana ekranda yılan ikonuyla açılır. Menüde iOS için otomatik olarak şu ipucu gösterilir:

```text
iOS: Safari → Paylaş → Ana Ekrana Ekle
```

---

## 4) Play Store için Android paketi (AAB)

Bu makinede Java / Android SDK olmadığı için en pratik yol **PWABuilder**:

1. https://www.pwabuilder.com adresine git.
2. Oyun adresini gir: `https://alan-kapma.onrender.com`
3. **Android package** seç → paket bilgilerini doldur:
   - Package id: `com.yilansim.alankapma`
   - App name: `Yılan Simülasyonu: Alan Kapma`
4. İmzalı **AAB** dosyasını indir.
5. Play Console → Uygulama oluştur → App bundle yükle → incelemeye gönder.

Store metinleri `PLAY-STORE.md`, gizlilik politikası `https://SENIN-ADRESIN.com/privacy.html` içinde hazır.

> Not: Render **Free** plan uygulamayı uyuttuğu için ilk açılış yavaş olabilir. Play Store incelemesi için **Starter** plan önerilir.

---

## 5) App Store için iOS paketi (IPA)

IPA oluşturmak için **Mac + Xcode + Apple Developer hesabı ($99/yıl)** gerekir. Bu Windows makinesinde IPA derlenemez.

İki seçenek:

1. **PWA olarak yayınla:** Safari → Ana Ekrana Ekle; App Store gerekmez. Kullanıcılar oyunu yine uygulama gibi kullanır.
2. **Capacitor ile gerçek iOS uygulaması:** Mac veya GitHub Actions (macOS runner) üzerinde:
   ```bash
   npm install @capacitor/core @capacitor/cli @capacitor/ios
   npx cap init "Yılan Simülasyonu" com.yilansim.alankapma --web-dir=public
   npx cap add ios
   npx cap sync
   npx cap open ios
   ```
   Sonrasında Xcode’dan imzalayıp App Store Connect’e yükle.

---

## 6) Çok oyunculu sunucu

PWA sadece arayüzü/offline kabuğu önbelleğe alır. Oyun verisi ve WebSocket bağlantısı her zaman sunucuya gider:

```text
wss://alan-kapma.onrender.com/ws
```

Sunucu kapalıysa menüde bağlantı kesildi uyarısı görünür. Bu normal bir PWA kısıtı değil, oyunun doğal gereksinimidir.
