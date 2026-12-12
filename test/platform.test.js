import assert from "node:assert/strict";
import { execFile as execFileCb } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import test from "node:test";
import { promisify } from "node:util";
import { createPlatformApp } from "../platform/server.js";
import { DatabaseSync } from "node:sqlite";
import { unpackSticker } from "../src/sticker-package.js";
import { probeMediaInfo } from "../src/converter.js";

const execFile = promisify(execFileCb);

async function makeSampleMp4(filePath, freq = 440) {
  await execFile("ffmpeg", [
    "-y",
    "-hide_banner",
    "-loglevel",
    "error",
    "-f",
    "lavfi",
    "-i",
    "testsrc=duration=1.2:size=320x240:rate=12",
    "-f",
    "lavfi",
    "-i",
    `sine=frequency=${freq}:duration=1.2`,
    "-c:v",
    "libx264",
    "-pix_fmt",
    "yuv420p",
    "-c:a",
    "aac",
    "-shortest",
    filePath,
  ]);
}

function cookieFrom(res) {
  const raw = res.headers.get("set-cookie");
  if (!raw) return "";
  return raw.split(";")[0];
}

test("Stickerpop platformu uçtan uca SEO, güvenlik, yükleme, indirme, battle, koleksiyon ve admin akışları", async () => {
  process.env.NODE_ENV = "test";
  const tmp = mkdtempSync(path.join(tmpdir(), "stickerpop-test-"));
  const adminPassword = "test-admin-secret-123";
  const platform = createPlatformApp({
    archiveDir: tmp,
    adminPassword,
    siteUrl: "https://stickerpop.example",
  });

  const server = await new Promise((resolve) => {
    const s = platform.app.listen(0, "127.0.0.1", () => resolve(s));
  });
  const base = `http://127.0.0.1:${server.address().port}`;

  const mp4A = path.join(tmp, "sampleA.mp4");
  const mp4B = path.join(tmp, "sampleB.mp4");

  try {
    await makeSampleMp4(mp4A, 440);
    await makeSampleMp4(mp4B, 660);

    // 1. Health & SEO endpoints
    const health = await (await fetch(`${base}/health`)).json();
    assert.equal(health.ok, true);
    assert.equal(health.db, true);

    const robotsRes = await fetch(`${base}/robots.txt`);
    assert.equal(robotsRes.status, 200);
    const robots = await robotsRes.text();
    assert.match(robots, /Disallow: \/admin/);
    assert.match(robots, /Sitemap: https:\/\/stickerpop\.example\/sitemap\.xml/);

    // 2. Crawler safety: 45 cookieless GETs must not hit 429 or bloat users table
    for (let i = 0; i < 45; i++) {
      const r = await fetch(`${base}/`);
      assert.equal(r.status, 200);
    }
    const guestCount = platform.db.prepare("select count(*) n from users").get().n;
    assert.equal(guestCount, 0, "Anonim GET istekleri users tablosuna satır açmamalı");

    // 3. 404 & noindex checks
    const notFound = await fetch(`${base}/sticker/olmayan-id`);
    assert.equal(notFound.status, 404);
    assert.match(await notFound.text(), /noindex, nofollow/);

    const loginPage = await fetch(`${base}/yonetici`);
    assert.equal(loginPage.status, 200);
    assert.match(await loginPage.text(), /noindex, nofollow/);

    // 4. Upload security checks
    // 4a. Missing X-Platform header -> 403
    const csrfRes = await fetch(`${base}/action/like`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: "x", enabled: true }),
    });
    assert.equal(csrfRes.status, 403);

    // 4b. Fake MP4 content -> 400
    const fakeForm = new FormData();
    fakeForm.append("title", "Sahte");
    fakeForm.append("consent", "1");
    fakeForm.append(
      "file",
      new Blob(["not a real video file at all"], { type: "video/mp4" }),
      "fake.mp4",
    );
    const fakeRes = await fetch(`${base}/upload/archive`, {
      method: "POST",
      headers: { "X-Platform": "1" },
      body: fakeForm,
    });
    assert.equal(fakeRes.status, 400);

    // 5. Real video upload as guest -> receives cookie, status İnceleniyor
    const fs = await import("node:fs/promises");
    const formA = new FormData();
    formA.append("title", "Komik Tepki");
    formA.append("description", "Harika sesli sticker");
    formA.append("category", "Tepki");
    formA.append("tags", "komik,tepki");
    formA.append("nick", "Misafir1");
    formA.append("consent", "1");
    formA.append("file", new Blob([await fs.readFile(mp4A)], { type: "video/mp4" }), "a.mp4");

    const upA = await fetch(`${base}/upload/archive`, {
      method: "POST",
      headers: { "X-Platform": "1" },
      body: formA,
    });
    assert.equal(upA.status, 200);
    const guestCookie = cookieFrom(upA);
    assert.ok(guestCookie.startsWith("sid="));
    const { id: clipA } = await upA.json();
    assert.ok(clipA);

    // Duplicate upload -> 409
    const dupForm = new FormData();
    dupForm.append("title", "Kopya");
    dupForm.append("consent", "1");
    dupForm.append("file", new Blob([await fs.readFile(mp4A)], { type: "video/mp4" }), "a.mp4");
    const dupRes = await fetch(`${base}/upload/archive`, {
      method: "POST",
      headers: { "X-Platform": "1", Cookie: guestCookie },
      body: dupForm,
    });
    assert.equal(dupRes.status, 409);

    // Unpublished media blocked for public, allowed for owner
    assert.equal((await fetch(`${base}/media/${clipA}/video`)).status, 403);
    assert.equal((await fetch(`${base}/download/${clipA}`)).status, 404);
    assert.equal((await fetch(`${base}/sound/${clipA}`)).status, 404);
    const prepared = await fetch(`${base}/sound/${clipA}`, {headers:{Cookie:guestCookie}});
    assert.equal(prepared.status, 200);
    assert.match(prepared.headers.get("content-disposition"), /\.stickerpop/);
    const soundSticker = unpackSticker(await prepared.text());
    assert.ok(soundSticker.isAnimated && soundSticker.hasAudio);
    assert.equal(soundSticker.audioBuffer.toString("ascii",0,4), "OggS");
    assert.equal(
      (await fetch(`${base}/media/${clipA}/video`, { headers: { Cookie: guestCookie } })).status,
      200,
    );

    // Upload second clip (for Battle)
    const formB = new FormData();
    formB.append("title", "Kedi Sesi");
    formB.append("startSec", "0.4");
    formB.append("endSec", "1.0");
    formB.append("category", "Tepki");
    formB.append("tags", "kedi");
    formB.append("consent", "1");
    formB.append("file", new Blob([await fs.readFile(mp4B)], { type: "video/mp4" }), "b.mp4");
    const upB = await fetch(`${base}/upload/archive`, {
      method: "POST",
      headers: { "X-Platform": "1", Cookie: guestCookie },
      body: formB,
    });
    assert.equal(upB.status, 200);
    const { id: clipB } = await upB.json();
    const trimmed = await probeMediaInfo(path.join(tmp, clipB + ".mp4"));
    assert.ok(trimmed.hasAudio && Math.abs(trimmed.durationSec - 0.6) < 0.05);
    const invalid = new FormData();
    invalid.append("title", "Geçersiz aralık");
    invalid.append("consent", "1");
    invalid.append("startSec", "1.1");
    invalid.append("endSec", "0.1");
    invalid.append("file", new Blob([await fs.readFile(mp4A)]), "test.mp4");
    assert.equal((await fetch(`${base}/upload/archive`, {
      method: "POST", headers: { "X-Platform": "1" }, body: invalid,
    })).status, 400);

    // 6. Guest registers account -> claims existing uploads
    const regRes = await fetch(`${base}/action/register`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-Platform": "1",
        Cookie: guestCookie,
      },
      body: JSON.stringify({ name: "uretici1", password: "parola1234" }),
    });
    assert.equal(regRes.status, 200);
    const userCookie = cookieFrom(regRes);
    const coverRequest = (cookie, theme, origin = "https://stickerpop.example") =>
      fetch(`${base}/action/cover`, {
        method: "POST",
        headers: { "Content-Type": "application/json", "X-Platform": "1", Cookie: cookie, Origin: origin },
        body: JSON.stringify({ theme }),
      });
    assert.equal((await coverRequest(guestCookie, "orbit")).status, 401);
    assert.equal((await coverRequest(userCookie, "unknown")).status, 400);
    assert.equal((await coverRequest(userCookie, "orbit", "https://other.example")).status, 403);
    assert.equal((await coverRequest(userCookie, "orbit")).status, 200);

    // 7. Admin login & moderation
    const badAdmin = await fetch(`${base}/action/admin`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "X-Platform": "1" },
      body: JSON.stringify({ password: "wrong" }),
    });
    assert.equal(badAdmin.status, 403);

    const adminLogin = await fetch(`${base}/action/admin`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "X-Platform": "1" },
      body: JSON.stringify({ password: adminPassword }),
    });
    assert.equal(adminLogin.status, 200);
    const adminCookie = cookieFrom(adminLogin);

    for (const [cid, title, tags] of [
      [clipA, "Komik Tepki", "komik,tepki"],
      [clipB, "Kedi Sesi", "kedi"],
    ]) {
      const modRes = await fetch(`${base}/action/moderate`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-Platform": "1",
          Cookie: adminCookie,
        },
        body: JSON.stringify({
          id: cid,
          title,
          description: "Açıklama",
          category: "Tepki",
          tags,
          status: "Yayında",
          reason: "",
          featured: true,
          promoted: false,
        }),
      });
      assert.equal(modRes.status, 200);
    }

    // 8. Published SEO, caching, download, pagination
    const stickerHtml = await (await fetch(`${base}/sticker/${clipA}`)).text();
    assert.match(stickerHtml, /"@type":"VideoObject"/);
    assert.match(stickerHtml, /rel="canonical" href="https:\/\/stickerpop\.example\/sticker\//);
    assert.match(stickerHtml, /og:image/);
    assert.match(stickerHtml, /og:video/);

    const sitemap = await (await fetch(`${base}/sitemap.xml`)).text();
    assert.match(sitemap, new RegExp(`/sticker/${clipA}`));
    assert.match(sitemap, /\/kategori\/Tepki/);

    const coverRes = await fetch(`${base}/media/${clipA}/cover`);
    assert.equal(coverRes.status, 200);
    // Revalidate public covers so unpublishing takes effect on the next request.
    assert.match(coverRes.headers.get("cache-control") || "", /no-cache/);

    const dlRes = await fetch(`${base}/download/${clipA}`);
    assert.equal(dlRes.status, 200);
    assert.match(dlRes.headers.get("content-disposition") || "", /attachment; filename=/);
    assert.ok((await dlRes.arrayBuffer()).byteLength > 1000);

    const apiClips = await (await fetch(`${base}/api/clips?category=Tepki&q=komik`)).json();
    assert.equal(apiClips.total, 1);
    assert.equal(apiClips.items[0].id, clipA);
    assert.equal(apiClips.items[0].downloads, 1);

    // 9. Battle vote & duplicate prevention
    const vote1 = await fetch(`${base}/action/vote`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-Platform": "1",
        Cookie: userCookie,
      },
      body: JSON.stringify({ id: clipA, other: clipB, question: "Hangisi daha komik?" }),
    });
    assert.equal(vote1.status, 200);
    const vote1Data = await vote1.json();
    assert.equal(vote1Data.ok, true);
    assert.equal(vote1Data.winner, clipA);
    assert.equal(vote1Data.total, 1);
    assert.equal(vote1Data.streak, 1);
    assert.equal(vote1Data.percent[clipA], 100);
    assert.equal(vote1Data.percent[clipB], 0);

    const voteDup = await fetch(`${base}/action/vote`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-Platform": "1",
        Cookie: userCookie,
      },
      body: JSON.stringify({ id: clipB, other: clipA, question: "Hangisi daha komik?" }),
    });
    assert.equal(voteDup.status, 409);

    // 10. Collections & item ownership security
    const badItem = await fetch(`${base}/action/item`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-Platform": "1",
        Cookie: userCookie,
      },
      body: JSON.stringify({ id: "", clip: clipA, enabled: true }),
    });
    assert.equal(badItem.status, 400);

    const createList = await fetch(`${base}/action/list`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-Platform": "1",
        Cookie: userCookie,
      },
      body: JSON.stringify({ title: "Favoriler", description: "En iyiler", public: true }),
    });
    assert.equal(createList.status, 200);

    // 11. Admin DB backup (allowed for admin, forbidden for regular user)
    const userBackup = await fetch(`${base}/manage/backup`, {
      headers: { Cookie: userCookie },
    });
    assert.equal(userBackup.status, 403);

    const adminBackup = await fetch(`${base}/manage/backup`, {
      headers: { Cookie: adminCookie },
    });
    assert.equal(adminBackup.status, 200);
    const dbBytes = Buffer.from(await adminBackup.arrayBuffer());
    assert.equal(dbBytes.includes(Buffer.from(adminCookie.split("=")[1])), false);
    assert.equal(dbBytes.subarray(0, 15).toString("ascii"), "SQLite format 3");
    const backupPath = path.join(tmp, "verify.db");
    await fs.writeFile(backupPath, dbBytes);
    const backup = new DatabaseSync(backupPath, { readOnly: true });
    try {
      assert.equal(backup.prepare("select count(*) n from sessions").get().n, 0);
      assert.equal(backup.prepare("select theme from covers").get().theme, "orbit");
    } finally {
      backup.close();
    }

    // 12. Video tool conversion (GIF)
    const gifForm = new FormData();
    gifForm.append("file", new Blob([await fs.readFile(mp4A)], { type: "video/mp4" }), "a.mp4");
    const gifRes = await fetch(`${base}/upload/gif`, {
      method: "POST",
      headers: { "X-Platform": "1" },
      body: gifForm,
    });
    assert.equal(gifRes.status, 200);
    const gifBuf = Buffer.from(await gifRes.arrayBuffer());
    assert.equal(gifBuf.subarray(0, 4).toString("ascii"), "GIF8");
  } finally {
    await new Promise((r) => server.close(r));
    platform.close();
    rmSync(tmp, { recursive: true, force: true });
  }
});
