import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { createHash } from "node:crypto";
import { createPlatformApp } from "../platform/server.js";

test("Google login binds browser, checks PKCE, rejects replay and blocked accounts", async (t) => {
  const archiveDir = mkdtempSync(path.join(tmpdir(), "pop-login-"));
  let calls = 0,
    challenge;
  const google = {
    id: "test",
    secret: "mock",
    async fetch(url, opts) {
      calls++;
      if (url.endsWith("/token")) {
        assert.equal(
          createHash("sha256")
            .update(opts.body.get("code_verifier"))
            .digest("base64url"),
          challenge,
        );
        return Response.json({ access_token: "test-token" });
      }
      assert.equal(opts.headers.Authorization, "Bearer test-token");
      return Response.json({ sub: "user-id" });
    },
  };
  const platform = createPlatformApp({
    archiveDir,
    adminPassword: "test",
    google,
  });
  const server = platform.app.listen(0, "127.0.0.1");
  t.after(() => {
    server.close();
    platform.close();
    rmSync(archiveDir, { recursive: true, force: true });
  });
  await new Promise((resolve) => server.once("listening", resolve));
  const base = "http://127.0.0.1:" + server.address().port;
  const get = (path, cookie = "") =>
    fetch(base + path, { redirect: "manual", headers: { cookie } });
  const begin = async () => {
    const res = await get("/auth/google");
    const url = new URL(res.headers.get("location"));
    assert.equal(url.origin, "https://accounts.google.com");
    assert.equal(
      url.searchParams.get("redirect_uri"),
      base + "/auth/google/callback",
    );
    challenge = url.searchParams.get("code_challenge");
    return [
      "/auth/google/callback?code=test&state=" + url.searchParams.get("state"),
      res.headers.get("set-cookie").split(";")[0],
    ];
  };
  const [url, cookie] = await begin();
  const failed = "/hesap?google=error";
  assert.equal((await get(url)).headers.get("location"), failed);
  assert.equal((await get(url + "x", cookie)).headers.get("location"), failed);
  assert.equal(calls, 0);
  async function login() {
    const args = await begin();
    const result = await get(...args);
    assert.equal(result.headers.get("location"), "/hesap");
    assert.equal((await get(...args)).headers.get("location"), failed);
    const sid = result.headers
      .getSetCookie()
      .find((s) => s.startsWith("sid="))
      .split(";")[0];
    return (await get("/data", sid)).json();
  }
  const first = await login();
  assert.match(first.name, /^pop_/);
  assert.equal(first.admin, false);
  assert.equal((await login()).id, first.id);
  platform.db.prepare("UPDATE users SET blocked=1 WHERE id=?").run(first.id);
  assert.equal((await get(...(await begin()))).headers.get("location"), failed);
  assert.equal(calls, 6);
});
