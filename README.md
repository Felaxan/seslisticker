# seslisticker

## Stickerpop arşivi

Node.js 24, FFmpeg ve FFprobe kurulu olmalı. Windows'ta `arsiv.bat` dosyasını çalıştırın veya `npm ci` ile paketleri kurup `npm run platform` komutunu çalıştırın.

[Arşiv](http://127.0.0.1:3040) ve [yönetim paneli](http://127.0.0.1:3040/admin) yerel bilgisayarda açılır. Yönetim için başlangıçta terminalde gösterilen geçici parolayı kullanın. Sabit parola için `ADMIN_PASSWORD` ortam değişkenini ayarlayın.

Videolar ve SQLite veritabanı `archive-data/` altında saklanır. Yükleme sınırı video başına 100 MB ve 3 dakikadır; arşive videonun en fazla 10 saniyelik seçilen bölümü kaydedilir. Videoları yönetimde “Yayında” olarak kaydedince arşivde görünürler. Misafirler yüklemelerini aynı tarayıcıda Hesabım sayfasından izleyebilir. Battle oylaması, takip ve koleksiyon oluşturma üyelik gerektirir.

### Videodan sticker oluşturma

Yükleme ekranında her video için sarı alanı taşıyın veya başlangıç ve bitiş saniyelerini girin. En fazla 10 saniyelik seçimi dinleyip gönderebilirsiniz. Yalnızca seçilen bölüm arşive kaydedilir. Ses kanalı olmayan videolar sessiz kalır.

**Sticker indir** düğmesi Stüdyo için bir `.stickerpop` paketi verir. `baslat.bat` ile yerel Stüdyo’yu açın, paketi görsel alanında seçin, önizleyin ve hedef sohbeti seçerek gönderin. Hazır paketlerde kesme ve harici ses seçeneklerini kapalı bırakın.

### Hostinger'a yükleme

Hostinger'da Node.js uygulaması olarak Node 24 seçin, giriş dosyasını `platform/start.js` yapın (`npm start` de bunu çalıştırır). Başlangıç dosyası Hostinger'ın verdiği portu dinler, FFmpeg'i npm paketinden alır ve verileri uygulama klasörünün dışında, `~/stickerpop-data` altında tutar. Bu sayede yeni yüklemelerde videolar ve veritabanı silinmez. Video işleme aynı paketteki diğer siteleri yormamak için tek seferde bir iştir (`MEDIA_JOBS`).

Hostinger ortam değişkenleri:

```dotenv
SITE_URL=https://alanadiniz.com
ADMIN_PASSWORD=<uzun rastgele parola>
BOT_TOKEN=<en az 24 karakter rastgele anahtar>
WHATSAPP_CHANNEL_URL=https://whatsapp.com/channel/...
GOOGLE_CLIENT_ID=
GOOGLE_CLIENT_SECRET=
```

Google ile giriş ve kayıt için Google Cloud'daki OAuth istemcisine `https://alanadiniz.com/auth/google/callback` yönlendirme adresini ekleyin. İlk Google girişinde hesap otomatik açılır. WhatsApp botu Hostinger'da değil, bilgisayarda veya bir VPS'te `npm run bot` ile çalışır.

### WhatsApp sticker kanalı

Sesli stickerlar WhatsApp'a bir kanal üzerinden ulaşır. Yönetimde bir stickerı düzenlerken **WhatsApp kanalına gönder** kutusunu işaretleyin. Bot, yayındaki işaretli stickerları kanala bir kez sesli olarak gönderir. Kullanıcı sitede **Kanalda aç ve ilet** düğmesiyle kanala gider, stickera basılı tutup **İlet**'e dokunur ya da **Favorilere ekle**'yi seçer.

1. Botun bağlı olduğu numarayla WhatsApp'ta bir kanal oluşturun ve kanalın bağlantısını kopyalayın. Bot numarası kanalın sahibi veya yöneticisi olmalıdır.
2. Yönetim → Site ayarları → **WhatsApp sticker kanalı** alanına `https://whatsapp.com/channel/...` bağlantısını girin. Vercel test sürümünde veritabanı geçici olduğu için bağlantıyı `WHATSAPP_CHANNEL_URL` ortam değişkenine girin.
3. En az 24 karakterlik rastgele bir anahtar seçin. Sitenin ortamına (Vercel'de proje ayarlarına) `BOT_TOKEN` olarak girin ve yeniden dağıtın.
4. Botu çalıştıran bilgisayarda proje kökündeki `.env` dosyasına şunları ekleyin ve `baslat.bat` ile başlatın:

```dotenv
STICKERPOP_URL=https://stickerpop-test.vercel.app
STICKERPOP_BOT_TOKEN=<sitedeki BOT_TOKEN ile aynı>
STICKERPOP_CHANNEL=https://whatsapp.com/channel/...
```

Bot her dakika yeni seçilen stickerlara bakar. Bir turda en fazla 5 sticker gönderir ve aralarında 8 saniye bekler. Gönderilenler `channel-posted.json` dosyasında tutulur, bu yüzden site veritabanı sıfırlansa da aynı sticker tekrar gönderilmez. Bot kapalıyken düğmede “Kanala ekleniyor” yazar. Bot açılınca bekleyen stickerlar gönderilir. Kanalda takipçi sınırı yoktur ve takipçilerin numaraları birbirine görünmez.

### Google ile giriş

[Google Cloud](https://console.cloud.google.com/auth/clients) üzerinde web uygulaması için OAuth istemcisi oluşturun. Yerel yönlendirme adresini `http://127.0.0.1:3040/auth/google/callback` olarak kaydedin. Tarayıcıda da aynı sunucu adını kullanın. Canlı sitede HTTPS adresinin sonuna `/auth/google/callback` ekleyin.

Node.js 24 ile proje kökündeki Git dışında tutulan `.env` dosyasına aşağıdaki değerleri girip sunucuyu yeniden başlatın. Vercel'de aynı değişkenleri proje ayarlarına girip yeniden dağıtın. İstemci sırrını tarayıcı koduna koymayın.

```dotenv
SITE_URL=http://127.0.0.1:3040
GOOGLE_CLIENT_ID=
GOOGLE_CLIENT_SECRET=
```

Google düğmesi iki bilgi de tanımlandığında görünür. İlk girişte rastgele bir profil adı oluşturulur. Mevcut parolalı kullanıcılar otomatik birleştirilmez.

### Vercel test sürümü

`node deploy/stage.mjs` ile yalnızca arşiv için gereken dosyaları `temp/stickerpop-test` altında hazırlayın. Bu dizinden dağıtım yapın. Sunucudaki SQLite ve videolar geçicidir. Farklı sunucu örnekleri verileri paylaşmaz. Testte dosya başına 4 MB sınırı uygulanır. Yerel WhatsApp bağlantısı ve yönetici parolası dağıtıma dahil edilmez.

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
