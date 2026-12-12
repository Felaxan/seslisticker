import express from "express";
import multer from "multer";
import { DatabaseSync } from "node:sqlite";
import {
  randomUUID as uuid,
  randomBytes,
  timingSafeEqual,
  scrypt,
} from "node:crypto";
import { promisify } from "node:util";
import { mkdirSync, rmSync } from "node:fs";
import path from "node:path";
import { convert } from "./media.js";
const app = express();
const root = path.resolve(process.env.ARCHIVE_DIR || "archive-data");
mkdirSync(root, { recursive: true });
const db = new DatabaseSync(path.join(root, "archive.db"));
const all = (sql, ...args) => db.prepare(sql).all(...args);
const one = (sql, ...args) => db.prepare(sql).get(...args);
const run = (sql, ...args) => db.prepare(sql).run(...args);
db.exec(`
PRAGMA journal_mode=WAL;
CREATE TABLE IF NOT EXISTS users(id TEXT PRIMARY KEY,name TEXT UNIQUE,password TEXT,avatar TEXT,blocked INTEGER DEFAULT 0,verified INTEGER DEFAULT 0,active INTEGER);
CREATE TABLE IF NOT EXISTS sessions(token TEXT PRIMARY KEY,uid TEXT,expires INTEGER,admin INTEGER DEFAULT 0);
CREATE TABLE IF NOT EXISTS clips(id TEXT PRIMARY KEY,owner TEXT,title TEXT,description TEXT,nick TEXT,category TEXT,tags TEXT,duration REAL,hash TEXT UNIQUE,status TEXT DEFAULT 'İnceleniyor',reason TEXT DEFAULT '',featured INTEGER DEFAULT 0,promoted INTEGER DEFAULT 0,created INTEGER,published INTEGER);
CREATE TABLE IF NOT EXISTS events(kind TEXT,uid TEXT,target TEXT,time INTEGER,PRIMARY KEY(kind,uid,target));
CREATE TABLE IF NOT EXISTS lists(id TEXT PRIMARY KEY,owner TEXT,title TEXT,description TEXT,public INTEGER);
CREATE TABLE IF NOT EXISTS items(list TEXT,clip TEXT,PRIMARY KEY(list,clip));
CREATE TABLE IF NOT EXISTS votes(day TEXT,a TEXT,b TEXT,winner TEXT,uid TEXT,ip TEXT,time INTEGER,question TEXT,UNIQUE(day,a,b,uid),UNIQUE(day,a,b,ip));
CREATE TABLE IF NOT EXISTS reports(id TEXT PRIMARY KEY,uid TEXT,clip TEXT,reason TEXT,done INTEGER DEFAULT 0,UNIQUE(uid,clip));
CREATE TABLE IF NOT EXISTS settings(id INTEGER PRIMARY KEY,json TEXT);
CREATE INDEX IF NOT EXISTS event_target ON events(target,kind);
CREATE INDEX IF NOT EXISTS vote_winner ON votes(winner);
CREATE INDEX IF NOT EXISTS clip_owner ON clips(owner);
`);
const config = () =>
  JSON.parse(one("select json from settings where id=1")?.json || "{}");
const adminKey = process.env.ADMIN_PASSWORD || randomBytes(18).toString("hex");
if (!process.env.ADMIN_PASSWORD)
  console.log("Geçici yönetici parolası", adminKey);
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
  check(c?.status === "Yayında");
  return c;
};
const profile = (id) =>
  one(
    "select id,name,avatar,verified,(select count(*) from events where kind='follow' and target=users.id) followers from users where id=? and name is not null",
    id,
  );
const limits = new Map();
function limit(key, max, ms = 60000) {
  const now = Date.now();
  let bucket = limits.get(key);
  if (!bucket || bucket.end < now)
    limits.set(key, (bucket = { count: 0, end: now + ms }));
  check(++bucket.count <= max, "Çok fazla deneme. Biraz bekleyin.", 429);
}
setInterval(() => {
  for (const [k, v] of limits) if (v.end < Date.now()) limits.delete(k);
  run("delete from sessions where expires<?", Date.now());
}, 60000).unref();
app.disable("x-powered-by");
app.use((req, res, next) => {
  res.set({
    "X-Content-Type-Options": "nosniff",
    "Content-Security-Policy":
      "default-src 'self'; img-src 'self' data: blob:; media-src 'self' blob:; style-src 'self' 'unsafe-inline'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'",
  });
  next();
});
app.use(express.static(path.resolve("platform/web"), { index: false }));
app.get("/qr.js", (req, res) =>
  res.sendFile(path.resolve("node_modules/qrcode-generator/dist/qrcode.js")),
);
app.use(express.json({ limit: "160kb" }));
function session(req, res, uid, admin = false) {
  const token = uuid();
  const ttl = admin ? 8 * 3600000 : 30 * 86400000;
  run("delete from sessions where token=?", req.token);
  run(
    "insert into sessions values(?,?,?,?)",
    token,
    uid,
    Date.now() + ttl,
    +admin,
  );
  res.cookie("sid", token, {
    httpOnly: true,
    sameSite: "lax",
    secure: req.secure || process.env.SECURE_COOKIE === "1",
    maxAge: ttl,
  });
}
app.use((req, res, next) => {
  res.set("Cache-Control", "private, no-store");
  if (req.method === "POST") {
    check(req.get("X-Platform") === "1");
    limit(req.ip, 150);
  }
  req.token = req.headers.cookie?.match(/(?:^|; *)sid=([^;]+)/)?.[1] || "";
  const user = one(
    "select users.*,sessions.admin from sessions join users on users.id=uid where token=? and expires>?",
    req.token,
    Date.now(),
  );
  if (!user) {
    limit(req.ip + "guest", 40, 3600000);
    check(req.method === "GET", "Oturum süresi doldu. Sayfayı yenileyin.", 401);
    const id = uuid();
    run("insert into users(id,active) values(?,?)", id, Date.now());
    session(req, res, id);
    req.user = { id };
  } else {
    check(!user.blocked, "Hesap engellendi.");
    req.user = user;
    if (Date.now() - user.active > 60000)
      run("update users set active=? where id=?", Date.now(), user.id);
  }
  next();
});
const member = (req) => check(req.user.name, "Önce üye girişi yapın.");
const admin = (req) => check(req.user.admin);
app.get("/media/:id/:type", (req, res) => {
  const c = clip(req.params.id);
  check(
    c && (c.status === "Yayında" || req.user.admin || c.owner === req.user.id),
  );
  res.sendFile(
    path.join(
      root,
      c.id + ".mp4" + (req.params.type === "cover" ? ".webp" : ""),
    ),
  );
});
const upload = multer({
  dest: root,
  limits: { files: 1, fileSize: 32 * 1024 * 1024, fields: 8, fieldSize: 4096 },
});
app.post(
  "/upload/:mode",
  (req, res, next) => {
    limit(req.ip + "upload", 20, 3600000);
    next();
  },
  upload.single("file"),
  async (req, res) => {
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
      if (mode === "archive")
        check(
          b.consent === "1" && field(b.title, 90, true),
          "Yayın izni gerekiyor.",
          400,
        );
      const { duration, hash } = await convert(req.file, target, mode);
      if (mode !== "archive")
        return res.download(target, () => rmSync(target, { force: true }));
      check(
        !one("select id from clips where hash=?", hash),
        "Bu video zaten yüklenmiş.",
        409,
      );
      run(
        "insert into clips(id,owner,title,description,nick,category,tags,duration,hash,created) values(?,?,?,?,?,?,?,?,?,?)",
        id,
        req.user.id,
        field(b.title, 90, true),
        field(b.description, 600),
        field(b.nick, 40),
        field(b.category, 50) || "Diğer",
        field(b.tags),
        duration,
        hash,
        Date.now(),
      );
      res.json({ id });
    } catch (err) {
      rmSync(target, { force: true });
      rmSync(target + ".webp", { force: true });
      throw Object.assign(err, { status: err.status || 400 });
    } finally {
      if (req.file) rmSync(req.file.path, { force: true });
    }
  },
);
const counts = `select c.id,c.title,c.description,c.nick,c.category,c.tags,c.duration,c.featured,c.promoted,c.published,u.name,u.verified,case when u.name is not null then u.id end creator,
(select count(*) from events where target=c.id and kind='like') likes,
(select count(*) from events where target=c.id and kind='view') views,
(select count(*) from events where target=c.id and time>unixepoch()*1000-259200000) trend,
(select count(*) from votes where winner=c.id) wins,
(select count(*) from votes where a=c.id or b=c.id) matches,
exists(select 1 from events where target=c.id and kind='like' and uid=?) liked
from clips c join users u on c.owner=u.id where c.status='Yayında'`;
app.get("/data", (req, res) => {
  const { id, name, admin } = req.user;
  const lists = all(
    "select l.*,u.name from lists l join users u on l.owner=u.id where public=1 or owner=?",
    id,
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
  res.json({
    id,
    name,
    admin: !!admin,
    settings: config(),
    clips: all(counts, id),
    lists,
    weekly,
    today,
    mine: all(
      "select id,title,status,reason from clips where owner=? order by created desc",
      id,
    ),
    following: all(
      "select target from events where uid=? and kind='follow'",
      id,
    ).map((r) => r.target),
    voted: all(
      "select a,b from votes where day=? and (uid=? or ip=?)",
      today,
      id,
      req.ip,
    ),
  });
});
app.get("/profiles/:id", (req, res) => {
  const p = profile(req.params.id);
  check(p);
  res.json(p);
});
app.get("/manage", (req, res) => {
  admin(req);
  res.json({
    clips: all("select * from clips order by created desc"),
    users: all(
      "select id,name,blocked,verified,active from users order by active desc",
    ),
    reports: all("select * from reports order by rowid desc"),
  });
});

app.post("/action/:op", async (req, res) => {
  const { op } = req.params;
  const b = req.body;
  const uid = req.user.id;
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
      session(req, res, uid, true);
    } else {
      const name = field(b.name, 26, true).toLocaleLowerCase("tr");
      check(
        /^[\p{L}0-9_]{3,26}$/u.test(name) && password.length >= 8,
        "En az 3 karakterli kullanıcı adı ve 8 karakterli parola gerekli.",
        400,
      );
      const user = one("select * from users where name=?", name);
      const salt = user?.id || uid;
      const hash = Buffer.from(
        await promisify(scrypt)(password, salt, 64),
      ).toString("hex");
      if (op === "register") {
        check(
          !user && !req.user.name,
          "Kullanıcı adı alınmış veya zaten giriş yaptınız.",
        );
        check(
          run(
            "update or ignore users set name=?,password=? where id=? and name is null",
            name,
            hash,
            uid,
          ).changes,
          "Ad kullanılıyor.",
        );
        session(req, res, uid);
      } else {
        check(
          user &&
            !user.blocked &&
            timingSafeEqual(Buffer.from(user.password), Buffer.from(hash)),
          "Giriş başarısız.",
        );
        session(req, res, user.id);
      }
    }
  } else if (op === "logout") {
    run("delete from sessions where token=?", req.token);
    res.clearCookie("sid");
  } else if (op === "avatar") {
    member(req);
    check(/^data:image\/jpeg;base64,[A-Za-z0-9+/=]{1,120000}$/.test(b.avatar));
    run("update users set avatar=? where id=?", b.avatar, uid);
  } else if (["like", "view", "follow"].includes(op)) {
    limit(req.ip + op + id, 12, 3600000);
    if (op === "follow") {
      member(req);
      check(profile(id) && id !== uid);
    } else live(id);
    if (op !== "view" && !b.enabled)
      run(
        "delete from events where kind=? and uid=? and target=?",
        op,
        uid,
        id,
      );
    else run("insert or ignore into events values(?,?,?,?)", op, uid, id, now);
  } else if (op === "vote") {
    member(req);
    live(id);
    live(b.other);
    check(id !== b.other);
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
        uid,
        req.ip,
        now,
        question,
      ).changes,
      "Bu eşleşmeye bugün oy verildi.",
    );
  } else if (["report", "suggest"].includes(op)) {
    limit(req.ip + "report", 10, 3600000);
    if (op === "report") live(id);
    check(
      run(
        "insert or ignore into reports(id,uid,clip,reason) values(?,?,?,?)",
        uuid(),
        uid,
        op === "suggest" ? uuid() : id,
        (op === "suggest" ? "Battle önerisi · " : "") +
          field(b.reason, 400, true),
      ).changes,
      "Zaten bildirdiniz.",
    );
  } else if (["list", "item"].includes(op)) {
    member(req);
    if (id) check(one("select owner from lists where id=?", id)?.owner === uid);
    if (op === "item") {
      live(b.clip);
      if (b.enabled) run("insert or ignore into items values(?,?)", id, b.clip);
      else run("delete from items where list=? and clip=?", id, b.clip);
    } else {
      const values = [
        field(b.title, 90, true),
        field(b.description, 500),
        +!!b.public,
      ];
      if (id)
        run(
          "update lists set title=?,description=?,public=? where id=?",
          ...values,
          id,
        );
      else run("insert into lists values(?,?,?,?,?)", uuid(), uid, ...values);
    }
  } else {
    admin(req);
    if (op === "moderate") {
      const c = clip(id);
      check(
        c &&
          ["İnceleniyor", "Onaylandı", "Yayında", "Reddedildi"].includes(
            b.status,
          ),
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
    } else if (op === "delete") {
      check(clip(id));
      run("delete from clips where id=?", id);
      run("delete from items where clip=?", id);
      run("delete from events where target=?", id);
      run("delete from votes where a=? or b=?", id, id);
      for (const ext of [".mp4", ".mp4.webp"])
        rmSync(path.join(root, id + ext), { force: true });
    } else if (op === "user") {
      check(id !== uid || !b.blocked);
      run(
        "update users set verified=?,blocked=? where id=?",
        +!!b.verified,
        +!!b.blocked,
        id,
      );
    } else if (op === "resolve")
      run("update reports set done=1 where id=?", id);
    else if (op === "settings") {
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
      ])
        settings[k] = field(b[k], 500);
      for (const k of ["channel", "link"])
        check(
          !settings[k] || /^https:\/\//i.test(settings[k]),
          "HTTPS bağlantısı girin.",
        );
      run(
        "insert or replace into settings values(1,?)",
        JSON.stringify(settings),
      );
    } else check(false);
  }
  res.json({ ok: true });
});
const escape = (s) =>
  String(s)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll('"', "&quot;");
app.get(/.*/, (req, res) => {
  const [, page, id] = req.path.split("/");
  if (page === "admin" && !req.user.admin) return res.redirect("/yonetici");
  const settings = config();
  let item;
  if (page === "koleksiyon") {
    item = one(
      "select * from lists where id=? and (public=1 or owner=?)",
      id,
      req.user.id,
    );
    check(item);
  } else if (page === "sticker") item = live(id);
  else if (page === "profil") item = { title: profile(id)?.name };
  const title = escape(
    [item?.title, settings.title || "Stickerpop"].filter(Boolean).join(" · "),
  );
  const description = escape(
    item?.description ||
      settings.description ||
      "Sesli sticker keşfet ve paylaş.",
  );
  res.send(
    `<!doctype html><html lang="tr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${title}</title><meta name="description" content="${description}"><meta property="og:title" content="${title}"><meta property="og:description" content="${description}"><link rel="stylesheet" href="/style.css"><script defer src="/qr.js"></script><script defer src="/app.js"></script></head><body><header></header><main><h1>${title}</h1><p>${description}</p></main><dialog></dialog><aside role="status"></aside></body></html>`,
  );
});
app.use((err, req, res, next) => {
  const status = err instanceof multer.MulterError ? 400 : err.status || 500;
  if (status === 500) console.error(err);
  res.status(status).json({
    error:
      status === 500
        ? "İşlem tamamlanamadı."
        : err instanceof multer.MulterError
          ? "Dosya sınırı 32 MB."
          : err.message,
  });
});
app.listen(Number(process.env.ARCHIVE_PORT || 3040), "127.0.0.1", () =>
  console.log(
    "Stickerpop http://127.0.0.1:" + (process.env.ARCHIVE_PORT || 3040),
  ),
);
