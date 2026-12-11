import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { registerHooks } from "node:module";
import { DatabaseSync } from "node:sqlite";
import { test } from "node:test";

registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier.startsWith("@/server/"))
      return nextResolve(
        new URL(`../server/${specifier.slice(9)}.ts`, import.meta.url).href,
        context,
      );
    if (
      specifier.startsWith(".") &&
      context.parentURL?.includes("/server/") &&
      !/\.[a-z]+$/i.test(specifier)
    )
      return nextResolve(`${specifier}.ts`, context);
    return nextResolve(specifier, context);
  },
});

const auth = await import("../server/domain/corridora-auth.ts");
const { createSession, getUser } = await import("../server/domain/auth.ts");
const { sha256 } = await import("../server/domain/db.ts");
const login = await import("../server/routes/api/auth/login/handler.ts");
const callback = await import("../server/routes/api/auth/callback/handler.ts");
const logout = await import("../server/routes/api/auth/logout/handler.ts");
const register = await import("../server/routes/api/auth/register/handler.ts");
const me = await import("../server/routes/api/me/handler.ts");

const ORIGIN = "https://freebin.org";
const CONFIG = {
  CORRIDORA_DASHBOARD_URL: "https://app.corridora.ai",
  CORRIDORA_API_URL: "https://api.corridora.ai",
};
const SUBJECT = "00000000-0000-4000-8000-000000000001";
const VERIFIER = Buffer.alloc(32, 21).toString("base64url");
const CODE = Buffer.alloc(32, 22).toString("base64url");
const TOKEN = Buffer.alloc(32, 23).toString("base64url");
const ACCOUNT_RETURN_HASH = await sha256("/account");
const profile = (overrides = {}) => ({
  id: SUBJECT,
  email: "owner@example.test",
  emailVerified: true,
  ...overrides,
});
const identityResponse = (overrides = {}) =>
  Response.json({
    token: TOKEN,
    expiresAt: new Date(Date.now() + 3600_000).toISOString(),
    user: profile(),
    ...overrides,
  });

function fixture(t, { beforeIdentityMigration } = {}) {
  const sqlite = new DatabaseSync(":memory:");
  t.after(() => sqlite.close());
  sqlite.exec("PRAGMA foreign_keys = ON");
  const migrations = new URL("../migrations/", import.meta.url);
  for (const file of readdirSync(migrations)
    .filter((file) => file.endsWith(".sql"))
    .sort()) {
    if (file === "0012_corridora_identity.sql")
      beforeIdentityMigration?.(sqlite);
    sqlite.exec(readFileSync(new URL(file, migrations), "utf8"));
  }
  const db = {
    prepare(sql) {
      let values = [];
      return {
        bind(...input) {
          values = input;
          return this;
        },
        async first() {
          return sqlite.prepare(sql).get(...values) || null;
        },
        async all() {
          return { results: sqlite.prepare(sql).all(...values) };
        },
        async run() {
          return {
            meta: {
              changes: Number(sqlite.prepare(sql).run(...values).changes),
            },
          };
        },
      };
    },
  };
  return { sqlite, db };
}

function event(db, path, { method = "GET", cookie, body } = {}) {
  const url = new URL(path, ORIGIN);
  const request = new Request(url, {
    method,
    headers: {
      ...(cookie ? { cookie } : {}),
      ...(body ? { "content-type": "application/json" } : {}),
    },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
  return { url, request, platform: { env: { DB: db, ...CONFIG } } };
}

function callbackEvent(
  db,
  {
    state = {
      verifier: VERIFIER,
      returnToHash: ACCOUNT_RETURN_HASH,
      createdAt: Date.now(),
    },
    query,
    cookie,
    legacyToken = "",
  } = {},
) {
  return event(
    db,
    `/api/auth/callback?${query || new URLSearchParams({ code: CODE, returnTo: "/account" })}`,
    {
      cookie:
        cookie ??
        `${auth.SIGN_IN_COOKIE}=${encodeURIComponent(JSON.stringify(state))}${legacyToken ? `; freebin_session=${legacyToken}` : ""}`,
    },
  );
}

function legacyUser(sqlite, id = "legacy-owner", email = "owner@example.test") {
  sqlite
    .prepare(
      "INSERT INTO users (id, email, password_hash, password_salt, created_at) VALUES (?, ?, 'old-hash', 'old-salt', ?)",
    )
    .run(id, email, new Date().toISOString());
}

test("login binds the PKCE challenge to an HttpOnly browser cookie and preserves only approved returns", async (t) => {
  const { db } = fixture(t);
  const returnTo = "/oauth/authorize?client_id=fixture&state=original";
  const response = await login.GET(
    event(
      db,
      `/api/auth/login?${new URLSearchParams({ termsAccepted: "true", returnTo })}`,
    ),
  );
  assert.equal(response.status, 303);
  assert.equal(response.headers.get("cache-control"), "private, no-store");
  assert.equal(response.headers.get("referrer-policy"), "no-referrer");
  const target = new URL(response.headers.get("location"));
  assert.equal(target.origin, CONFIG.CORRIDORA_DASHBOARD_URL);
  assert.equal(target.pathname, "/login");
  const continuation = new URL(
    target.searchParams.get("redirect"),
    target.origin,
  );
  assert.equal(continuation.pathname, "/freebin/auth/continue");
  assert.equal(continuation.searchParams.get("origin"), ORIGIN);
  assert.equal(continuation.searchParams.get("returnTo"), returnTo);
  const cookie = response.headers.getSetCookie()[0];
  assert.match(cookie, /^__Host-freebin_sign_in=/);
  assert.match(
    cookie,
    /; Path=\/; HttpOnly; Secure; SameSite=Lax; Max-Age=900$/,
  );
  assert.doesNotMatch(cookie, /Domain=/i);
  const state = JSON.parse(
    decodeURIComponent(cookie.split(";", 1)[0].split("=")[1]),
  );
  assert.ok(auth.isSignInToken(state.verifier));
  assert.equal(
    await auth.signInChallenge(state.verifier),
    continuation.searchParams.get("challenge"),
  );
  assert.equal(state.returnToHash, await sha256(returnTo));
  assert.equal(state.returnTo, undefined);

  for (const path of [
    "/api/auth/login",
    "/api/auth/login?termsAccepted=false",
    "/api/auth/login?termsAccepted=true&termsAccepted=true",
    "/api/auth/login?termsAccepted=true&returnTo=https://evil.test",
    "/api/auth/login?termsAccepted=true&returnTo=//evil.test",
    "/api/auth/login?termsAccepted=true&returnTo=%2Faccount%23bad",
    "/api/auth/login?termsAccepted=true&extra=1",
    "/api/auth/login?prompt=other",
    "/api/auth/login?prompt=none&prompt=none",
    "/api/auth/login?prompt=none&intent=signup",
    "/api/auth/login?prompt=none&termsAccepted=true",
  ])
    assert.equal((await login.GET(event(db, path))).status, 400, path);
});

test("a product signup starts at Corridora with the browser-bound Freebin continuation", async (t) => {
  const { db } = fixture(t);
  const path =
    "/api/auth/login?intent=signup&termsAccepted=true&returnTo=%2Faccount";
  const response = await login.GET(event(db, path));
  assert.equal(response.status, 303);
  const signup = new URL(response.headers.get("location"));
  assert.equal(signup.origin, CONFIG.CORRIDORA_DASHBOARD_URL);
  assert.equal(signup.pathname, "/signup");
  assert.equal(signup.searchParams.get("product"), "freebin");
  const continuation = new URL(
    signup.searchParams.get("redirect"),
    signup.origin,
  );
  assert.equal(continuation.pathname, "/freebin/auth/continue");
  assert.equal(continuation.searchParams.get("origin"), ORIGIN);
  assert.equal(continuation.searchParams.get("returnTo"), "/account");
  const cookie = response.headers.getSetCookie()[0];
  assert.match(
    cookie,
    /; Path=\/; HttpOnly; Secure; SameSite=Lax; Max-Age=900$/,
  );
  const state = JSON.parse(
    decodeURIComponent(cookie.split(";", 1)[0].split("=")[1]),
  );
  assert.equal(
    continuation.searchParams.get("challenge"),
    await auth.signInChallenge(state.verifier),
  );
  for (const invalid of [
    path + "&intent=signup",
    path.replace("signup", "arbitrary"),
    path.replace("true", "false"),
  ]) {
    assert.equal((await login.GET(event(db, invalid))).status, 400);
  }
});

test("long OAuth return paths stay outside the browser cookie and HEAD requests cannot start or finish sign-in", async (t) => {
  const { db } = fixture(t);
  const returnTo = "/oauth/authorize?state=" + "a".repeat(3978);
  const response = await login.GET(
    event(
      db,
      `/api/auth/login?${new URLSearchParams({ termsAccepted: "true", returnTo })}`,
    ),
  );
  assert.equal(response.status, 303);
  const cookie = response.headers.getSetCookie()[0];
  assert.ok(Buffer.byteLength(cookie) < 4096);
  const state = JSON.parse(
    decodeURIComponent(cookie.split(";", 1)[0].split("=")[1]),
  );
  assert.deepEqual(Object.keys(state).sort(), [
    "createdAt",
    "returnToHash",
    "verifier",
  ]);
  assert.equal(state.returnToHash, await sha256(returnTo));
  const loginUrl = new URL(response.headers.get("location"));
  const continuation = new URL(
    loginUrl.searchParams.get("redirect"),
    loginUrl.origin,
  );
  assert.equal(continuation.searchParams.get("returnTo"), returnTo);

  const fetchMock = t.mock.method(globalThis, "fetch", async () => {
    throw new Error("unexpected exchange");
  });
  for (const route of [login.HEAD, callback.HEAD]) {
    const head = await route(
      event(db, "/api/auth/callback", { method: "HEAD" }),
    );
    assert.equal(head.status, 405);
    assert.equal(head.headers.has("set-cookie"), false);
    assert.equal(await head.text(), "");
  }
  assert.equal(fetchMock.mock.callCount(), 0);
});

test("invalid, mismatched, missing, and expired callbacks never contact the identity service", async (t) => {
  const { db, sqlite } = fixture(t);
  const fetchMock = t.mock.method(globalThis, "fetch", async () => {
    throw new Error("unexpected network call");
  });
  const state = {
    verifier: VERIFIER,
    returnToHash: ACCOUNT_RETURN_HASH,
    createdAt: Date.now(),
  };
  for (const options of [
    { cookie: "" },
    { state: null },
    { state: { ...state, verifier: "invalid" } },
    {
      state: {
        ...state,
        returnToHash: await sha256("/oauth/authorize?client_id=other"),
      },
    },
    { state: { ...state, createdAt: Date.now() - 901_000 } },
    { state: { ...state, createdAt: Date.now() + 60_000 } },
    { query: `code=${CODE}&returnTo=%2Faccount&code=${CODE}` },
    { query: `code=${CODE}&returnTo=https%3A%2F%2Fevil.test` },
  ]) {
    const response = await callback.GET(callbackEvent(db, options));
    assert.equal(response.status, 400);
    assert.match(response.headers.get("set-cookie"), /Max-Age=0/);
  }
  assert.equal(fetchMock.mock.callCount(), 0);
  assert.equal(
    sqlite.prepare("SELECT COUNT(*) AS count FROM sessions").get().count,
    0,
  );
});

test("callback creates a local session only after exchanging the initiating browser proof", async (t) => {
  const { db, sqlite } = fixture(t);
  const fetchMock = t.mock.method(globalThis, "fetch", async (url, init) => {
    assert.equal(
      String(url),
      "https://api.corridora.ai/web/api/v1/auth/freebin/exchange",
    );
    assert.equal(init.method, "POST");
    assert.equal(init.headers.get("origin"), ORIGIN);
    assert.equal(init.credentials, "omit");
    assert.equal(init.redirect, "manual");
    assert.deepEqual(JSON.parse(init.body), {
      origin: ORIGIN,
      code: CODE,
      verifier: VERIFIER,
    });
    return identityResponse();
  });
  const response = await callback.GET(callbackEvent(db));
  assert.equal(response.status, 303);
  assert.equal(response.headers.get("location"), "/account");
  const cookies = response.headers.getSetCookie();
  const sessionCookie = cookies.find((cookie) =>
    cookie.startsWith("freebin_session="),
  );
  assert.match(
    sessionCookie,
    /; Path=\/; HttpOnly; Secure; SameSite=Lax; Max-Age=\d+$/,
  );
  assert.doesNotMatch(sessionCookie, /Domain=/i);
  assert.ok(
    cookies.some(
      (cookie) =>
        cookie.startsWith(`${auth.SIGN_IN_COOKIE}=`) &&
        cookie.endsWith("Max-Age=0"),
    ),
  );
  const token = sessionCookie.split(";", 1)[0].slice("freebin_session=".length);
  const session = sqlite
    .prepare("SELECT token_hash, corridora_token, user_id FROM sessions")
    .get();
  assert.equal(session.token_hash, await sha256(token));
  assert.equal(session.corridora_token, TOKEN);
  assert.notEqual(token, TOKEN);
  assert.equal(
    sqlite
      .prepare("SELECT corridora_user_id FROM users WHERE id = ?")
      .get(session.user_id).corridora_user_id,
    SUBJECT,
  );
  assert.equal(
    (
      await getUser(
        db,
        event(db, "/account", { cookie: `freebin_session=${token}` }).request,
      )
    ).email,
    profile().email,
  );
  assert.equal(fetchMock.mock.callCount(), 1);
});

test("a verified identity with its legacy browser proof preserves user, bin, API-key, and collaborator ownership", async (t) => {
  const { db, sqlite } = fixture(t);
  legacyUser(sqlite);
  legacyUser(sqlite, "viewer", "viewer@example.test");
  const now = new Date().toISOString();
  sqlite
    .prepare(
      "INSERT INTO bins (id, name, owner_token_hash, created_at, expires_at, user_id) VALUES ('old-bin', 'Existing bin', 'old-token', ?, ?, 'legacy-owner')",
    )
    .run(now, now);
  sqlite
    .prepare(
      "INSERT INTO api_keys (id, user_id, name, token_hash, token_prefix, created_at) VALUES ('old-key', 'legacy-owner', 'Existing key', 'old-key-hash', 'old-key', ?)",
    )
    .run(now);
  sqlite
    .prepare(
      "INSERT INTO bin_collaborators (id, bin_id, user_id, invited_by_user_id, created_at, updated_at) VALUES ('share', 'old-bin', 'viewer', 'legacy-owner', ?, ?)",
    )
    .run(now, now);
  const legacyToken = "existing-browser-proof";
  for (const token of [legacyToken, "another-existing-browser-proof"])
    sqlite
      .prepare(
        "INSERT INTO legacy_account_claims (token_hash, user_id, expires_at) VALUES (?, 'legacy-owner', ?)",
      )
      .run(await sha256(token), new Date(Date.now() + 3600_000).toISOString());
  t.mock.method(globalThis, "fetch", async () => identityResponse());
  assert.equal(
    (await callback.GET(callbackEvent(db, { legacyToken }))).status,
    303,
  );
  const owner = sqlite
    .prepare(
      "SELECT id, corridora_user_id, password_hash, password_salt FROM users WHERE email = ?",
    )
    .get(profile().email);
  assert.deepEqual(
    { ...owner },
    {
      id: "legacy-owner",
      corridora_user_id: SUBJECT,
      password_hash: "",
      password_salt: "",
    },
  );
  assert.equal(
    sqlite.prepare("SELECT user_id FROM bins WHERE id = 'old-bin'").get()
      .user_id,
    owner.id,
  );
  assert.equal(
    sqlite
      .prepare(
        "SELECT COUNT(*) AS count FROM legacy_account_claims WHERE user_id = 'legacy-owner'",
      )
      .get().count,
    0,
  );
  assert.equal(
    sqlite.prepare("SELECT user_id FROM api_keys WHERE id = 'old-key'").get()
      .user_id,
    owner.id,
  );
  assert.equal(
    sqlite
      .prepare(
        "SELECT invited_by_user_id FROM bin_collaborators WHERE id = 'share'",
      )
      .get().invited_by_user_id,
    owner.id,
  );
});

test("unverified identities cannot provision users or claim existing ownership", async (t) => {
  const { db, sqlite } = fixture(t);
  legacyUser(sqlite);
  for (const email of [profile().email, "new@example.test"])
    await assert.rejects(
      auth.provisionCorridoraUser(db, profile({ email, emailVerified: false })),
      { status: 403 },
    );
  assert.equal(
    sqlite.prepare("SELECT COUNT(*) AS count FROM users").get().count,
    1,
  );
  assert.equal(
    sqlite.prepare("SELECT corridora_user_id FROM users").get()
      .corridora_user_id,
    null,
  );
});

test("verified central email alone cannot claim an attacker-preregistered legacy account or its API keys", async (t) => {
  const { db, sqlite } = fixture(t);
  legacyUser(sqlite, "attacker-owned-local-account", profile().email);
  const attackerKey = "attacker-retained-api-key";
  const attackerKeyHash = await sha256(attackerKey);
  sqlite
    .prepare(
      "INSERT INTO api_keys (id, user_id, name, token_hash, token_prefix, created_at) VALUES ('attacker-key', 'attacker-owned-local-account', 'Attacker key', ?, 'attacker', ?)",
    )
    .run(attackerKeyHash, new Date().toISOString());
  t.mock.method(globalThis, "fetch", async () => identityResponse());
  for (const legacyToken of ["", attackerKey]) {
    await assert.rejects(callback.GET(callbackEvent(db, { legacyToken })), {
      status: 409,
    });
    assert.deepEqual(
      {
        ...sqlite
          .prepare(
            "SELECT id, corridora_user_id, password_hash, password_salt FROM users",
          )
          .get(),
      },
      {
        id: "attacker-owned-local-account",
        corridora_user_id: null,
        password_hash: "old-hash",
        password_salt: "old-salt",
      },
    );
    assert.equal(
      sqlite
        .prepare("SELECT token_hash FROM api_keys WHERE id = 'attacker-key'")
        .get().token_hash,
      attackerKeyHash,
    );
    assert.equal(
      sqlite.prepare("SELECT COUNT(*) AS count FROM sessions").get().count,
      0,
    );
    assert.equal(
      sqlite.prepare("SELECT COUNT(*) AS count FROM users").get().count,
      1,
    );
  }
});

test("legacy browser claims must be unexpired and belong to the account being linked", async (t) => {
  const { db, sqlite } = fixture(t);
  legacyUser(sqlite);
  legacyUser(sqlite, "other-owner", "other@example.test");
  for (const [token, userId, expiry] of [
    ["expired-proof", "legacy-owner", Date.now() - 1000],
    ["other-user-proof", "other-owner", Date.now() + 3600_000],
  ])
    sqlite
      .prepare(
        "INSERT INTO legacy_account_claims (token_hash, user_id, expires_at) VALUES (?, ?, ?)",
      )
      .run(await sha256(token), userId, new Date(expiry).toISOString());
  for (const token of ["unknown-proof", "expired-proof", "other-user-proof"])
    await assert.rejects(auth.provisionCorridoraUser(db, profile(), token), {
      status: 409,
    });
  assert.equal(
    sqlite
      .prepare(
        "SELECT COUNT(*) AS count FROM users WHERE corridora_user_id IS NOT NULL",
      )
      .get().count,
    0,
  );
  assert.equal(
    sqlite.prepare("SELECT COUNT(*) AS count FROM legacy_account_claims").get()
      .count,
    2,
  );
});

test("identity migration retires old sessions while keeping their hashed browser proofs for account linking", async (t) => {
  const tokenHash = await sha256("pre-migration-browser-secret");
  const expires = new Date(Date.now() + 3600_000).toISOString();
  const { sqlite } = fixture(t, {
    beforeIdentityMigration(database) {
      legacyUser(database);
      database
        .prepare(
          "INSERT INTO sessions (token_hash, user_id, expires_at, created_at) VALUES (?, 'legacy-owner', ?, ?)",
        )
        .run(tokenHash, expires, new Date().toISOString());
      database
        .prepare(
          "INSERT INTO bins (id, name, owner_token_hash, created_at, expires_at, user_id) VALUES ('retained-bin', 'Retained bin', 'bin-token-hash', ?, ?, 'legacy-owner')",
        )
        .run(new Date().toISOString(), expires);
      database
        .prepare(
          "INSERT INTO api_keys (id, user_id, name, token_hash, token_prefix, created_at) VALUES ('retained-key', 'legacy-owner', 'Retained key', 'api-token-hash', 'api-token', ?)",
        )
        .run(new Date().toISOString());
    },
  });
  assert.equal(
    sqlite.prepare("SELECT COUNT(*) AS count FROM sessions").get().count,
    0,
  );
  assert.deepEqual(
    {
      ...sqlite
        .prepare(
          "SELECT token_hash, user_id, expires_at FROM legacy_account_claims",
        )
        .get(),
    },
    {
      token_hash: tokenHash,
      user_id: "legacy-owner",
      expires_at: expires,
    },
  );
  assert.equal(sqlite.prepare("SELECT id FROM users").get().id, "legacy-owner");
  assert.deepEqual(
    {
      ...sqlite
        .prepare(
          "SELECT id, user_id, name, owner_token_hash FROM bins WHERE id = 'retained-bin'",
        )
        .get(),
    },
    {
      id: "retained-bin",
      user_id: "legacy-owner",
      name: "Retained bin",
      owner_token_hash: "bin-token-hash",
    },
  );
  assert.deepEqual(
    {
      ...sqlite
        .prepare(
          "SELECT id, user_id, name, token_hash FROM api_keys WHERE id = 'retained-key'",
        )
        .get(),
    },
    {
      id: "retained-key",
      user_id: "legacy-owner",
      name: "Retained key",
      token_hash: "api-token-hash",
    },
  );
});

test("identity requests reject redirects without forwarding credentials and support Worker requests without an AbortSignal", async (t) => {
  let status = 302;
  const fetchMock = t.mock.method(globalThis, "fetch", async (url, init) => {
    assert.equal(
      String(url),
      "https://api.corridora.ai/web/api/v1/auth/freebin/session",
    );
    assert.equal(init.redirect, "manual");
    assert.equal(init.credentials, "omit");
    assert.equal(init.headers.get("authorization"), `Bearer ${TOKEN}`);
    assert.ok(init.signal instanceof AbortSignal);
    return status === 200
      ? Response.json({ ok: true })
      : new Response(null, {
          status,
          headers: { location: "https://evil.test/steal" },
        });
  });
  const requestWithoutSignal = { url: `${ORIGIN}/api/me` };
  for (const redirectStatus of [301, 302, 303, 307, 308]) {
    status = redirectStatus;
    await assert.rejects(
      auth.corridoraRequest(CONFIG, requestWithoutSignal, "session", {
        headers: { authorization: `Bearer ${TOKEN}` },
      }),
      { status: 503 },
    );
  }
  status = 200;
  assert.equal(
    (
      await auth.corridoraRequest(CONFIG, requestWithoutSignal, "session", {
        headers: { authorization: `Bearer ${TOKEN}` },
      })
    ).status,
    200,
  );
  assert.equal(fetchMock.mock.callCount(), 6);
});

test("stable Corridora subjects retain ownership across verified email changes and reject conflicts", async (t) => {
  const { db, sqlite } = fixture(t);
  const user = await auth.provisionCorridoraUser(db, profile());
  const renamed = await auth.provisionCorridoraUser(
    db,
    profile({ email: "renamed@example.test" }),
  );
  assert.equal(renamed.id, user.id);
  assert.equal(renamed.email, "renamed@example.test");
  assert.equal(
    sqlite.prepare("SELECT COUNT(*) AS count FROM users").get().count,
    1,
  );
  legacyUser(sqlite, "different-owner", "other@example.test");
  await assert.rejects(
    auth.provisionCorridoraUser(db, profile({ email: "other@example.test" })),
    { status: 409 },
  );
  assert.equal(
    sqlite.prepare("SELECT email FROM users WHERE id = ?").get(user.id).email,
    renamed.email,
  );
});

test("replayed central grants and unsuccessful exchanges never mint another local session", async (t) => {
  const { db, sqlite } = fixture(t);
  let used = false;
  t.mock.method(globalThis, "fetch", async () => {
    if (used)
      return Response.json(
        { error: "invalid_freebin_handoff" },
        { status: 401 },
      );
    used = true;
    return identityResponse();
  });
  const initiating = callbackEvent(db);
  assert.equal((await callback.GET(initiating)).status, 303);
  assert.equal((await callback.GET(initiating)).status, 400);
  assert.equal(
    sqlite.prepare("SELECT COUNT(*) AS count FROM sessions").get().count,
    1,
  );
});

test("central revocation and mismatched subjects invalidate browser sessions", async (t) => {
  const { db, sqlite } = fixture(t);
  const user = await auth.provisionCorridoraUser(db, profile());
  let response = () =>
    identityResponse({
      user: profile({ id: "00000000-0000-4000-8000-000000000002" }),
    });
  t.mock.method(globalThis, "fetch", async (url, init) => {
    assert.equal(
      String(url),
      "https://api.corridora.ai/web/api/v1/auth/freebin/session",
    );
    assert.equal(init.headers.get("authorization"), `Bearer ${TOKEN}`);
    assert.equal(init.headers.get("origin"), ORIGIN);
    return response();
  });
  for (const status of [null, 401, 403]) {
    if (status)
      response = () =>
        Response.json({ error: "invalid_freebin_session" }, { status });
    const session = await createSession(db, user.id, {
      token: TOKEN,
      expiresAt: new Date(Date.now() + 3600_000).toISOString(),
    });
    const request = event(db, "/api/me", {
      cookie: `freebin_session=${session.token}`,
    }).request;
    await auth.validateCorridoraSession(db, request, CONFIG);
    assert.equal(await getUser(db, request), null);
    assert.equal(
      sqlite.prepare("SELECT COUNT(*) AS count FROM sessions").get().count,
      0,
    );
  }
});

test("identity outages fail closed without destroying a session that can be retried", async (t) => {
  const { db, sqlite } = fixture(t);
  const user = await auth.provisionCorridoraUser(db, profile());
  const session = await createSession(db, user.id, {
    token: TOKEN,
    expiresAt: new Date(Date.now() + 3600_000).toISOString(),
  });
  const request = event(db, "/api/me", {
    cookie: `freebin_session=${session.token}`,
  }).request;
  let outcome = "network";
  t.mock.method(globalThis, "fetch", async () => {
    if (outcome === "network") throw new TypeError("offline");
    if (outcome === "server")
      return Response.json({ error: "unavailable" }, { status: 503 });
    return identityResponse({
      user: profile({ email: "updated@example.test" }),
    });
  });
  for (const failure of ["network", "server"]) {
    outcome = failure;
    await assert.rejects(auth.validateCorridoraSession(db, request, CONFIG), {
      status: 503,
    });
    assert.equal(
      sqlite.prepare("SELECT COUNT(*) AS count FROM sessions").get().count,
      1,
    );
  }
  outcome = "restored";
  await auth.validateCorridoraSession(db, request, CONFIG);
  assert.equal((await getUser(db, request)).email, "updated@example.test");
});

test("legacy local sessions are retired and sign-out revokes the shared central session", async (t) => {
  const { db, sqlite } = fixture(t);
  legacyUser(sqlite);
  const legacy = await createSession(db, "legacy-owner");
  const legacyRequest = event(db, "/api/me", {
    cookie: `freebin_session=${legacy.token}`,
  }).request;
  const fetchMock = t.mock.method(globalThis, "fetch", async (url, init) => {
    assert.equal(
      String(url),
      "https://api.corridora.ai/web/api/v1/auth/freebin/session",
    );
    assert.equal(init.method, "DELETE");
    assert.equal(init.headers.get("authorization"), `Bearer ${TOKEN}`);
    return Response.json({ ok: true });
  });
  await auth.validateCorridoraSession(db, legacyRequest, CONFIG);
  assert.equal(await getUser(db, legacyRequest), null);
  assert.equal(fetchMock.mock.callCount(), 0);
  const user = await auth.provisionCorridoraUser(
    db,
    profile({ email: "central@example.test" }),
  );
  const session = await createSession(db, user.id, {
    token: TOKEN,
    expiresAt: new Date(Date.now() + 3600_000).toISOString(),
  });
  const response = await logout.POST(
    event(db, "/api/auth/logout", {
      method: "POST",
      cookie: `freebin_session=${session.token}`,
    }),
  );
  assert.equal(response.status, 200);
  assert.match(
    response.headers.get("set-cookie"),
    /freebin_session=;.*Max-Age=0/,
  );
  assert.ok(
    response.headers
      .getSetCookie()
      .includes(await auth.sessionCheckCookie("/account")),
  );
  assert.equal(
    sqlite.prepare("SELECT COUNT(*) AS count FROM sessions").get().count,
    0,
  );
  assert.equal(fetchMock.mock.callCount(), 1);
});

test("automatic product entry uses a browser-bound passive handoff and anonymous callbacks render once without a redirect loop", async (t) => {
  const { db, sqlite } = fixture(t);
  const fetchMock = t.mock.method(globalThis, "fetch", async () => {
    throw new Error("Unexpected identity lookup");
  });
  for (const returnTo of [
    "/",
    "/account",
    "/manage",
    "/oauth/authorize?client_id=fixture",
  ]) {
    const cookies = [];
    const start = event(db, returnTo);
    start.cookies = { set: (...args) => cookies.push(args) };
    let startPath;
    await assert.rejects(
      auth.continueExistingSession(start, returnTo),
      (error) => {
        assert.equal(error.status, 303);
        startPath = error.location;
        return true;
      },
    );
    assert.match(startPath, /^\/api\/auth\/login\?/);
    const handoff = await login.GET(event(db, startPath));
    assert.equal(handoff.status, 303);
    const destination = new URL(handoff.headers.get("location"));
    assert.equal(destination.pathname, "/freebin/auth/continue");
    assert.equal(destination.searchParams.get("prompt"), "none");
    assert.equal(destination.searchParams.get("returnTo"), returnTo);
    const proof = handoff.headers.getSetCookie()[0];
    assert.ok(proof.startsWith(auth.SIGN_IN_COOKIE + "="));
    const state = JSON.parse(
      decodeURIComponent(proof.split(";")[0].split("=")[1]),
    );
    assert.equal(state.passive, true);
    assert.equal(
      destination.searchParams.get("challenge"),
      await auth.signInChallenge(state.verifier),
    );
    const response = await callback.GET(
      callbackEvent(db, {
        state,
        query: new URLSearchParams({
          error: "login_required",
          returnTo,
        }).toString(),
      }),
    );
    assert.equal(response.status, 303);
    const destinationPath = returnTo === "/manage" ? "/account" : returnTo;
    assert.equal(response.headers.get("location"), destinationPath);
    const checked = response.headers
      .getSetCookie()
      .find((value) => value.startsWith(auth.SESSION_CHECK_COOKIE + "="));
    assert.match(
      checked,
      /; Path=\/; HttpOnly; Secure; SameSite=Lax; Max-Age=60$/,
    );
    const returned = event(db, destinationPath, {
      cookie: checked.split(";")[0],
    });
    returned.cookies = { set: (...args) => cookies.push(args) };
    await auth.continueExistingSession(returned, destinationPath);
    assert.equal(cookies.at(-1)[0], auth.SESSION_CHECK_COOKIE);
    assert.equal(cookies.at(-1)[2].maxAge, 0);
  }
  assert.equal(
    sqlite.prepare("SELECT COUNT(*) AS count FROM sessions").get().count,
    0,
  );
  assert.equal(fetchMock.mock.callCount(), 0);
});

test("anonymous callbacks cannot bypass browser binding and existing Freebin sessions skip the passive redirect", async (t) => {
  const { db } = fixture(t);
  const pageData = event(db, "/api/ui/page?path=%2F");
  pageData.url = new URL("/", ORIGIN);
  await auth.continueExistingSession(pageData, "/");
  const query = new URLSearchParams({
    error: "login_required",
    returnTo: "/account",
  }).toString();
  for (const state of [
    null,
    {},
    {
      verifier: VERIFIER,
      returnToHash: ACCOUNT_RETURN_HASH,
      createdAt: Date.now(),
    },
    {
      passive: true,
      verifier: VERIFIER,
      returnToHash: "wrong",
      createdAt: Date.now(),
    },
  ]) {
    assert.equal(
      (await callback.GET(callbackEvent(db, { query, state }))).status,
      400,
    );
  }
  const user = await auth.provisionCorridoraUser(db, profile());
  const session = await createSession(db, user.id, {
    token: TOKEN,
    expiresAt: new Date(Date.now() + 3600_000).toISOString(),
  });
  await auth.continueExistingSession(
    event(db, "/account", { cookie: `freebin_session=${session.token}` }),
    "/account",
  );
});

test("central logout outages retain the session so shared sign-out can be retried", async (t) => {
  const { db } = fixture(t);
  const user = await auth.provisionCorridoraUser(db, profile());
  const session = await createSession(db, user.id, {
    token: TOKEN,
    expiresAt: new Date(Date.now() + 3600_000).toISOString(),
  });
  const request = event(db, "/api/auth/logout", {
    method: "POST",
    cookie: `freebin_session=${session.token}`,
  });
  t.mock.method(globalThis, "fetch", async () =>
    Response.json({ error: "unavailable" }, { status: 503 }),
  );
  await assert.rejects(logout.POST(request), { status: 503 });
  assert.equal((await getUser(db, request.request)).id, user.id);
});

test("password endpoints and local account deletion cannot remain an alternate identity authority", async (t) => {
  const { db, sqlite } = fixture(t);
  legacyUser(sqlite);
  const fetchMock = t.mock.method(globalThis, "fetch", async () => {
    throw new Error("unexpected network call");
  });
  for (const route of [login.POST, register.POST]) {
    const response = await route(
      event(db, "/api/auth/login", {
        method: "POST",
        body: {
          email: profile().email,
          password: "ignored-password",
          termsAccepted: true,
        },
      }),
    );
    assert.equal(response.status, 409);
    assert.equal((await response.json()).loginUrl, "/account");
  }
  const deletion = await me.DELETE(event(db, "/api/me", { method: "DELETE" }));
  assert.equal(deletion.status, 409);
  assert.equal(
    (await deletion.json()).accountManagementUrl,
    "https://app.corridora.ai/freebin/profile",
  );
  assert.equal(
    sqlite.prepare("SELECT COUNT(*) AS count FROM users").get().count,
    1,
  );
  assert.equal(fetchMock.mock.callCount(), 0);
});
