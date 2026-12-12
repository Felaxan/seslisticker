import assert from "node:assert/strict";
import { mkdtempSync, rmSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import test from "node:test";
import { createPlatformApp } from "../platform/server.js";
import { GroupPublisher, groupPublisherConfig } from "../src/group-publisher.js";

process.env.NODE_ENV = "test";
const token = "bot-token-for-tests-0123456789";

test("bot kuyruğu yalnızca doğru anahtarla yayındaki stickerları verir ve gruba ekleneni işaretler", async () => {
  const tmp = mkdtempSync(path.join(tmpdir(), "stickerpop-group-"));
  const platform = createPlatformApp({ archiveDir: tmp, adminPassword: "x".repeat(20), botToken: token });
  const server = await new Promise((resolve) => {
    const s = platform.app.listen(0, "127.0.0.1", () => resolve(s));
  });
  const base = `http://127.0.0.1:${server.address().port}`;
  const auth = { authorization: `Bearer ${token}` };
  try {
    const add = (id, status) => {
      platform.db.prepare("insert or ignore into users(id,active) values('u1',0)").run();
      platform.db.prepare("insert into clips(id,owner,title,status,created,published,hash,duration,category) values(?,'u1',?,?,?,?,?,1,'Tepki')")
        .run(id, id + " başlık", status, Date.now(), Date.now(), id);
      platform.db.prepare("insert into sticker_assets values(?,?,1)").run(id, `{"format":"stickerpop/1","id":"${id}"}`);
    };
    add("yayinda", "Yayında");
    add("taslak", "İnceleniyor");

    assert.equal((await fetch(`${base}/bot/queue`)).status, 401);
    assert.equal((await fetch(`${base}/bot/queue`, { headers: { authorization: "Bearer yanlis" } })).status, 401);

    const queue = await (await fetch(`${base}/bot/queue`, { headers: auth })).json();
    assert.deepEqual(queue.map((c) => c.id), ["yayinda"]);

    const sticker = await fetch(`${base}/bot/sticker/yayinda`, { headers: auth });
    assert.equal((await sticker.json()).id, "yayinda");
    assert.equal((await fetch(`${base}/bot/sticker/taslak`, { headers: auth })).status, 404);
    assert.equal(platform.db.prepare("select count(*) n from events where kind='download'").get().n, 0);

    assert.equal((await fetch(`${base}/bot/posted/yayinda`, { method: "POST", headers: auth })).status, 403);
    const posted = await fetch(`${base}/bot/posted/yayinda`, { method: "POST", headers: { ...auth, "X-Platform": "1" } });
    assert.equal(posted.status, 200);
    assert.deepEqual(await (await fetch(`${base}/bot/queue`, { headers: auth })).json(), []);

    const data = await (await fetch(`${base}/data`)).json();
    assert.equal(data.clips.find((c) => c.id === "yayinda").inGroup, 1);
  } finally {
    server.close();
    platform.close();
    rmSync(tmp, { recursive: true, force: true });
  }
});

test("bot anahtarı tanımlı değilse kuyruk kapalıdır, grup bağlantısı ortamdan gelir", async () => {
  const tmp = mkdtempSync(path.join(tmpdir(), "stickerpop-group-"));
  const platform = createPlatformApp({ archiveDir: tmp, adminPassword: "x".repeat(20), botToken: "", groupUrl: "https://chat.whatsapp.com/Davet42" });
  const server = await new Promise((resolve) => {
    const s = platform.app.listen(0, "127.0.0.1", () => resolve(s));
  });
  try {
    const res = await fetch(`http://127.0.0.1:${server.address().port}/bot/queue`, { headers: { authorization: "Bearer " } });
    assert.equal(res.status, 401);
    const data = await (await fetch(`http://127.0.0.1:${server.address().port}/data`)).json();
    assert.equal(data.settings.group, "https://chat.whatsapp.com/Davet42");
  } finally {
    server.close();
    platform.close();
    rmSync(tmp, { recursive: true, force: true });
  }
});

test("grup yayıncısı yeni stickerları bir kez gönderir ve siteye bildirir", async () => {
  const tmp = mkdtempSync(path.join(tmpdir(), "stickerpop-pub-"));
  const stateFile = path.join(tmp, "posted.json");
  const calls = [];
  const sent = [];
  const bot = {
    status: "connected",
    sock: { groupGetInviteInfo: async (code) => ({ id: `${code}@g.us`, subject: "Stickerpop" }) },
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
    const pub = new GroupPublisher(bot, {
      siteUrl: "https://site.test", token, group: "https://chat.whatsapp.com/Abc123",
      stateFile, fetchImpl, unpack: JSON.parse, gapMs: 0,
    });
    await pub.tick();
    assert.deepEqual(sent, [["Abc123@g.us", "a"], ["Abc123@g.us", "b"]]);
    assert.deepEqual(JSON.parse(readFileSync(stateFile, "utf8")), ["a", "b"]);
    assert.ok(calls.includes("POST /bot/posted/a") && calls.includes("POST /bot/posted/b"));

    // Site kuyruğu sıfırlansa bile aynı sticker gruba tekrar gönderilmez.
    const again = new GroupPublisher(bot, {
      siteUrl: "https://site.test", token, group: "Abc123@g.us",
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

test("grup yayıncısı ayarları eksikse kapalı kalır", () => {
  assert.equal(groupPublisherConfig({ STICKERPOP_URL: "https://a.test" }), null);
  assert.deepEqual(
    groupPublisherConfig({ STICKERPOP_URL: "https://a.test/", STICKERPOP_BOT_TOKEN: "t", STICKERPOP_GROUP: "g" }),
    { siteUrl: "https://a.test", token: "t", group: "g" },
  );
});
