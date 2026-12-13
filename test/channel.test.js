import assert from "node:assert/strict";
import { mkdtempSync, rmSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import test from "node:test";
import { createPlatformApp } from "../platform/server.js";
import { ChannelPublisher, channelPublisherConfig } from "../src/channel-publisher.js";

process.env.NODE_ENV = "test";
const token = "bot-token-for-tests-0123456789";
const adminPassword = "admin-password-for-tests";

async function startPlatform(options) {
  const tmp = mkdtempSync(path.join(tmpdir(), "stickerpop-channel-"));
  const platform = createPlatformApp({ archiveDir: tmp, adminPassword, ...options });
  const server = await new Promise((resolve) => {
    const s = platform.app.listen(0, "127.0.0.1", () => resolve(s));
  });
  return {
    platform,
    base: `http://127.0.0.1:${server.address().port}`,
    stop() {
      server.close();
      platform.close();
      rmSync(tmp, { recursive: true, force: true });
    },
  };
}

const post = (base, op, body, cookie = "") =>
  fetch(`${base}/action/${op}`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "X-Platform": "1", Cookie: cookie },
    body: JSON.stringify(body),
  });

test("bot kuyruğu yalnızca yönetimin kanala seçtiği yayındaki stickerları verir", async () => {
  const { platform, base, stop } = await startPlatform({ botToken: token });
  const auth = { authorization: `Bearer ${token}` };
  try {
    const add = (id, status) => {
      platform.db.prepare("insert or ignore into users(id,active) values('u1',0)").run();
      platform.db.prepare("insert into clips(id,owner,title,status,created,published,hash,duration,category) values(?,'u1',?,?,?,?,?,1,'Tepki')")
        .run(id, id + " başlık", status, Date.now(), Date.now(), id);
      platform.db.prepare("insert into sticker_assets values(?,?,1)").run(id, `{"format":"stickerpop/1","id":"${id}"}`);
    };
    add("secilen", "Yayında");
    add("secilmeyen", "Yayında");
    add("taslak", "İnceleniyor");

    const login = await post(base, "admin", { password: adminPassword });
    const admin = login.headers.get("set-cookie").split(";")[0];
    const moderate = (id, channelPick) =>
      post(base, "moderate", { id, title: id, category: "Tepki", status: "Yayında", channelPick }, admin);
    assert.equal((await moderate("secilen", true)).status, 200);
    assert.equal((await moderate("secilmeyen", false)).status, 200);
    platform.db.prepare("insert into channel_picks values('taslak',1)").run();

    assert.equal((await fetch(`${base}/bot/queue`)).status, 401);
    assert.equal((await fetch(`${base}/bot/queue`, { headers: { authorization: "Bearer yanlis" } })).status, 401);
    const queue = await (await fetch(`${base}/bot/queue`, { headers: auth })).json();
    assert.deepEqual(queue.map((c) => c.id), ["secilen"]);

    const sticker = await fetch(`${base}/bot/sticker/secilen`, { headers: auth });
    assert.equal((await sticker.json()).id, "secilen");
    assert.equal((await fetch(`${base}/bot/sticker/taslak`, { headers: auth })).status, 404);
    assert.equal(platform.db.prepare("select count(*) n from events where kind='download'").get().n, 0);

    let clips = (await (await fetch(`${base}/data`)).json()).clips;
    assert.deepEqual(clips.find((c) => c.id === "secilen"), { ...clips.find((c) => c.id === "secilen"), channelPick: 1, inChannel: 0 });

    assert.equal((await fetch(`${base}/bot/posted/secilen`, { method: "POST", headers: auth })).status, 403);
    const posted = await fetch(`${base}/bot/posted/secilen`, { method: "POST", headers: { ...auth, "X-Platform": "1" } });
    assert.equal(posted.status, 200);
    assert.deepEqual(await (await fetch(`${base}/bot/queue`, { headers: auth })).json(), []);

    clips = (await (await fetch(`${base}/data`)).json()).clips;
    assert.equal(clips.find((c) => c.id === "secilen").inChannel, 1);
    assert.equal(clips.find((c) => c.id === "secilmeyen").channelPick, 0);

    const bad = await post(base, "settings", { channel: "https://chat.whatsapp.com/Abc" }, admin);
    assert.equal(bad.status, 400);
    const good = await post(base, "settings", { channel: "https://whatsapp.com/channel/0029Abc" }, admin);
    assert.equal(good.status, 200);
  } finally {
    stop();
  }
});

test("bot anahtarı tanımlı değilse kuyruk kapalıdır, kanal bağlantısı ortamdan gelir", async () => {
  const { base, stop } = await startPlatform({ botToken: "", channelUrl: "https://whatsapp.com/channel/0029Kanal42" });
  try {
    const res = await fetch(`${base}/bot/queue`, { headers: { authorization: "Bearer " } });
    assert.equal(res.status, 401);
    const data = await (await fetch(`${base}/data`)).json();
    assert.equal(data.settings.channel, "https://whatsapp.com/channel/0029Kanal42");
  } finally {
    stop();
  }
});

test("kanal yayıncısı seçilen stickerları kanala bir kez gönderir ve siteye bildirir", async () => {
  const tmp = mkdtempSync(path.join(tmpdir(), "stickerpop-pub-"));
  const stateFile = path.join(tmp, "posted.json");
  const calls = [];
  const sent = [];
  const bot = {
    status: "connected",
    sock: {
      newsletterMetadata: async (type, code) => {
        assert.equal(type, "invite");
        return { id: `${code}@newsletter`, thread_metadata: { name: { text: "Stickerpop" } } };
      },
    },
    addLog: () => {},
    sendFromStudio: async ({ targetJid, preparedMedia }) => sent.push([targetJid, preparedMedia.id]),
  };
  const fetchImpl = async (url, opts) => {
    calls.push(`${opts.method} ${url.replace("https://site.test", "")}`);
    assert.equal(opts.headers.authorization, `Bearer ${token}`);
    const p = new URL(url).pathname;
    const body = p === "/bot/queue" ? [{ id: "a" }, { id: "b" }] : p.startsWith("/bot/sticker/") ? { id: p.split("/").pop() } : { ok: true };
    return { ok: true, json: async () => body, text: async () => JSON.stringify(body) };
  };
  try {
    const pub = new ChannelPublisher(bot, {
      siteUrl: "https://site.test", token, channel: "https://whatsapp.com/channel/Abc123",
      stateFile, fetchImpl, unpack: JSON.parse, gapMs: 0,
    });
    await pub.tick();
    assert.deepEqual(sent, [["Abc123@newsletter", "a"], ["Abc123@newsletter", "b"]]);
    assert.deepEqual(JSON.parse(readFileSync(stateFile, "utf8")), ["a", "b"]);
    assert.ok(calls.includes("POST /bot/posted/a") && calls.includes("POST /bot/posted/b"));

    // Site veritabanı sıfırlansa bile aynı sticker kanala tekrar gönderilmez.
    const again = new ChannelPublisher(bot, {
      siteUrl: "https://site.test", token, channel: "Abc123@newsletter",
      stateFile, fetchImpl, unpack: JSON.parse, gapMs: 0,
    });
    calls.length = 0;
    await again.tick();
    assert.equal(sent.length, 2);
    assert.deepEqual(calls, ["GET /bot/queue", "POST /bot/posted/a", "POST /bot/posted/b"]);

    bot.status = "qr";
    calls.length = 0;
    await again.tick();
    assert.deepEqual(calls, []);
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
});

test("kanal yayıncısı ayarları eksikse kapalı kalır", () => {
  assert.equal(channelPublisherConfig({ STICKERPOP_URL: "https://a.test" }), null);
  assert.deepEqual(
    channelPublisherConfig({ STICKERPOP_URL: "https://a.test/", STICKERPOP_BOT_TOKEN: "t", STICKERPOP_CHANNEL: "c" }),
    { siteUrl: "https://a.test", token: "t", channel: "c" },
  );
});
