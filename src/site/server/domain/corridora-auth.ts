import { createId, sha256 } from "./db.ts";
import { getUser, readCookie, validEmail } from "./auth.ts";
import { HttpError, redirect } from "../http.ts";
import type { RequestEvent } from "../context.ts";
import { DEFAULT_STORAGE_LIMIT_BYTES } from "./retention.ts";
import {
  isOrganizationId,
  setOrganizations,
  type WorkspaceOrganization,
} from "./workspace.ts";
import { appPath, internalPath } from "../../mount-path.js";

export type CorridoraConfig = {
  CORRIDORA_DASHBOARD_URL?: string;
  CORRIDORA_API_URL?: string;
};

export type CorridoraIdentity = {
  id: string;
  email: string;
  emailVerified: boolean;
};

export const SIGN_IN_COOKIE = "__Host-freebin_sign_in";
export const SESSION_CHECK_COOKIE = "__Host-freebin_session_checked";
const UUID = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
const PRIVATE_HEADERS = {
  "cache-control": "private, no-store",
  "referrer-policy": "no-referrer",
};

export function corridoraOrigin(value: string | undefined, fallback: string) {
  const url = new URL(value || fallback);
  const local = ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname);
  if (
    (url.protocol !== "https:" && !(url.protocol === "http:" && local)) ||
    url.username ||
    url.password ||
    url.pathname !== "/" ||
    url.search ||
    url.hash
  )
    throw new HttpError(503, "Corridora sign-in is not configured correctly");
  return url.origin;
}

export function accountManagementUrl(config: CorridoraConfig = {}) {
  return new URL(
    "/freebin/profile",
    corridoraOrigin(config.CORRIDORA_DASHBOARD_URL, "https://app.corridora.ai"),
  ).href;
}

export function signInReturnPath(value: unknown): string | null {
  if (value === null || value === undefined || value === "") return "/account";
  if (
    typeof value !== "string" ||
    value.length > 4096 ||
    /[\\#\u0000-\u0020\u007f]/.test(value)
  )
    return null;
  if (["/", "/account", "/manage"].includes(value)) return value;
  return value.startsWith("/oauth/authorize?") ? value : null;
}

export function isSignInToken(value: unknown): value is string {
  return (
    typeof value === "string" &&
    /^[A-Za-z0-9_-]{42}[AEIMQUYcgkosw048]$/.test(value)
  );
}

export function newSignInToken() {
  const bytes = crypto.getRandomValues(new Uint8Array(32));
  return btoa(String.fromCharCode(...bytes))
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");
}

export async function signInChallenge(verifier: string) {
  const bytes = new Uint8Array(
    await crypto.subtle.digest("SHA-256", new TextEncoder().encode(verifier)),
  );
  return btoa(String.fromCharCode(...bytes))
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");
}

export function privateRedirect(location: string, cookies: string[] = []) {
  const headers = new Headers({
    ...PRIVATE_HEADERS,
    location: appPath(location),
  });
  for (const cookie of cookies) headers.append("set-cookie", cookie);
  return new Response(null, { status: 303, headers });
}

export function signInCookie(value: string, maxAge = 900) {
  return `${SIGN_IN_COOKIE}=${encodeURIComponent(value)}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${maxAge}`;
}

export async function sessionCheckCookie(returnTo: string) {
  return `${SESSION_CHECK_COOKIE}=${await sha256(returnTo)}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=60`;
}

/** Reuse the central browser session without displaying another login page. */
export async function continueExistingSession(
  event: RequestEvent,
  returnTo: string,
) {
  const { request, platform, url } = event;
  if (
    request.method !== "GET" ||
    internalPath(new URL(request.url).pathname).startsWith("/api/") ||
    !platform?.env.DB ||
    url.searchParams.get("intent") === "signup"
  )
    return;
  if (await getUser(platform.env.DB, request)) return;
  // A one-use, short-lived marker lets anonymous visitors render after a probe.
  // It only suppresses a redirect and never grants identity or permissions.
  const checked = readCookie(request, SESSION_CHECK_COOKIE);
  if (checked) {
    event.cookies.set(SESSION_CHECK_COOKIE, "", {
      path: "/",
      httpOnly: true,
      secure: true,
      sameSite: "lax",
      maxAge: 0,
    });
    if (checked === (await sha256(returnTo))) return;
  }
  redirect(
    303,
    `/api/auth/login?${new URLSearchParams({ returnTo, prompt: "none" })}`,
  );
}

export async function corridoraRequest(
  config: CorridoraConfig,
  request: Request,
  path: "exchange" | "session",
  init: RequestInit = {},
) {
  const api = corridoraOrigin(
    config.CORRIDORA_API_URL,
    "https://api.corridora.ai",
  );
  const headers = new Headers(init.headers);
  headers.set("accept", "application/json");
  headers.set("origin", new URL(request.url).origin);
  try {
    const response = await fetch(
      new URL(`/web/api/v1/auth/freebin/${path}`, api),
      {
        ...init,
        headers,
        credentials: "omit",
        redirect: "manual",
        signal: request.signal
          ? AbortSignal.any([request.signal, AbortSignal.timeout(10_000)])
          : AbortSignal.timeout(10_000),
      },
    );
    if (response.status >= 300 && response.status < 400) {
      throw new Error("Corridora identity endpoints must not redirect");
    }
    return response;
  } catch {
    throw new HttpError(503, "Corridora sign-in is temporarily unavailable");
  }
}

export async function readCorridoraIdentity(response: Response): Promise<{
  user: CorridoraIdentity;
  expiresAt: string;
  token?: string;
  organizations: WorkspaceOrganization[];
}> {
  const reader = response.body?.getReader();
  if (!reader)
    throw new HttpError(503, "Corridora returned an invalid identity");
  const parts: Uint8Array[] = [];
  let length = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    length += value.length;
    if (length > 128 * 1024) {
      await reader.cancel();
      throw new HttpError(503, "Corridora returned an invalid identity");
    }
    parts.push(value);
  }
  let data: any;
  try {
    const bytes = new Uint8Array(length);
    let offset = 0;
    for (const part of parts) {
      bytes.set(part, offset);
      offset += part.length;
    }
    data = JSON.parse(new TextDecoder().decode(bytes));
  } catch {
    throw new HttpError(503, "Corridora returned an invalid identity");
  }
  const email =
    typeof data?.user?.email === "string"
      ? data.user.email.trim().toLowerCase()
      : "";
  if (
    !UUID.test(data?.user?.id || "") ||
    !validEmail(email) ||
    typeof data?.user?.emailVerified !== "boolean" ||
    typeof data.expiresAt !== "string" ||
    !(Date.parse(data.expiresAt) > Date.now())
  ) {
    throw new HttpError(503, "Corridora returned an invalid identity");
  }
  const organizations: WorkspaceOrganization[] = [];
  const ids = new Set<string>();
  if (data.organizations !== undefined) {
    if (!Array.isArray(data.organizations) || data.organizations.length > 200)
      throw new HttpError(503, "Corridora returned an invalid workspace list");
    for (const entry of data.organizations) {
      if (
        !entry ||
        !isOrganizationId(entry.id) ||
        ids.has(entry.id) ||
        typeof entry.name !== "string" ||
        !entry.name.trim() ||
        entry.name.length > 500 ||
        /[\u0000-\u001f\u007f]/.test(entry.name) ||
        (entry.role !== "tenant_admin" && entry.role !== "member")
      )
        throw new HttpError(
          503,
          "Corridora returned an invalid workspace list",
        );
      organizations.push({ id: entry.id, name: entry.name, role: entry.role });
      ids.add(entry.id);
    }
  }
  return {
    user: {
      id: data.user.id.toLowerCase(),
      email,
      emailVerified: data.user.emailVerified,
    },
    expiresAt: data.expiresAt,
    organizations,
    ...(isSignInToken(data.token) ? { token: data.token } : {}),
  };
}

/** Keep Freebin ownership IDs stable; only a verified central email may claim legacy data. */
export async function provisionCorridoraUser(
  db: D1Database,
  identity: CorridoraIdentity,
  legacyToken = "",
) {
  if (!identity.emailVerified)
    throw new HttpError(
      403,
      "Verify your email in Corridora before using Freebin",
    );
  const linked = await db
    .prepare("SELECT id, email FROM users WHERE corridora_user_id = ?")
    .bind(identity.id)
    .first<{ id: string; email: string }>();
  const sameEmail = await db
    .prepare(
      "SELECT id, corridora_user_id AS corridoraUserId FROM users WHERE lower(email) = ?",
    )
    .bind(identity.email)
    .first<{ id: string; corridoraUserId: string | null }>();
  if (linked) {
    if (sameEmail && sameEmail.id !== linked.id)
      throw new HttpError(
        409,
        "This email is already linked to another Freebin account",
      );
    await db
      .prepare(
        "UPDATE users SET email = ? WHERE id = ? AND corridora_user_id = ?",
      )
      .bind(identity.email, linked.id, identity.id)
      .run();
    return { id: linked.id, email: identity.email };
  }
  if (sameEmail) {
    if (sameEmail.corridoraUserId) {
      throw new HttpError(
        409,
        "This email is already linked to another Corridora user",
      );
    }
    const proof =
      legacyToken &&
      (await db
        .prepare(
          `SELECT user_id FROM legacy_account_claims
      WHERE token_hash = ? AND user_id = ? AND expires_at > ?`,
        )
        .bind(await sha256(legacyToken), sameEmail.id, new Date().toISOString())
        .first());
    if (!proof)
      throw new HttpError(
        409,
        "Link this account from a browser with its existing Freebin session to keep access to its data",
      );
    await db
      .prepare(
        "UPDATE users SET corridora_user_id = ?, password_hash = '', password_salt = '' WHERE id = ? AND corridora_user_id IS NULL",
      )
      .bind(identity.id, sameEmail.id)
      .run();
    await db
      .prepare("DELETE FROM legacy_account_claims WHERE user_id = ?")
      .bind(sameEmail.id)
      .run();
  } else {
    await db
      .prepare(
        "INSERT INTO users (id, email, password_hash, password_salt, storage_limit_bytes, created_at, corridora_user_id) VALUES (?, ?, '', '', ?, ?, ?) ON CONFLICT DO NOTHING",
      )
      .bind(
        createId(20),
        identity.email,
        DEFAULT_STORAGE_LIMIT_BYTES,
        new Date().toISOString(),
        identity.id,
      )
      .run();
  }
  const user = await db
    .prepare("SELECT id, email FROM users WHERE corridora_user_id = ?")
    .bind(identity.id)
    .first<{ id: string; email: string }>();
  if (!user)
    throw new HttpError(
      409,
      "This Freebin account is already linked to another Corridora user",
    );
  return user;
}

/** Dispatch runs this once before any session-authorized page or API handler. */
export async function validateCorridoraSession(
  db: D1Database,
  request: Request,
  config: CorridoraConfig,
) {
  const token = readCookie(request, "freebin_session");
  if (!token) return;
  const tokenHash = await sha256(token);
  const session = await db
    .prepare(
      `SELECT s.corridora_token AS corridoraToken, u.corridora_user_id AS corridoraUserId
    FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.token_hash = ? AND s.expires_at > ?`,
    )
    .bind(tokenHash, new Date().toISOString())
    .first<{ corridoraToken: string | null; corridoraUserId: string | null }>();
  const revoke = () =>
    db
      .prepare("DELETE FROM sessions WHERE token_hash = ?")
      .bind(tokenHash)
      .run();
  if (!session) return;
  if (!isSignInToken(session.corridoraToken) || !session.corridoraUserId) {
    await revoke();
    return;
  }
  const response = await corridoraRequest(config, request, "session", {
    headers: { authorization: `Bearer ${session.corridoraToken}` },
  });
  if (response.status === 401 || response.status === 403) {
    await revoke();
    return;
  }
  if (!response.ok)
    throw new HttpError(503, "Corridora sign-in is temporarily unavailable");
  const identity = await readCorridoraIdentity(response);
  if (identity.user.id !== session.corridoraUserId) {
    await revoke();
    return;
  }
  await provisionCorridoraUser(db, identity.user);
  setOrganizations(request, identity.organizations);
}
