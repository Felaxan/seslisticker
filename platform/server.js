import express from "express";
import multer from "multer";
import { DatabaseSync } from "node:sqlite";
import {
  randomUUID as uuid,
  randomBytes,
  createHash,
  timingSafeEqual,
  scrypt,
} from "node:crypto";
import { promisify } from "node:util";
import { mkdirSync, rmSync, existsSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { convert } from "./media.js";
import { createSoundSticker } from "../src/converter.js";
import { packSticker } from "../src/sticker-package.js";
import { installGoogle } from "./google.js";

const TOOL_META = {
  qr: {
    name: "QR kod oluşturucu",
    desc: "Bağlantı ve metinlerden tarayıcıda anında ücretsiz QR kod oluşturun.",
  },
  compressImage: {
    name: "Fotoğraf sıkıştırıcı",
    desc: "Fotoğraflarınızı sunucuya yüklemeden tarayıcıda küçültün ve optimize edin.",
  },
  resize: {
    name: "Fotoğraf boyutlandırıcı",
    desc: "Görsellerinizi istediğiniz piksel boyutuna tarayıcıda hızlıca yeniden boyutlandırın.",
  },
  meme: {
    name: "Caps oluşturucu",
    desc: "Fotoğraflarınıza üst ve alt metin ekleyerek ücretsiz caps ve meme hazırlayın.",
  },
  nick: {
    name: "Şekilli nick oluşturucu",
    desc: "Oyun ve sosyal medya profilleri için dikkat çekici şekilli nickler üretin.",
  },
  wa: {
    name: "WhatsApp mesajı",
    desc: "Numara rehbere kaydetmeden doğrudan WhatsApp sohbet bağlantısı oluşturun.",
  },
  compress: {
    name: "Video sıkıştırıcı",
    desc: "MP4, MOV ve WebM videolarınızın dosya boyutunu kaliteyi koruyarak küçültün.",
  },
  format: {
    name: "Video dönüştürücü",
    desc: "Videolarınızı MP4 veya WebM biçimine kolayca dönüştürün.",
  },
  gif: {
    name: "GIF oluşturucu",
    desc: "Kısa videolarınızdan paylaşılabilir hareketli GIF dosyaları oluşturun.",
  },
  text: {
    name: "Görsele yazı ekle",
    desc: "Fotoğraflarınızın üzerine renkli ve konumlandırılabilir metin ekleyin.",
  },
};

const escapeHtml = (s) =>
  String(s ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");

const escapeXml = (s) => escapeHtml(s).replaceAll("'", "&apos;");

const safeJsonLd = (obj) =>
  JSON.stringify(obj).replaceAll("<", "\\u003c").replaceAll(">", "\\u003e");

const slugify = (s) =>
  String(s ?? "")
    .toLocaleLowerCase("tr")
    .replaceAll("ğ", "g")
    .replaceAll("ü", "u")
    .replaceAll("ş", "s")
    .replaceAll("ı", "i")
    .replaceAll("ö", "o")
    .replaceAll("ç", "c")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "") || "sticker";

const isoDuration = (sec) => {
  const n = Math.max(1, Math.round(Number(sec) || 1));
  return `PT${n}S`;
};

function log(level, event, meta = {}) {
  const entry = {
    ts: new Date().toISOString(),
    level,
    event,
    ...meta,
  };
  if (level === "error") console.error(JSON.stringify(entry));
  else if (process.env.NODE_ENV !== "test") console.log(JSON.stringify(entry));
}

export function createPlatformApp({
  archiveDir = process.env.ARCHIVE_DIR || "archive-data",
  adminPassword = process.env.ADMIN_PASSWORD,
  siteUrl = process.env.SITE_URL || "",
  preview = false,
  google = { id: process.env.GOOGLE_CLIENT_ID, secret: process.env.GOOGLE_CLIENT_SECRET },
  botToken = process.env.BOT_TOKEN || "",
  channelUrl = process.env.WHATSAPP_CHANNEL_URL || "",
} = {}) {
  const app = express();
  if (process.env.TRUST_PROXY) {
    app.set(
      "trust proxy",
      process.env.TRUST_PROXY === "1" ? 1 : process.env.TRUST_PROXY,
    );
  }

  const root = path.resolve(archiveDir);
  mkdirSync(root, { recursive: true });
  const db = new DatabaseSync(path.join(root, "archive.db"));
  const all = (sql, ...args) => db.prepare(sql).all(...args);
  const one = (sql, ...args) => db.prepare(sql).get(...args);
  const run = (sql, ...args) => db.prepare(sql).run(...args);

  db.exec(`
PRAGMA journal_mode=WAL;
PRAGMA busy_timeout=5000;
CREATE TABLE IF NOT EXISTS users(id TEXT PRIMARY KEY,name TEXT UNIQUE,password TEXT,avatar TEXT,blocked INTEGER DEFAULT 0,verified INTEGER DEFAULT 0,active INTEGER);
CREATE TABLE IF NOT EXISTS sessions(token TEXT PRIMARY KEY,uid TEXT,expires INTEGER,admin INTEGER DEFAULT 0);
CREATE TABLE IF NOT EXISTS clips(id TEXT PRIMARY KEY,owner TEXT,title TEXT,description TEXT,nick TEXT,category TEXT,tags TEXT,duration REAL,hash TEXT UNIQUE,status TEXT DEFAULT 'İnceleniyor',reason TEXT DEFAULT '',featured INTEGER DEFAULT 0,promoted INTEGER DEFAULT 0,created INTEGER,published INTEGER);
CREATE TABLE IF NOT EXISTS events(kind TEXT,uid TEXT,target TEXT,time INTEGER,PRIMARY KEY(kind,uid,target));
CREATE TABLE IF NOT EXISTS lists(id TEXT PRIMARY KEY,owner TEXT,title TEXT,description TEXT,public INTEGER);
CREATE TABLE IF NOT EXISTS items(list TEXT,clip TEXT,PRIMARY KEY(list,clip));
CREATE TABLE IF NOT EXISTS votes(day TEXT,a TEXT,b TEXT,winner TEXT,uid TEXT,ip TEXT,time INTEGER,question TEXT,UNIQUE(day,a,b,uid),UNIQUE(day,a,b,ip));
CREATE TABLE IF NOT EXISTS reports(id TEXT PRIMARY KEY,uid TEXT,clip TEXT,reason TEXT,done INTEGER DEFAULT 0,UNIQUE(uid,clip));
CREATE TABLE IF NOT EXISTS settings(id INTEGER PRIMARY KEY,json TEXT);
CREATE TABLE IF NOT EXISTS covers(uid TEXT PRIMARY KEY,theme TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS sticker_assets(clip TEXT PRIMARY KEY,payload TEXT NOT NULL,sound INTEGER NOT NULL);
CREATE TRIGGER IF NOT EXISTS delete_sticker_asset AFTER DELETE ON clips
BEGIN DELETE FROM sticker_assets WHERE clip=OLD.id; END;
CREATE TABLE IF NOT EXISTS channel_picks(clip TEXT PRIMARY KEY,time INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS channel_posts(clip TEXT PRIMARY KEY,time INTEGER NOT NULL);
CREATE TRIGGER IF NOT EXISTS delete_channel_sticker AFTER DELETE ON clips
BEGIN DELETE FROM channel_picks WHERE clip=OLD.id; DELETE FROM channel_posts WHERE clip=OLD.id; END;
CREATE INDEX IF NOT EXISTS vote_history ON votes(uid,time DESC);
CREATE INDEX IF NOT EXISTS match_results ON votes(a,b,winner);
CREATE INDEX IF NOT EXISTS event_target ON events(target,kind);
CREATE INDEX IF NOT EXISTS events_uid_kind ON events(uid,kind);
CREATE INDEX IF NOT EXISTS vote_winner ON votes(winner);
CREATE INDEX IF NOT EXISTS votes_day_uid ON votes(day,uid);
CREATE INDEX IF NOT EXISTS votes_day_ip ON votes(day,ip);
CREATE INDEX IF NOT EXISTS clip_owner ON clips(owner);
CREATE INDEX IF NOT EXISTS clips_status_pub ON clips(status,published DESC);
CREATE INDEX IF NOT EXISTS clips_cat ON clips(category,status);
CREATE INDEX IF NOT EXISTS lists_owner ON lists(owner);
CREATE INDEX IF NOT EXISTS items_clip ON items(clip);
CREATE INDEX IF NOT EXISTS sessions_exp ON sessions(expires);
`);

  const channelPattern = /^https:\/\/(www\.)?whatsapp\.com\/channel\/[A-Za-z0-9]+\/?$/;
  const defaultChannel = channelPattern.test(channelUrl) ? channelUrl : "";
  const config = () => {
    const settings = JSON.parse(one("select json from settings where id=1")?.json || "{}");
    return { ...settings, channel: settings.channel || defaultChannel };
  };

  const adminKey = adminPassword || randomBytes(18).toString("hex");
  if (!adminPassword && process.env.NODE_ENV !== "test") {
    console.log("Geçici yönetici parolası:", adminKey);
  }

  const check = (ok, message = "Bu işlem için yetkiniz yok.", status = 403) => {
    if (!ok) throw Object.assign(Error(message), { status });
  };

  const field = (value, max = 150, required = false) => {
    const v = String(value ?? "").trim();
    check(
      v.length <= max && (!required || v),
      "Alanları ve metin uzunluklarını kontrol edin.",
      400,
    );
    return v;
  };

  const day = () => new Date(Date.now() + 10800000).toISOString().slice(0, 10);
  const clip = (id) => one("select * from clips where id=?", id);
  const live = (id) => {
    const c = clip(id);
    check(c?.status === "Yayında", "Sticker bulunamadı.", 404);
    return c;
  };
  const profile = (id) =>
    one(
      "select id,name,avatar,verified,(select theme from covers where uid=users.id) theme,(select count(*) from events where kind='follow' and target=users.id) followers from users where id=? and name is not null and blocked=0",
      id,
    );

  const originOf = (req) => {
    if (siteUrl) return siteUrl.replace(/\/+$/, "");
    const proto = req.protocol || "http";
    const host = req.get("host") || "127.0.0.1:3040";
    return `${proto}://${host}`;
  };

  const anonIdForIp = (ip) =>
    "anon_" +
    createHash("sha256")
      .update(String(ip || "unknown") + "|stickerpop")
      .digest("hex")
      .slice(0, 24);

  const limits = new Map();
  function limit(key, max, ms = 60000) {
    const now = Date.now();
    let bucket = limits.get(key);
    if (!bucket || bucket.end < now)
      limits.set(key, (bucket = { count: 0, end: now + ms }));
    check(++bucket.count <= max, "Çok fazla deneme. Biraz bekleyin.", 429);
  }

  const cleanupTimer = setInterval(() => {
    const now = Date.now();
    for (const [k, v] of limits) if (v.end < now) limits.delete(k);
    run("delete from sessions where expires<?", now);
    // 30 günden eski, içeriği ve oturumu olmayan boş misafir kayıtlarını temizle
    const cutoff = now - 30 * 86400000;
    run(
      `delete from users where name is null and active<?
       and not exists(select 1 from sessions where uid=users.id)
       and not exists(select 1 from clips where owner=users.id)
       and not exists(select 1 from lists where owner=users.id)`,
      cutoff,
    );
  }, 600000);
  cleanupTimer.unref();

  app.disable("x-powered-by");

  app.use((req, res, next) => {
    if (req.socket.localAddress === "127.0.0.1" && !siteUrl && !process.env.TRUST_PROXY) {
      check(["localhost", "127.0.0.1"].includes(req.hostname), "Geçersiz sunucu adı.");
    }
    res.set({
      "X-Content-Type-Options": "nosniff",
      "Cross-Origin-Resource-Policy": "same-origin",
      "Cross-Origin-Opener-Policy": "same-origin",
      "Referrer-Policy": "strict-origin-when-cross-origin",
      "Permissions-Policy": "camera=(), microphone=(), geolocation=()",
      "Content-Security-Policy":
        "default-src 'self'; img-src 'self' data: blob:; media-src 'self' blob:; style-src 'self' 'unsafe-inline'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'",
    });
    next();
  });

  app.get("/health", (_req, res) => {
    const ok = !!one("select 1 as ok");
    res.json({ ok, db: ok, uptimeSec: Math.round(process.uptime()) });
  });

  app.get("/robots.txt", (req, res) => {
    const origin = originOf(req);
    res
      .type("text/plain; charset=utf-8")
      .set("Cache-Control", "public, max-age=3600")
      .send(
        [
          "User-agent: *",
          "Allow: /",
          "Disallow: /admin",
          "Disallow: /yonetici",
          "Disallow: /hesap",
          "Disallow: /yukle",
          "Disallow: /data",
          "Disallow: /manage",
          "Disallow: /action/",
          "Disallow: /upload/",
          "Disallow: /download/",
          "Disallow: /bot/",
          "Disallow: /api/",
          `Sitemap: ${origin}/sitemap.xml`,
          "",
        ].join("\n"),
      );
  });

  app.get("/sitemap.xml", (req, res) => {
    const origin = originOf(req);
    const urls = [];
    const addUrl = (loc, lastmod = null, priority = "0.7", changefreq = "daily") => {
      urls.push(
        `<url><loc>${escapeXml(origin + loc)}</loc>${
          lastmod ? `<lastmod>${new Date(lastmod).toISOString()}</lastmod>` : ""
        }<changefreq>${changefreq}</changefreq><priority>${priority}</priority></url>`,
      );
    };

    addUrl("/", null, "1.0", "hourly");
    addUrl("/battle", null, "0.8", "daily");
    addUrl("/koleksiyonlar", null, "0.8", "daily");
    addUrl("/araclar", null, "0.8", "weekly");
    for (const key of Object.keys(TOOL_META)) {
      addUrl(`/araclar/${key}`, null, "0.7", "monthly");
    }

    const cats = all(
      "select distinct category from clips where status='Yayında' and category is not null and category!=''",
    );
    for (const c of cats) {
      addUrl(`/kategori/${encodeURIComponent(c.category)}`, null, "0.8", "daily");
    }

    const liveClips = all(
      "select id, published, created from clips where status='Yayında' order by published desc limit 5000",
    );
    for (const c of liveClips) {
      addUrl(`/sticker/${c.id}`, c.published || c.created, "0.9", "weekly");
    }

    const pubLists = all(
      "select id from lists where public=1 and exists(select 1 from items join clips on clips.id=items.clip where items.list=lists.id and clips.status='Yayında') limit 1000",
    );
    for (const l of pubLists) {
      addUrl(`/koleksiyon/${l.id}`, null, "0.7", "weekly");
    }

    const creators = all(
      "select distinct u.id from users u join clips c on c.owner=u.id where u.name is not null and u.blocked=0 and c.status='Yayında' limit 1000",
    );
    for (const u of creators) {
      addUrl(`/profil/${u.id}`, null, "0.6", "weekly");
    }

    res
      .type("application/xml; charset=utf-8")
      .set("Cache-Control", "public, max-age=1800")
      .send(
        `<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${urls.join("")}</urlset>`,
      );
  });

  app.use(
    express.static(path.resolve("platform/web"), {
      index: false,
      // Sayfa geçişlerinde stil/betik önbellekten anında gelsin; arka planda tazelenir.
      // Paylaşımlı hostingde uygulama uykudan uyanırken sayfa çıplak görünmesin diye.
      setHeaders: (res) => res.set("Cache-Control", "public, max-age=300, stale-while-revalidate=604800"),
    }),
  );
  app.get("/qr.js", (_req, res) => {
    res.set("Cache-Control", "public, max-age=86400");
    res.sendFile(path.resolve("node_modules/qrcode-generator/dist/qrcode.js"));
  });
  app.use((req, res, next) => {
    if (req.method === "POST") {
      check(req.get("X-Platform") === "1");
      const origin = req.get("origin");
      check(!origin || origin === originOf(req));
      check(!req.get("sec-fetch-site") || req.get("sec-fetch-site") === "same-origin");
      limit(req.ip, 150);
    }
    next();
  });
  app.use(express.json({ limit: "160kb" }));

  const sessionDigest = token => createHash("sha256").update(token).digest("hex");
  // Preserve active sessions from versions that stored the UUID directly.
  for (const { token } of all("select token from sessions where length(token)=36")) {
    run("update sessions set token=? where token=?", sessionDigest(token), token);
  }

  function setSessionCookie(req, res, uid, isAdmin = false) {
    const token = uuid();
    const digest = sessionDigest(token);
    const ttl = isAdmin ? 8 * 3600000 : 30 * 86400000;
    if (req.token) run("delete from sessions where token=?", req.token);
    run(
      "insert into sessions values(?,?,?,?)",
      digest,
      uid,
      Date.now() + ttl,
      +isAdmin,
    );
    req.token = digest;
    res.cookie("sid", token, {
      httpOnly: true,
      sameSite: "lax",
      secure: req.secure || process.env.SECURE_COOKIE === "1",
      maxAge: ttl,
    });
  }

  function ensureUser(req, res, { setCookie = true } = {}) {
    if (req.user) return req.user;
    limit(req.ip + "guest", 40, 3600000);
    const id = uuid();
    run("insert into users(id,active) values(?,?)", id, Date.now());
    if (setCookie) setSessionCookie(req, res, id, false);
    req.user = { id, name: null, admin: 0, blocked: 0 };
    return req.user;
  }

  // Oturum çözümleme (stateless GET — crawler'lar için misafir satırı açmaz)
  app.use((req, res, next) => {
    const cookie = req.headers.cookie?.match(/(?:^|; *)sid=([^;]+)/)?.[1];
    req.token = cookie ? sessionDigest(cookie) : "";
    if (req.token) {
      const user = one(
        "select users.*,sessions.admin from sessions join users on users.id=uid where token=? and expires>?",
        req.token,
        Date.now(),
      );
      if (user) {
        check(!user.blocked, "Hesap engellendi.");
        req.user = user;
        if (Date.now() - (user.active || 0) > 60000) {
          run("update users set active=? where id=?", Date.now(), user.id);
        }
      } else {
        req.user = null;
      }
    } else {
      req.user = null;
    }
    next();
  });

  const member = (req) => check(req.user?.name, "Önce üye girişi yapın.", 401);
  const googleEnabled = installGoogle(app, {
    google, siteUrl, originOf, limit, db, one, run, setSessionCookie,
  });
  const admin = (req) => check(req.user?.admin, "Yönetici yetkisi gerekli.", 403);

  app.get("/media/:id/:type", (req, res) => {
    const { id, type } = req.params;
    check(["video", "cover"].includes(type), "Geçersiz medya türü.", 400);
    const c = clip(id);
    check(c, "Medya bulunamadı.", 404);
    const isPublic = c.status === "Yayında";
    check(
      isPublic || req.user?.admin || (req.user && c.owner === req.user.id),
      "Bu medyaya erişim yetkiniz yok.",
      403,
    );
    const filePath = path.join(
      root,
      c.id + ".mp4" + (type === "cover" ? ".webp" : ""),
    );
    check(existsSync(filePath), "Medya dosyası bulunamadı.", 404);
    res.set(
      "Cache-Control",
      isPublic ? "public, no-cache" : "private, no-store",
    );
    res.sendFile(filePath);
  });

  // FFmpeg işlerini sınırlar; paylaşımlı hostingde diğer siteleri yavaşlatmamak için MEDIA_JOBS=1 kullanın.
  const mediaJobs = Math.max(1, Number(process.env.MEDIA_JOBS) || 2);
  const waiting = [];
  let activeJobs = 0;
  async function mediaSlot(task) {
    if (activeJobs >= mediaJobs) {
      check(waiting.length < 10, "İşleme sırası dolu. Biraz sonra tekrar deneyin.", 429);
      await new Promise((resolve) => waiting.push(resolve)); // slot is handed over
    } else {
      activeJobs++;
    }
    try {
      return await task();
    } finally {
      const next = waiting.shift();
      if (next) next();
      else activeJobs--;
    }
  }

  const preparing = new Map();
  async function prepareSticker(id, sourceHasAudio) {
    if (preparing.has(id)) return preparing.get(id);
    check(preparing.size < 2, "Sticker işleme sırası dolu. Tekrar deneyin.", 429);
    const pending = mediaSlot(() => createSoundSticker({
      filePath: path.join(root, id + ".mp4"),
      packName: "Stickerpop",
      publisher: "Stickerpop",
    })).then(media => {
      check(!sourceHasAudio || media.hasAudio, "Seçilen bölümde ses işlenemedi.", 422);
      return { payload: packSticker(media), sound: Number(media.hasAudio) };
    }).catch(err => {
      if (err.status) throw err;
      if (process.env.NODE_ENV !== "test") console.error("sticker_failed", id, String(err.stderr || err.message).slice(-600));
      throw Object.assign(new Error("Sticker hazırlanamadı. Daha kısa bir bölüm seçin."), {status:422});
    }).finally(() => preparing.delete(id));
    preparing.set(id, pending);
    return pending;
  }
  function saveSticker(id, asset) {
    run("insert or ignore into sticker_assets values(?,?,?)", id, asset.payload, asset.sound);
  }

  app.get("/sound/:id", async (req, res) => {
    limit(req.ip + "sound", 60, 600000);
    const { id } = req.params;
    const accessible = () => {
      const c = clip(id);
      check(c && (c.status === "Yayında" || c.owner === req.user?.id || req.user?.admin), "Sticker bulunamadı.", 404);
      return c;
    };
    let c = accessible();
    let asset = one("select payload from sticker_assets where clip=?", id);
    if (!asset) {
      asset = await prepareSticker(id);
      c = accessible();
      saveSticker(id, asset);
    }
    res.set("Cache-Control", "private, no-store");
    if (c.status === "Yayında") {
      run("insert or ignore into events values('download',?,?,?)", req.user?.id || anonIdForIp(req.ip), id, Date.now());
    }
    res.attachment(slugify(c.title) + ".stickerpop").type("application/octet-stream").send(asset.payload);
  });

  // WhatsApp kanal botu: yönetimin seçtiği yayındaki stickerları kanala bir kez gönderir.
  const botDigest = botToken.length >= 24 && createHash("sha256").update(botToken).digest();
  const bot = (req) => {
    const given = req.get("authorization")?.match(/^Bearer (.+)$/)?.[1] || "";
    const digest = createHash("sha256").update(given).digest();
    check(botDigest && timingSafeEqual(digest, botDigest), "Bot yetkisi yok.", 401);
  };
  app.get("/bot/queue", (req, res) => {
    bot(req);
    res.set("Cache-Control", "no-store");
    res.json(all(
      `select c.id,c.title from clips c join channel_picks p on p.clip=c.id
       where c.status='Yayında' and not exists(select 1 from channel_posts where clip=c.id)
       order by p.time limit 20`,
    ));
  });
  app.get("/bot/sticker/:id", async (req, res) => {
    bot(req);
    const { id } = req.params;
    live(id);
    let asset = one("select payload from sticker_assets where clip=?", id);
    if (!asset) {
      asset = await prepareSticker(id);
      live(id);
      saveSticker(id, asset);
    }
    res.set("Cache-Control", "no-store").type("application/json").send(asset.payload);
  });
  app.post("/bot/posted/:id", (req, res) => {
    bot(req);
    live(req.params.id);
    run("insert or ignore into channel_posts values(?,?)", req.params.id, Date.now());
    res.json({ ok: true });
  });

  app.get("/download/:id", (req, res) => {
    limit(req.ip + "dl", 60, 600000);
    const c = live(req.params.id);
    const filePath = path.join(root, c.id + ".mp4");
    check(existsSync(filePath), "Dosya bulunamadı.", 404);
    const actor = req.user?.id || anonIdForIp(req.ip);
    run(
      "insert or ignore into events values('download',?,?,?)",
      actor,
      c.id,
      Date.now(),
    );
    const filename = `${slugify(c.title)}-${c.id.slice(0, 6)}.mp4`;
    res.set("Cache-Control", "private, no-store");
    res.download(filePath, filename);
  });

  const upload = multer({
    dest: root,
    limits: { files: 1, fileSize: 100 * 1024 * 1024, fields: 8, fieldSize: 4096 },
  });

  app.post(
    "/upload/:mode",
    (req, res, next) => {
      limit(req.ip + "upload", 20, 3600000);
      next();
    },
    upload.single("file"),
    async (req, res) => {
      res.set("Cache-Control", "private, no-store");
      const mode = req.params.mode;
      const id = uuid();
      const target = path.join(
        root,
        id + "." + (["webm", "gif"].includes(mode) ? mode : "mp4"),
      );
      const b = req.body;
      try {
        check(
          req.file &&
            ["archive", "compress", "mp4", "webm", "gif"].includes(mode),
          "Dosya seçin.",
          400,
        );
        if (mode === "archive") {
          check(
            b.consent === "1" && field(b.title, 90, true),
            "Yayın izni ve başlık gerekiyor.",
            400,
          );
        }
        const { duration, hash, hasAudio } = await mediaSlot(() => convert(req.file, target, mode, b));
        if (mode !== "archive") {
          return res.download(target, (err) => {
            rmSync(target, { force: true });
            if (err && !res.headersSent) {
              res.status(500).json({ error: "Dosya indirilemedi." });
            }
          });
        }
        check(
          !one("select id from clips where hash=?", hash),
          "Bu video zaten yüklenmiş.",
          409,
        );
        const asset = await prepareSticker(id, hasAudio);
        const actor = ensureUser(req, res);
        db.exec("BEGIN IMMEDIATE");
        try {
          check(!one("select id from clips where hash=?", hash), "Bu bölüm zaten yüklenmiş.", 409);
          run(
          "insert into clips(id,owner,title,description,nick,category,tags,duration,hash,created) values(?,?,?,?,?,?,?,?,?,?)",
          id,
          actor.id,
          field(b.title, 90, true),
          field(b.description, 600),
          field(b.nick, 40),
          field(b.category, 50) || "Diğer",
          field(b.tags),
          duration,
          hash,
          Date.now(),
          );
          saveSticker(id, asset);
          db.exec("COMMIT");
        } catch (err) {
          db.exec("ROLLBACK");
          throw err;
        }
        log("info", "clip_uploaded", { id, owner: actor.id, duration });
        res.json({ id, duration, hasAudio: !!asset.sound });
      } catch (err) {
        rmSync(target, { force: true });
        rmSync(target + ".webp", { force: true });
        if (err.status || err.code) throw err;
        throw Object.assign(err, { status: 400 });
      } finally {
        if (req.file) rmSync(req.file.path, { force: true });
      }
    },
  );

  const countsSql = `select c.id,c.title,c.description,c.nick,c.category,c.tags,c.duration,c.featured,c.promoted,c.published,u.name,u.verified,case when u.name is not null then u.id end creator,
(select sound from sticker_assets where clip=c.id) hasAudio,
exists(select 1 from channel_posts where clip=c.id) inChannel,
exists(select 1 from channel_picks where clip=c.id) channelPick,
(select count(*) from events where target=c.id and kind='like') likes,
(select count(*) from events where target=c.id and kind='view') views,
(select count(*) from events where target=c.id and kind='download') downloads,
(select count(*) from events where target=c.id and time>unixepoch()*1000-259200000) trend,
(select count(*) from votes where winner=c.id) wins,
(select count(*) from votes where a=c.id or b=c.id) matches,
exists(select 1 from events where target=c.id and kind='like' and uid=?) liked
from clips c join users u on c.owner=u.id where c.status='Yayında'`;

  app.get("/api/clips", (req, res) => {
    res.set("Cache-Control", "private, no-store");
    const uid = req.user?.id || "";
    const sort = String(req.query.sort || "Yeni");
    const category = String(req.query.category || "").trim();
    const tag = String(req.query.tag || "").trim();
    const q = String(req.query.q || "")
      .toLocaleLowerCase("tr")
      .trim()
      .split(/\s+/)
      .filter(Boolean);
    const pageNum = Math.max(1, parseInt(req.query.page || "1", 10) || 1);
    const pageSize = Math.min(
      48,
      Math.max(1, parseInt(req.query.limit || "16", 10) || 16),
    );

    let items = all(countsSql, uid).filter((c) => {
      if (category && c.category !== category) return false;
      if (
        tag &&
        !(c.tags || "")
          .split(",")
          .map((t) => t.trim())
          .includes(tag)
      )
        return false;
      if (
        q.length &&
        !q.every((w) =>
          [c.title, c.description, c.tags, c.category]
            .join(" ")
            .toLocaleLowerCase("tr")
            .includes(w),
        )
      )
        return false;
      if (sort === "Öne çıkan" && !c.featured) return false;
      return true;
    });

    const rank = (c) =>
      ({
        Popüler: c.promoted * 1e10 + c.views + c.likes * 2 + c.downloads * 2,
        Trend: c.trend,
        "En beğenilen": c.likes,
      })[sort] ?? c.published;

    items.sort((a, b) => rank(b) - rank(a) || b.published - a.published);
    const total = items.length;
    const start = (pageNum - 1) * pageSize;
    res.json({
      total,
      page: pageNum,
      limit: pageSize,
      hasMore: start + pageSize < total,
      items: items.slice(start, start + pageSize),
    });
  });

  app.get("/data", (req, res) => {
    res.set("Cache-Control", "private, no-store");
    const id = req.user?.id || null;
    const name = req.user?.name || null;
    const isAdmin = !!req.user?.admin;
    const uid = id || "";
    const lists = all(
      "select l.*,u.name from lists l join users u on l.owner=u.id where public=1 or owner=?",
      uid,
    ).map((l) => ({
      ...l,
      items: all(
        "select clip from items join clips on clips.id=clip where list=? and status='Yayında'",
        l.id,
      ).map((x) => x.clip),
    }));
    const today = day();
    const monday =
      Date.parse(today + "T00:00:00+03:00") -
      ((new Date(today).getUTCDay() + 6) % 7) * 86400000;
    const weekly = one(
      "select winner,count(*) total from votes join clips on clips.id=winner where time>=? and status='Yayında' group by winner order by total desc,winner limit 1",
      monday,
    );
    const mine = id
      ? all(
          `select c.id,c.title,c.category,c.status,c.reason,c.created,c.published,
          (select count(*) from events where target=c.id and kind='view') views,
          (select count(*) from events where target=c.id and kind='like') likes,
          (select count(*) from events where target=c.id and kind='download') downloads,
          (select count(*) from votes where winner=c.id) wins,
          (select count(*) from votes where a=c.id or b=c.id) matches
          from clips c where c.owner=? order by c.created desc`,
          id,
        )
      : [];
    res.json({
      id,
      name,
      admin: isAdmin,
      googleEnabled: googleEnabled(req),
      preview,
      settings: config(),
      clips: all(countsSql, uid),
      lists,
      weekly,
      today,
      mine,
      following: id
        ? all(
            "select target from events where uid=? and kind='follow'",
            id,
          ).map((r) => r.target)
        : [],
      voted: all(
        "select a,b,winner from votes where day=? and uid=? order by time",
        today,
        uid,
      ),
    });
  });

  app.get("/profiles/:id", (req, res) => {
    res.set("Cache-Control", "private, no-store");
    const p = profile(req.params.id);
    check(p, "Profil bulunamadı.", 404);
    res.json(p);
  });

  app.get("/manage", (req, res) => {
    res.set("Cache-Control", "private, no-store");
    admin(req);
    res.json({
      clips: all(
        `select c.*,
        (select count(*) from events where target=c.id and kind='view') views,
        (select count(*) from events where target=c.id and kind='like') likes,
        (select count(*) from events where target=c.id and kind='download') downloads,
        exists(select 1 from channel_picks where clip=c.id) channelPick,
        exists(select 1 from channel_posts where clip=c.id) inChannel
        from clips c order by c.created desc`,
      ),
      users: all(
        "select id,name,blocked,verified,active,(select count(*) from clips where owner=users.id) clipCount from users order by active desc",
      ),
      reports: all("select * from reports order by rowid desc"),
    });
  });

  app.get("/manage/backup", (req, res, next) => {
    res.set("Cache-Control", "private, no-store");
    admin(req);
    limit(req.user.id + "backup", 3, 60000);
    const snapName = `stickerpop-backup-${day()}.db`;
    const snapPath = path.join(root, `backup-${uuid()}.db`);
    try {
      db.exec(`VACUUM INTO '${snapPath.replaceAll("'", "''")}'`);
      const snapshot = new DatabaseSync(snapPath);
      try {
        snapshot.exec("PRAGMA secure_delete=ON; DELETE FROM sessions; VACUUM;");
      } finally {
        snapshot.close();
      }
      log("info", "db_backup_downloaded", { uid: req.user.id });
      res.download(snapPath, snapName, (err) => {
        rmSync(snapPath, { force: true });
        if (err && !res.headersSent) next(err);
      });
    } catch (err) {
      rmSync(snapPath, { force: true });
      throw err;
    }
  });

  app.post("/action/:op", async (req, res) => {
    res.set("Cache-Control", "private, no-store");
    const { op } = req.params;
    const b = req.body || {};
    const id = field(b.id);
    const now = Date.now();

    if (["login", "register", "admin"].includes(op)) {
      limit(req.ip + "login", 12, 600000);
      const password = field(b.password, 128, true);
      if (op === "admin") {
        const key = Buffer.from(adminKey);
        check(
          key.length === Buffer.byteLength(password) &&
            timingSafeEqual(key, Buffer.from(password)),
          "Parola hatalı.",
        );
        const actor = ensureUser(req, res, { setCookie: false });
        setSessionCookie(req, res, actor.id, true);
        log("info", "admin_login", { uid: actor.id, ip: req.ip });
      } else {
        const name = field(b.name, 26, true).toLocaleLowerCase("tr");
        check(
          /^[\p{L}0-9_]{3,26}$/u.test(name) && password.length >= 8,
          "En az 3 karakterli kullanıcı adı ve 8 karakterli parola gerekli.",
          400,
        );
        const user = one("select * from users where name=?", name);
        if (op === "register") {
          const actor = ensureUser(req, res, { setCookie: false });
          check(
            !user && !actor.name,
            "Kullanıcı adı alınmış veya zaten giriş yaptınız.",
          );
          const hash = Buffer.from(
            await promisify(scrypt)(password, actor.id, 64),
          ).toString("hex");
          check(
            run(
              "update or ignore users set name=?,password=? where id=? and name is null",
              name,
              hash,
              actor.id,
            ).changes,
            "Ad kullanılıyor.",
          );
          setSessionCookie(req, res, actor.id, false);
          log("info", "user_register", { uid: actor.id, name });
        } else {
          const salt = user?.id || "dummy_salt";
          const hash = Buffer.from(
            await promisify(scrypt)(password, salt, 64),
          ).toString("hex");
          check(
            user &&
              !user.blocked &&
              user.password &&
              timingSafeEqual(Buffer.from(user.password), Buffer.from(hash)),
            "Giriş başarısız.",
          );
          setSessionCookie(req, res, user.id, false);
          log("info", "user_login", { uid: user.id });
        }
      }
    } else if (op === "logout") {
      if (req.token) run("delete from sessions where token=?", req.token);
      res.clearCookie("sid");
    } else if (op === "cover") {
      member(req);
      check(["mint", "orbit", "sunset", "comic"].includes(b.theme), "Geçersiz kapak.", 400);
      run("insert or replace into covers values(?,?)", req.user.id, b.theme);
    } else if (op === "avatar") {
      member(req);
      check(/^data:image\/jpeg;base64,[A-Za-z0-9+/=]{1,120000}$/.test(b.avatar));
      run("update users set avatar=? where id=?", b.avatar, req.user.id);
    } else if (op === "view") {
      limit(req.ip + "view" + id, 12, 3600000);
      live(id);
      const actor = req.user?.id || anonIdForIp(req.ip);
      run("insert or ignore into events values('view',?,?,?)", actor, id, now);
    } else if (["like", "follow"].includes(op)) {
      limit(req.ip + op + id, 12, 3600000);
      if (op === "follow") {
        member(req);
        check(profile(id) && id !== req.user.id);
      } else {
        live(id);
      }
      const actor = op === "follow" ? req.user : ensureUser(req, res);
      if (!b.enabled) {
        run(
          "delete from events where kind=? and uid=? and target=?",
          op,
          actor.id,
          id,
        );
      } else {
        run(
          "insert or ignore into events values(?,?,?,?)",
          op,
          actor.id,
          id,
          now,
        );
      }
    } else if (op === "vote") {
      member(req);
      live(id);
      live(b.other);
      check(id !== b.other, "Geçersiz eşleşme.", 400);
      const [a, c] = [id, b.other].sort();
      const question = field(b.question, 60) || "Hangisi daha iyi?";
      const voteDay = day();
      check(
        run(
          "insert or ignore into votes values(?,?,?,?,?,?,?,?)",
          voteDay,
          a,
          c,
          id,
          req.user.id,
          req.ip,
          now,
          question,
        ).changes,
        "Bu eşleşmeye bugün oy verildi.",
        409,
      );
      const votesWinner =
        one(
          "select count(*) n from votes where a=? and b=? and winner=?",
          a,
          c,
          id,
        )?.n || 0;
      const votesOther =
        one(
          "select count(*) n from votes where a=? and b=? and winner=?",
          a,
          c,
          b.other,
        )?.n || 0;
      const total = votesWinner + votesOther;
      const pctWinner = total ? Math.round((votesWinner * 100) / total) : 50;
      let streak = 0;
      const rounds = db.prepare(
        `select v.winner,
          (select sum(case when t.winner=v.winner then 1 else -1 end)
           from votes t where t.a=v.a and t.b=v.b and t.time<=v.time) margin
         from votes v where v.uid=? order by v.time desc, v.rowid desc`
      );
      for (const round of rounds.iterate(req.user.id)) {
        if (round.winner !== id || round.margin <= 0) break;
        streak++;
      }
      return res.json({
        ok: true,
        streak,
        winner: id,
        other: b.other,
        votes: { [id]: votesWinner, [b.other]: votesOther },
        percent: { [id]: pctWinner, [b.other]: 100 - pctWinner },
        total,
      });
    } else if (["report", "suggest"].includes(op)) {
      limit(req.ip + "report", 10, 3600000);
      if (op === "report") live(id);
      const actor = ensureUser(req, res);
      check(
        run(
          "insert or ignore into reports(id,uid,clip,reason) values(?,?,?,?)",
          uuid(),
          actor.id,
          op === "suggest" ? uuid() : id,
          (op === "suggest" ? "Battle önerisi · " : "") +
            field(b.reason, 400, true),
        ).changes,
        "Zaten bildirdiniz.",
        409,
      );
    } else if (["list", "item"].includes(op)) {
      member(req);
      const uid = req.user.id;
      if (op === "item") {
        check(id, "Koleksiyon seçin.", 400);
        check(one("select owner from lists where id=?", id)?.owner === uid);
        live(b.clip);
        if (b.enabled) run("insert or ignore into items values(?,?)", id, b.clip);
        else run("delete from items where list=? and clip=?", id, b.clip);
      } else {
        if (id) check(one("select owner from lists where id=?", id)?.owner === uid);
        const values = [
          field(b.title, 90, true),
          field(b.description, 500),
          +!!b.public,
        ];
        if (id) {
          run(
            "update lists set title=?,description=?,public=? where id=?",
            ...values,
            id,
          );
        } else {
          run("insert into lists values(?,?,?,?,?)", uuid(), uid, ...values);
        }
      }
    } else {
      admin(req);
      const uid = req.user.id;
      if (op === "moderate") {
        const c = clip(id);
        check(
          c &&
            ["İnceleniyor", "Onaylandı", "Yayında", "Reddedildi"].includes(
              b.status,
            ),
          "Geçersiz durum veya sticker.",
          400,
        );
        const published = b.status === "Yayında" ? c.published || now : null;
        run(
          "update clips set title=?,description=?,category=?,tags=?,status=?,reason=?,featured=?,promoted=?,published=? where id=?",
          field(b.title, 90, true),
          field(b.description, 600),
          field(b.category, 50, true),
          field(b.tags),
          b.status,
          field(b.reason, 400, b.status === "Reddedildi"),
          +!!b.featured,
          +!!b.promoted,
          published,
          id,
        );
        if (b.channelPick) run("insert or ignore into channel_picks values(?,?)", id, now);
        else run("delete from channel_picks where clip=?", id);
        log("info", "clip_moderated", { id, status: b.status, by: uid });
      } else if (op === "delete") {
        check(clip(id), "Sticker bulunamadı.", 404);
        run("delete from clips where id=?", id);
        run("delete from items where clip=?", id);
        run("delete from events where target=?", id);
        run("delete from votes where a=? or b=?", id, id);
        run("delete from reports where clip=?", id);
        for (const ext of [".mp4", ".mp4.webp"]) {
          rmSync(path.join(root, id + ext), { force: true });
        }
        log("info", "clip_deleted", { id, by: uid });
      } else if (op === "user") {
        check(id !== uid || !b.blocked, "Kendinizi engelleyemezsiniz.", 400);
        run(
          "update users set verified=?,blocked=? where id=?",
          +!!b.verified,
          +!!b.blocked,
          id,
        );
        if (b.blocked) run("delete from sessions where uid=?", id);
        log("info", "user_updated", { target: id, blocked: !!b.blocked, verified: !!b.verified, by: uid });
      } else if (op === "resolve") {
        run("update reports set done=1 where id=?", id);
      } else if (op === "settings") {
        const settings = {};
        for (const k of [
          "title",
          "description",
          "headline",
          "categories",
          "tags",
          "channel",
          "ad",
          "link",
        ]) {
          settings[k] = field(b[k], 500);
        }
        check(
          !settings.channel || channelPattern.test(settings.channel),
          "Kanal için https://whatsapp.com/channel/... bağlantısı girin.",
          400,
        );
        for (const k of ["link"]) {
          check(
            !settings[k] || /^https:\/\//i.test(settings[k]),
            "HTTPS bağlantısı girin.",
            400,
          );
        }
        run(
          "insert or replace into settings values(1,?)",
          JSON.stringify(settings),
        );
      } else {
        check(false, "Bilinmeyen işlem.", 404);
      }
    }
    res.json({ ok: true });
  });

  function renderHtml({
    req,
    status = 200,
    title,
    description,
    canonicalPath,
    noindex = false,
    ogType = "website",
    ogImage = null,
    ogVideo = null,
    jsonLd = null,
    ssrBody = "",
  }) {
    const origin = originOf(req);
    const settings = config();
    const siteName = settings.title || "Stickerpop";
    const fullTitle = escapeHtml(
      [title, siteName].filter(Boolean).join(" · "),
    );
    const fullDesc = escapeHtml(
      description || settings.description || "Sesli sticker keşfet, indir ve paylaş.",
    );
    const canonical = canonicalPath ? origin + canonicalPath : origin + req.path;
    const headExtras = [
      `<link rel="canonical" href="${escapeHtml(canonical)}">`,
      noindex ? '<meta name="robots" content="noindex, nofollow">' : "",
      `<meta property="og:type" content="${escapeHtml(ogType)}">`,
      `<meta property="og:site_name" content="${escapeHtml(siteName)}">`,
      '<meta property="og:locale" content="tr_TR">',
      `<meta property="og:url" content="${escapeHtml(canonical)}">`,
      `<meta property="og:title" content="${fullTitle}">`,
      `<meta property="og:description" content="${fullDesc}">`,
      ogImage
        ? `<meta property="og:image" content="${escapeHtml(ogImage)}">`
        : "",
      ogVideo
        ? `<meta property="og:video" content="${escapeHtml(ogVideo)}"><meta property="og:video:type" content="video/mp4">`
        : "",
      `<meta name="twitter:card" content="${ogImage ? "summary_large_image" : "summary"}">`,
      `<meta name="twitter:title" content="${fullTitle}">`,
      `<meta name="twitter:description" content="${fullDesc}">`,
      ogImage
        ? `<meta name="twitter:image" content="${escapeHtml(ogImage)}">`
        : "",
      jsonLd
        ? `<script type="application/ld+json">${safeJsonLd(jsonLd)}</script>`
        : "",
    ]
      .filter(Boolean)
      .join("");

    return {
      status,
      html: `<!doctype html><html lang="tr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${fullTitle}</title><meta name="description" content="${fullDesc}">${headExtras}<link rel="icon" href="/mark.svg"><link rel="stylesheet" href="/style.css"><link rel="stylesheet" href="/motion.css"><script defer src="/qr.js"></script><script type="module" src="/app.js"></script></head><body><header></header><main data-status="${status}">${ssrBody || `<h1>${fullTitle}</h1><p>${fullDesc}</p>`}</main><dialog></dialog><aside role="status"></aside></body></html>`,
    };
  }

  app.get(/.*/, (req, res) => {
    const parts = req.path.split("/").filter(Boolean);
    const [page = "", rawId = ""] = parts;
    let id;
    try { id = decodeURIComponent(rawId); }
    catch { return res.status(400).send("Geçersiz adres."); }
    const origin = originOf(req);
    const settings = config();
    const siteName = settings.title || "Stickerpop";

    if (page === "admin" && !req.user?.admin) return res.redirect("/yonetici");

    const noindexPages = new Set(["admin", "yonetici", "hesap", "yukle"]);
    if (noindexPages.has(page)) {
      res.set("Cache-Control", "private, no-store");
      const titles = {
        admin: "Yönetim Paneli",
        yonetici: "Yönetici Girişi",
        hesap: "Hesabım",
        yukle: "Sticker Yükle",
      };
      const out = renderHtml({
        req,
        title: titles[page],
        canonicalPath: "/" + page,
        noindex: true,
      });
      return res.status(out.status).send(out.html);
    }

    if (page === "" && parts.length === 0) {
      res.set("Cache-Control", "public, max-age=60");
      const out = renderHtml({
        req,
        title: "",
        description:
          settings.description ||
          "Sesli sticker arşivi: kısa sesli videoları keşfet, indir, paylaş ve Sticker Battle'da oy ver.",
        canonicalPath: "/",
        jsonLd: {
          "@context": "https://schema.org",
          "@type": "WebSite",
          name: siteName,
          url: origin + "/",
          potentialAction: {
            "@type": "SearchAction",
            target: `${origin}/?q={search_term_string}`,
            "query-input": "required name=search_term_string",
          },
        },
      });
      return res.send(out.html);
    }

    if (page === "sticker" && id) {
      const c = clip(id);
      if (!c || c.status !== "Yayında") {
        const out = renderHtml({
          req,
          status: 404,
          title: "Sticker Bulunamadı",
          description: "Aradığınız sesli sticker yayında değil veya kaldırılmış.",
          noindex: true,
          ssrBody:
            '<h1>Sticker bulunamadı</h1><p>Bu içerik kaldırılmış veya henüz yayınlanmamış olabilir.</p><p><a href="/">Ana sayfaya dön ↗</a></p>',
        });
        return res.status(404).send(out.html);
      }
      const stats = one(
        `select (select count(*) from events where target=? and kind='view') views,
         (select count(*) from events where target=? and kind='like') likes,
         (select name from users where id=?) authorName`,
        c.id,
        c.id,
        c.owner,
      );
      const coverUrl = `${origin}/media/${c.id}/cover`;
      const videoUrl = `${origin}/media/${c.id}/video`;
      const desc =
        c.description ||
        `${c.title} sesli sticker — ${c.category} kategorisinde izle, indir ve WhatsApp'ta paylaş.`;
      res.set("Cache-Control", "public, max-age=300");
      const out = renderHtml({
        req,
        title: c.title,
        description: desc,
        canonicalPath: `/sticker/${c.id}`,
        ogType: "video.other",
        ogImage: coverUrl,
        ogVideo: videoUrl,
        jsonLd: {
          "@context": "https://schema.org",
          "@type": "VideoObject",
          name: c.title,
          description: desc,
          thumbnailUrl: coverUrl,
          contentUrl: videoUrl,
          uploadDate: new Date(c.published || c.created).toISOString(),
          duration: isoDuration(c.duration),
          author: {
            "@type": "Person",
            name: stats?.authorName || c.nick || "Anonim",
          },
          interactionStatistic: [
            {
              "@type": "InteractionCounter",
              interactionType: "https://schema.org/WatchAction",
              userInteractionCount: stats?.views || 0,
            },
            {
              "@type": "InteractionCounter",
              interactionType: "https://schema.org/LikeAction",
              userInteractionCount: stats?.likes || 0,
            },
          ],
        },
        ssrBody: `<article><h1>${escapeHtml(c.title)}</h1><p>${escapeHtml(desc)}</p><p>Kategori: ${escapeHtml(c.category)} ${c.tags ? "· Etiketler: " + escapeHtml(c.tags) : ""}</p></article>`,
      });
      return res.send(out.html);
    }

    if ((page === "kategori" || page === "etiket") && id) {
      const isCat = page === "kategori";
      const label = isCat ? `${id} Sesli Stickerları` : `#${id} Etiketli Stickerlar`;
      const desc = `${label} — ${siteName} arşivinde izle, indir ve paylaş.`;
      res.set("Cache-Control", "public, max-age=120");
      const out = renderHtml({
        req,
        title: label,
        description: desc,
        canonicalPath: `/${page}/${encodeURIComponent(id)}`,
        jsonLd: {
          "@context": "https://schema.org",
          "@type": "CollectionPage",
          name: label,
          description: desc,
          url: `${origin}/${page}/${encodeURIComponent(id)}`,
        },
      });
      return res.send(out.html);
    }

    if (page === "koleksiyon" && id) {
      const uid = req.user?.id || "";
      const item = one(
        "select * from lists where id=? and (public=1 or owner=?)",
        id,
        uid,
      );
      if (!item) {
        const out = renderHtml({
          req,
          status: 404,
          title: "Koleksiyon Bulunamadı",
          noindex: true,
          ssrBody:
            '<h1>Koleksiyon bulunamadı</h1><p>Bu koleksiyon özel olabilir veya silinmiş olabilir.</p><p><a href="/koleksiyonlar">Koleksiyonlara dön ↗</a></p>',
        });
        return res.status(404).send(out.html);
      }
      const isPublic = !!item.public;
      res.set(
        "Cache-Control",
        isPublic ? "public, no-cache" : "private, no-store",
      );
      const out = renderHtml({
        req,
        title: item.title,
        description:
          item.description || `${item.title} sesli sticker koleksiyonu.`,
        canonicalPath: `/koleksiyon/${item.id}`,
        noindex: !isPublic,
        jsonLd: isPublic
          ? {
              "@context": "https://schema.org",
              "@type": "CollectionPage",
              name: item.title,
              description: item.description || "",
              url: `${origin}/koleksiyon/${item.id}`,
            }
          : null,
      });
      return res.send(out.html);
    }

    if (page === "profil" && id) {
      const p = profile(id);
      if (!p) {
        const out = renderHtml({
          req,
          status: 404,
          title: "Profil Bulunamadı",
          noindex: true,
          ssrBody:
            '<h1>Profil bulunamadı</h1><p><a href="/">Ana sayfaya dön ↗</a></p>',
        });
        return res.status(404).send(out.html);
      }
      const clipCount =
        one(
          "select count(*) n from clips where owner=? and status='Yayında'",
          p.id,
        )?.n || 0;
      res.set("Cache-Control", "public, max-age=120");
      const out = renderHtml({
        req,
        title: `${p.name} Profili`,
        description: `${p.name} tarafından paylaşılan ${clipCount} sesli sticker ve koleksiyon.`,
        canonicalPath: `/profil/${p.id}`,
        noindex: clipCount === 0,
        jsonLd: {
          "@context": "https://schema.org",
          "@type": "ProfilePage",
          mainEntity: {
            "@type": "Person",
            name: p.name,
            url: `${origin}/profil/${p.id}`,
          },
        },
      });
      return res.send(out.html);
    }

    if (page === "battle") {
      res.set("Cache-Control", "public, max-age=60");
      const out = renderHtml({
        req,
        title: "Sticker Battle",
        description:
          "İki sesli sticker karşı karşıya! Günlük yarışmalarda ve kategori düellolarında favorini seç.",
        canonicalPath: "/battle",
      });
      return res.send(out.html);
    }

    if (page === "koleksiyonlar") {
      res.set("Cache-Control", "public, max-age=60");
      const out = renderHtml({
        req,
        title: "Sticker Koleksiyonları",
        description: "Kullanıcıların oluşturduğu herkese açık sesli sticker koleksiyonlarını keşfet.",
        canonicalPath: "/koleksiyonlar",
      });
      return res.send(out.html);
    }

    if (page === "araclar") {
      if (id) {
        const t = TOOL_META[id];
        if (!t) {
          const out = renderHtml({
            req,
            status: 404,
            title: "Araç Bulunamadı",
            noindex: true,
            ssrBody:
              '<h1>Araç bulunamadı</h1><p><a href="/araclar">Tüm araçlar ↗</a></p>',
          });
          return res.status(404).send(out.html);
        }
        res.set("Cache-Control", "public, max-age=3600");
        const out = renderHtml({
          req,
          title: t.name,
          description: t.desc,
          canonicalPath: `/araclar/${id}`,
          jsonLd: {
            "@context": "https://schema.org",
            "@type": "WebApplication",
            name: t.name,
            description: t.desc,
            applicationCategory: "MultimediaApplication",
            operatingSystem: "Any",
            offers: { "@type": "Offer", price: "0", priceCurrency: "TRY" },
          },
        });
        return res.send(out.html);
      }
      res.set("Cache-Control", "public, max-age=3600");
      const out = renderHtml({
        req,
        title: "Ücretsiz Online Araçlar",
        description:
          "QR kod, fotoğraf sıkıştırma, boyutlandırma, caps, şekilli nick, video sıkıştırma ve GIF oluşturucu.",
        canonicalPath: "/araclar",
      });
      return res.send(out.html);
    }

    const out = renderHtml({
      req,
      status: 404,
      title: "Sayfa Bulunamadı",
      description: "Aradığınız sayfa bulunamadı.",
      noindex: true,
      ssrBody:
        '<h1>404 · Sayfa bulunamadı</h1><p><a href="/">Ana sayfaya dön ↗</a></p>',
    });
    res.status(404).send(out.html);
  });

  app.use((err, req, res, _next) => {
    if (res.headersSent) return _next(err);
    const status = err instanceof multer.MulterError ? 400 : err.status || 500;
    if (status === 500) {
      log("error", "unhandled_error", {
        path: req.path,
        method: req.method,
        message: err.message,
      });
    }
    const msg =
      status >= 500
        ? "İşlem tamamlanamadı."
        : err.type === "entity.parse.failed" ? "Geçersiz JSON."
        : err instanceof multer.MulterError
          ? "Dosya sınırı 100 MB."
          : err.message;
    res.status(status).json({ error: msg });
  });

  return { app, db, adminKey, root, close: () => { clearInterval(cleanupTimer); db.close(); } };
}

const isMain =
  process.argv[1] &&
  path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url));

if (isMain) {
  if (existsSync(".env")) process.loadEnvFile(".env");
  const port = Number(process.env.ARCHIVE_PORT || 3040);
  const host = process.env.HOST || "127.0.0.1";
  const { app } = createPlatformApp();
  app.listen(port, host, () => {
    console.log(`Stickerpop http://${host}:${port}`);
  });
}
