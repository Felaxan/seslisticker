// Hostinger gibi barındırma ortamları için sitenin başlangıç dosyası.
// Yerelde `npm run platform` kullanılmaya devam edilebilir.
import { chmodSync, existsSync, mkdirSync } from "node:fs";
import { createRequire } from "node:module";
import os from "node:os";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const projectRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
process.chdir(projectRoot); // statik dosyalar ve node_modules yolları projeye göre çözülür
if (existsSync(".env")) process.loadEnvFile(".env");

const env = process.env;
env.NODE_ENV ||= "production";
// Hostinger her yüklemede uygulama klasörünü yeniler; veriler dışarıda kalmalı.
env.ARCHIVE_DIR ||= path.join(os.homedir(), "stickerpop-data");
mkdirSync(env.ARCHIVE_DIR, { recursive: true });
env.TRUST_PROXY ||= "1";
if (!env.SECURE_COOKIE && /^https:\/\//i.test(env.SITE_URL || "")) env.SECURE_COOKIE = "1";
env.MEDIA_JOBS ||= "1"; // aynı paketteki diğer siteleri yormamak için

// Sunucuda FFmpeg kurulu değilse npm paketiyle gelen çalıştırılabilir dosyaları kullan.
// Hostinger npm kurulum betiklerini çalıştırmaz: ffmpeg-static ikili dosyası "npm run build"
// sırasında indirilir, çalıştırma izni de burada verilir.
const require = createRequire(import.meta.url);
const bundled = (name, fallback) => {
  try {
    const mod = require(name);
    const bin = typeof mod === "string" ? mod : mod.path;
    if (!existsSync(bin)) return fallback;
    try {
      chmodSync(bin, 0o755);
    } catch {}
    return bin;
  } catch {
    return fallback;
  }
};
env.FFMPEG_BIN ||= bundled("ffmpeg-static", "ffmpeg");
env.FFPROBE_BIN ||= bundled("@ffprobe-installer/ffprobe", "ffprobe");

// Hostinger (LiteSpeed lsnode) bu dosyayı require() ile yükler; üst düzey await kullanılamaz.
import(pathToFileURL(path.join(projectRoot, "platform/server.js")).href)
  .then(({ createPlatformApp }) => {
    const { app } = createPlatformApp();
    const port = Number(env.PORT || env.ARCHIVE_PORT || 3040);
    const host = env.HOST || (env.PORT ? "0.0.0.0" : "127.0.0.1");
    app.listen(port, host, () => {
      console.log(`Stickerpop http://${host}:${port} · veriler: ${env.ARCHIVE_DIR}`);
    });
  })
  .catch((err) => {
    console.error("Stickerpop başlatılamadı:", err);
    process.exit(1);
  });
