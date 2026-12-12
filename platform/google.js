import { randomBytes, randomUUID, createHash } from "node:crypto";

const token = () => randomBytes(32).toString("base64url");
const callback = "/auth/google/callback";

async function getSubject(google, attempt, code) {
  const request = google.fetch ?? fetch;
  const response = await request("https://oauth2.googleapis.com/token", {
    method: "POST",
    body: new URLSearchParams({
      client_id: google.id,
      client_secret: google.secret,
      code,
      code_verifier: attempt.verifier,
      redirect_uri: attempt.uri,
      grant_type: "authorization_code",
    }),
    redirect: "error",
    signal: AbortSignal.timeout(10000),
  });
  if (!response.ok) throw Error("token");
  const { access_token } = await response.json();
  if (!access_token) throw Error("token");
  const profile = await request(
    "https://openidconnect.googleapis.com/v1/userinfo",
    {
      headers: { Authorization: "Bearer " + access_token },
      redirect: "error",
      signal: AbortSignal.timeout(10000),
    },
  );
  if (!profile.ok) throw Error("userinfo");
  const { sub } = await profile.json();
  if (typeof sub !== "string" || !sub || sub.length > 255)
    throw Error("subject");
  return sub;
}

export function installGoogle(
  app,
  { google, siteUrl, originOf, limit, db, one, run, setSessionCookie },
) {
  db.exec(
    "CREATE TABLE IF NOT EXISTS google_accounts(subject TEXT PRIMARY KEY, uid TEXT UNIQUE REFERENCES users(id))",
  );
  const attempts = new Map();
  const enabled = (req) =>
    Boolean(
      google.id &&
      google.secret &&
      (/^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(originOf(req)) ||
        (siteUrl && /^https:\/\/[^/]+$/.test(originOf(req)))),
    );
  const cookie = { httpOnly: true, sameSite: "lax", path: callback };
  app.get("/auth/google", (req, res) => {
    res.set("Cache-Control", "no-store");
    if (!enabled(req) || req.user?.name || req.user?.admin)
      return res.redirect("/hesap");
    limit(req.ip + "google", 20, 600000);
    for (const [id, attempt] of attempts)
      if (attempt.until <= Date.now()) attempts.delete(id);
    if (attempts.size >= 2000) return res.sendStatus(429);
    const state = token(),
      verifier = token(),
      browser = token();
    const uri = originOf(req) + callback;
    const ttl = 600000;
    attempts.set(browser, {
      state,
      verifier,
      uri,
      sid: req.token,
      until: Date.now() + ttl,
    });
    res.cookie("g_login", browser, {
      ...cookie,
      maxAge: ttl,
      secure: uri.startsWith("https:"),
    });
    const params = new URLSearchParams({
      client_id: google.id,
      redirect_uri: uri,
      response_type: "code",
      scope: "openid",
      state,
      code_challenge_method: "S256",
      code_challenge: createHash("sha256").update(verifier).digest("base64url"),
    });
    res.redirect("https://accounts.google.com/o/oauth2/v2/auth?" + params);
  });

  app.get(callback, async (req, res) => {
    res.set({ "Cache-Control": "no-store", "Referrer-Policy": "no-referrer" });
    const browser = req.headers.cookie?.match(/(?:^|; *)g_login=([^;]+)/)?.[1];
    const attempt = attempts.get(browser);
    attempts.delete(browser);
    res.clearCookie("g_login", cookie);
    const fail = () => res.redirect("/hesap?google=error");
    if (
      !attempt ||
      attempt.until <= Date.now() ||
      attempt.sid !== req.token ||
      attempt.uri !== originOf(req) + callback ||
      attempt.state !== req.query.state ||
      req.user?.name ||
      req.user?.admin
    )
      return fail();
    if (req.query.error === "access_denied") return res.redirect("/hesap");
    if (typeof req.query.code !== "string" || !req.query.code) return fail();
    try {
      const sub = await getSubject(google, attempt, req.query.code);
      db.exec("BEGIN IMMEDIATE");
      try {
        const known = one(
          "SELECT users.id,blocked FROM google_accounts JOIN users ON users.id=uid WHERE subject=?",
          sub,
        );
        if (known?.blocked) throw Error("blocked");
        const uid = known?.id ?? req.user?.id ?? randomUUID();
        if (!known) {
          // A public alias keeps the Google identity private.
          const name = "pop_" + randomBytes(6).toString("hex");
          if (req.user) {
            if (
              !run(
                "UPDATE users SET name=? WHERE id=? AND name IS NULL AND blocked=0",
                name,
                uid,
              ).changes
            )
              throw Error("guest");
          } else
            run(
              "INSERT INTO users(id,name,active) VALUES(?,?,?)",
              uid,
              name,
              Date.now(),
            );
          run("INSERT INTO google_accounts(subject,uid) VALUES(?,?)", sub, uid);
        }
        setSessionCookie(req, res, uid);
        db.exec("COMMIT");
      } catch (err) {
        db.exec("ROLLBACK");
        throw err;
      }
      res.redirect("/hesap");
    } catch {
      fail();
    }
  });
  return enabled;
}
