import { createServer } from "node:http";
import { createHash, randomBytes, randomUUID } from "node:crypto";

// Local-only identity-provider fixture. Never use this server outside E2E tests.
const host = "127.0.0.1";
const port = Number(process.env.CORRIDORA_TEST_PORT || 8790);
const origin = `http://${host}:${port}`;
const freebinOrigin = new URL(
  process.env.FREEBIN_TEST_URL || "http://localhost:8788",
).origin;
const users = new Map();
const codes = new Map();
const tokens = new Map();
const browserSessions = new Map();
const opaque = () => randomBytes(32).toString("base64url");
const callbackPath = `${process.env.FREEBIN_TEST_MOUNT || ""}/api/auth/callback`;
const escapeHTML = (value) =>
  String(value).replace(
    /[&<>"']/g,
    (character) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        character
      ],
  );

async function body(request) {
  let raw = "";
  for await (const chunk of request) {
    raw += chunk;
    if (raw.length > 65536) throw new Error("Body too large");
  }
  return request.headers["content-type"]?.startsWith("application/json")
    ? JSON.parse(raw || "{}")
    : Object.fromEntries(new URLSearchParams(raw));
}

function issueCode({
  userId,
  origin: audience,
  challenge,
  returnTo = "/account",
  browserSession,
}) {
  if (
    !users.has(userId) ||
    audience !== freebinOrigin ||
    !/^[A-Za-z0-9_-]{43}$/.test(challenge || "")
  )
    return null;
  const code = opaque();
  codes.set(code, {
    userId,
    browserSession,
    origin: audience,
    challenge,
    expiresAt: Date.now() + 60000,
  });
  const callback = new URL(callbackPath, audience);
  callback.searchParams.set("code", code);
  callback.searchParams.set("returnTo", returnTo);
  return { code, callbackUrl: callback.href };
}

const server = createServer(async (request, response) => {
  const url = new URL(request.url, origin);
  const json = (status, value) => {
    response.writeHead(status, {
      "content-type": "application/json",
      "cache-control": "no-store",
    });
    response.end(JSON.stringify(value));
  };
  const redirect = (location, headers = {}) => {
    response.writeHead(303, {
      location,
      "cache-control": "no-store",
      ...headers,
    });
    response.end();
  };
  try {
    if (url.pathname === "/__health") return json(200, { ready: true });
    if (request.method === "POST" && url.pathname === "/__test/users") {
      const input = await body(request);
      const email = String(input.email || "")
        .trim()
        .toLowerCase();
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))
        return json(400, { error: "Email required" });
      let user = [...users.values()].find(
        (candidate) => candidate.email === email,
      );
      if (!user) {
        user = {
          id: randomUUID(),
          email,
          emailVerified: input.emailVerified !== false,
        };
        users.set(user.id, user);
      }
      return json(201, { user });
    }
    if (request.method === "POST" && url.pathname === "/__test/authorize") {
      const result = issueCode(await body(request));
      return json(
        result ? 201 : 400,
        result || { error: "Invalid authorization request" },
      );
    }
    if (request.method === "POST" && url.pathname === "/__test/revoke") {
      const { userId } = await body(request);
      for (const [id, user] of browserSessions)
        if (user === userId) browserSessions.delete(id);
      let revoked = 0;
      for (const [token, session] of tokens) {
        if (session.user.id === userId) {
          tokens.delete(token);
          revoked++;
        }
      }
      return json(200, { revoked });
    }
    if (request.method === "GET" && url.pathname === "/__test/sessions") {
      return json(200, {
        count: [...tokens.values()].filter(
          (session) => session.user.id === url.searchParams.get("userId"),
        ).length,
      });
    }
    if (request.method === "GET" && url.pathname === "/login") {
      response.writeHead(200, {
        "content-type": "text/html; charset=utf-8",
        "cache-control": "no-store",
      });
      response.end(`<!doctype html><html lang="en"><title>Corridora test sign in</title>
        <h1>Sign in to Corridora</h1><form method="post" action="/__test/login">
        <input type="hidden" name="redirect" value="${escapeHTML(url.searchParams.get("redirect") || "")}">
        <label>Email <input name="email" type="email" required></label>
        <button>Sign in</button></form></html>`);
      return;
    }
    if (request.method === "POST" && url.pathname === "/__test/login") {
      const input = await body(request);
      const user = [...users.values()].find(
        (candidate) =>
          candidate.email === String(input.email || "").toLowerCase(),
      );
      const destination = new URL(input.redirect || "/", origin);
      if (
        !user ||
        destination.origin !== origin ||
        destination.pathname !== "/freebin/auth/continue"
      )
        return json(400, { error: "Unknown test user or redirect" });
      const session = opaque();
      browserSessions.set(session, user.id);
      return redirect(destination.href, {
        "set-cookie": `corridora_test_session=${session}; Path=/; HttpOnly; SameSite=Lax`,
      });
    }
    if (request.method === "GET" && url.pathname === "/freebin/auth/continue") {
      const session = /(?:^|;\s*)corridora_test_session=([^;]+)/.exec(
        request.headers.cookie || "",
      )?.[1];
      if (!browserSessions.has(session)) {
        if (url.searchParams.get("prompt") === "none") {
          const callback = new URL(callbackPath, freebinOrigin);
          callback.search = new URLSearchParams({
            error: "login_required",
            returnTo: url.searchParams.get("returnTo") || "/account",
          }).toString();
          return redirect(callback.href);
        }
        return redirect(
          `/login?${new URLSearchParams({ redirect: url.pathname + url.search })}`,
        );
      }
      const result = issueCode({
        userId: browserSessions.get(session),
        browserSession: session,
        origin: url.searchParams.get("origin"),
        challenge: url.searchParams.get("challenge"),
        returnTo: url.searchParams.get("returnTo") || "/account",
      });
      if (!result) return json(400, { error: "Invalid continuation" });
      return redirect(result.callbackUrl);
    }
    if (
      request.method === "POST" &&
      url.pathname === "/web/api/v1/auth/freebin/exchange"
    ) {
      const input = await body(request);
      const authorization = codes.get(input.code);
      codes.delete(input.code);
      const proof = createHash("sha256")
        .update(String(input.verifier || ""))
        .digest("base64url");
      if (
        !authorization ||
        authorization.expiresAt <= Date.now() ||
        authorization.origin !== input.origin ||
        request.headers.origin !== input.origin ||
        proof !== authorization.challenge
      )
        return json(401, { error: "Invalid or expired code" });
      const user = users.get(authorization.userId);
      if (!user.emailVerified)
        return json(403, { error: "Verify your email before using Freebin" });
      const token = opaque();
      const session = {
        user,
        browserSession: authorization.browserSession,
        origin: authorization.origin,
        expiresAt: new Date(Date.now() + 3600000).toISOString(),
      };
      tokens.set(token, session);
      return json(200, { token, expiresAt: session.expiresAt, user });
    }
    if (url.pathname === "/web/api/v1/auth/freebin/session") {
      const token = (request.headers.authorization || "").replace(
        /^Bearer\s+/i,
        "",
      );
      const session = tokens.get(token);
      if (
        !session ||
        session.origin !== request.headers.origin ||
        Date.parse(session.expiresAt) <= Date.now()
      )
        return json(401, { error: "Session expired or revoked" });
      if (request.method === "DELETE") {
        if (session.browserSession) {
          browserSessions.delete(session.browserSession);
          for (const [key, entry] of tokens)
            if (entry.browserSession === session.browserSession)
              tokens.delete(key);
        } else tokens.delete(token);
        return json(200, { ok: true });
      }
      if (request.method === "GET")
        return json(200, { user: session.user, expiresAt: session.expiresAt });
    }
    if (
      request.method === "GET" &&
      ["/settings", "/account"].includes(url.pathname)
    ) {
      response.writeHead(200, { "content-type": "text/html; charset=utf-8" });
      response.end("<!doctype html><h1>Corridora account settings</h1>");
      return;
    }
    return json(404, { error: "Fixture route not found" });
  } catch (error) {
    return json(400, { error: error.message });
  }
});
server.listen(port, host, () =>
  console.log(`Corridora E2E fixture listening on ${origin}`),
);
for (const signal of ["SIGINT", "SIGTERM"])
  process.on(signal, () => server.close(() => process.exit(0)));
