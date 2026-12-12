# seslisticker

## Stickerpop arşivi

Node.js 24, FFmpeg ve FFprobe kurulu olmalı. Windows'ta `arsiv.bat` dosyasını çalıştırın veya `npm ci` ile paketleri kurup `npm run platform` komutunu çalıştırın.

[Arşiv](http://127.0.0.1:3040) ve [yönetim paneli](http://127.0.0.1:3040/admin) yerel bilgisayarda açılır. Yönetim için başlangıçta terminalde gösterilen geçici parolayı kullanın. Sabit parola için `ADMIN_PASSWORD` ortam değişkenini ayarlayın.

Videolar ve SQLite veritabanı `archive-data/` altında saklanır. Yükleme sınırı video başına 32 MB ve 30 saniyedir. Videoları yönetimde “Yayında” olarak kaydedince arşivde görünürler. Misafirler yüklemelerini aynı tarayıcıda Hesabım sayfasından izleyebilir. Battle oylaması, takip ve koleksiyon oluşturma üyelik gerektirir.

## 🔊 WP Sesli Sticker Botu & Web Stüdyosu

WhatsApp'taki videoları (veya bilgisayarınızdaki video/görsel + ses dosyalarını) WhatsApp'ın yeni **Sesli Çıkartma (Sound Sticker)** formatına (`512x512` Animasyonlu `WebP` + `EXIF 0x5741 sound-sha256` + `48kHz Opus` + `Protobuf Field 134`) çevirip doğrudan sohbete gönderen araç.

## 📋 Gereksinimler (İlk Kurulum İçin)

Bilgisayarınızda **Node.js (v20+)** ve **FFmpeg** kurulu olmalıdır. Kurulu değilse Windows'ta **Komut İstemi (CMD)** veya **PowerShell** açıp şu iki komutla saniyeler içinde kurabilirsiniz:

```powershell
winget install OpenJS.NodeJS.LTS
winget install Gyan.FFmpeg
```
*(Kurulumdan sonra açık pencereleri kapatıp `baslat.bat`'ı çalıştırın.)*

## 🚀 Çalıştırma

1. Klasördeki **`baslat.bat`** dosyasına çift tıklayın *(ilk açılışta gerekli paketleri otomatik indirir)*.
2. Otomatik açılan **`http://localhost:3030`** adresindeki QR kodu telefonunuzdan (**WhatsApp > Bağlı Cihazlar > Cihaz Bağla**) okutun.

## 💬 WhatsApp İçinden Kullanım

- **Videoyu Yanıtlayarak:** Herhangi bir sohbetteki videoyu yanıtlayıp `.s` veya `!sticker` yazın — videoyu orijinal sesiyle sesli stickera çevirip sohbete gönderir.
- **Kendime Mesaj (Otomatik Mod):** Kendi numaranıza (*Kendime Mesaj*) attığınız videolar komut yazmanıza gerek kalmadan otomatik sesli stickera çevrilir.
- **Tam Kare Kırpma:** `.s kare`
- **Süre Kesme (örn. 2. saniyeden 5 saniye):** `.s 2 5`
- **Fotoğrafa Ses Ekleme:** Sohbete bir fotoğraf gönderin, ardından bir sesli mesajı yanıtlayıp `.s` yazın.

## 🎬 Web Stüdyosu (`http://localhost:3030`)

Tarayıcı arayüzünden bilgisayarınızdaki videoları sürükleyip bırakabilir, başlangıç/süre ayarlayabilir, harici `.mp3`/`.ogg` ses ekleyebilir, önizleyip doğrudan istediğiniz WhatsApp sohbetine gönderebilirsiniz.
