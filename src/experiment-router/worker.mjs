const COOKIE = "__Host-freebin-experiment";
const ID = /^[a-z0-9][a-z0-9-]{0,63}$/;
const UNIT = /^[0-9a-f-]{36}$/;
const CONSENT_COOKIE = "freebin-analytics-consent";
const CONSENT_LIFETIME_MS = 180 * 24 * 60 * 60 * 1000;

function analyticsConsentExpiry(request, now = Date.now()) {
  const matches = (request.headers.get("cookie") || "")
    .split(";")
    .map((part) => part.trim())
    .filter((part) => part.startsWith(`${CONSENT_COOKIE}=`));
  if (matches.length !== 1) return null;
  try {
    const choice = JSON.parse(
      decodeURIComponent(matches[0].slice(CONSENT_COOKIE.length + 1)),
    );
    const granted =
      choice?.policyVersion === 1 &&
      choice.analytics === "granted" &&
      Number.isSafeInteger(choice.savedAt) &&
      Number.isSafeInteger(choice.expiresAt) &&
      choice.savedAt <= now &&
      choice.expiresAt > now &&
      choice.expiresAt > choice.savedAt &&
      choice.expiresAt - choice.savedAt <= CONSENT_LIFETIME_MS;
    return granted ? choice.expiresAt : null;
  } catch {
    return null;
  }
}

export function hasAnalyticsConsent(request, now = Date.now()) {
  return analyticsConsentExpiry(request, now) !== null;
}

export function experimentSettings(env, now = Date.now()) {
  const percent = Number(env.CANDIDATE_PERCENT);
  const expires = Date.parse(env.EXPERIMENT_END);
  const configured =
    ID.test(env.EXPERIMENT_ID || "") &&
    Number.isFinite(percent) &&
    percent >= 0 &&
    percent <= 100 &&
    Number.isFinite(expires) &&
    (env.ASSIGNMENT_SECRET || "").length >= 32;
  return {
    id: env.EXPERIMENT_ID,
    percent,
    expires,
    configured,
    active: configured && now < expires && percent > 0,
  };
}

async function signature(payload, secret) {
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign", "verify"],
  );
  return { key, bytes: new TextEncoder().encode(payload) };
}

export async function signedAssignment(id, arm, unit, secret) {
  const payload = `${id}.${arm}.${unit}`;
  const { key, bytes } = await signature(payload, secret);
  const digest = new Uint8Array(await crypto.subtle.sign("HMAC", key, bytes));
  return `${payload}.${Array.from(digest, (b) => b.toString(16).padStart(2, "0")).join("")}`;
}

export async function readAssignment(request, settings, secret) {
  const tokens = (request.headers.get("cookie") || "")
    .split(";")
    .map((s) => s.trim())
    .filter((s) => s.startsWith(`${COOKIE}=`));
  if (tokens.length !== 1) return null;
  const value = tokens[0].slice(COOKIE.length + 1);
  const [id, arm, unit, digest, extra] = value.split(".");
  if (
    extra ||
    id !== settings.id ||
    !["control", "candidate"].includes(arm) ||
    !UNIT.test(unit || "") ||
    !/^[0-9a-f]{64}$/.test(digest || "")
  )
    return null;
  const { key, bytes } = await signature(`${id}.${arm}.${unit}`, secret);
  const valid = await crypto.subtle.verify(
    "HMAC",
    key,
    Uint8Array.from(digest.match(/../g), (hex) => parseInt(hex, 16)),
    bytes,
  );
  return valid ? { id, arm, unit } : null;
}

export async function handleExperiment(request, env, now = Date.now()) {
  const startedAt = Date.now();
  const url = new URL(request.url);
  const settings = experimentSettings(env, now);
  const consentExpiresAt = analyticsConsentExpiry(request, now);
  const consentGranted = consentExpiresAt !== null;
  const remainingConsentMs = () =>
    consentExpiresAt === null
      ? 0
      : consentExpiresAt - now - (Date.now() - startedAt);
  // Only an existing, current analytics choice can authorize cohort enrollment.
  const documentRequest =
    request.method === "GET" &&
    (request.headers.get("sec-fetch-dest") === "document" ||
      request.headers.get("accept")?.includes("text/html"));
  const existing =
    settings.configured && consentGranted
      ? await readAssignment(request, settings, env.ASSIGNMENT_SECRET)
      : null;
  let assignment = settings.active ? existing : null;
  if (
    !assignment &&
    consentGranted &&
    settings.active &&
    documentRequest &&
    url.protocol === "https:"
  ) {
    const draw = crypto.getRandomValues(new Uint32Array(1))[0] / 2 ** 32;
    assignment = {
      id: settings.id,
      arm: draw * 100 < settings.percent ? "candidate" : "control",
      unit: crypto.randomUUID(),
    };
  }
  const arm = assignment?.arm || "control";
  const headers = new Headers(request.headers);
  // Do not let direct client headers choose telemetry labels or deployment versions.
  for (const name of [...headers.keys()])
    if (
      name.startsWith("x-freebin-experiment-") ||
      name.toLowerCase().startsWith("cloudflare-workers-version-")
    )
      headers.delete(name);
  const cookies = (headers.get("cookie") || "")
    .split(";")
    .filter(
      (s) =>
        !s.trim().startsWith(`${COOKIE}=`) &&
        !s.trim().startsWith(`${CONSENT_COOKIE}=`),
    )
    .join(";")
    .trim();
  if (cookies) headers.set("cookie", cookies);
  else headers.delete("cookie");
  if (assignment) {
    headers.set("x-freebin-experiment-id", assignment.id);
    headers.set("x-freebin-experiment-arm", assignment.arm);
    headers.set("x-freebin-experiment-unit", assignment.unit);
  }
  const forwarded = new Request(request, { headers });
  let response =
    await env[arm === "candidate" ? "CANDIDATE" : "CONTROL"].fetch(forwarded);
  // Retained content-hashed assets let open tabs survive expiry/promotion/rollback.
  // Never retry mutations, API calls, or private files against the other arm.
  if (
    response.status === 404 &&
    ["GET", "HEAD"].includes(request.method) &&
    /^\/(?:freebin\/)?(?:_next\/static|_app\/immutable)\/.+\.(?:js|css|woff2?|png|svg)$/.test(url.pathname)
  ) {
    await response.body?.cancel();
    response =
      await env[arm === "candidate" ? "CONTROL" : "CANDIDATE"].fetch(forwarded);
  }
  if (response.status === 101) return response;
  response = new Response(response.body, response);
  if (assignment) {
    response.headers.set("x-freebin-experiment-id", assignment.id);
    response.headers.set("x-freebin-experiment-arm", assignment.arm);
  }
  if (documentRequest && assignment && !existing) {
    const token = await signedAssignment(
      assignment.id,
      assignment.arm,
      assignment.unit,
      env.ASSIGNMENT_SECRET,
    );
    const maxAge = Math.max(
      0,
      Math.min(604800, Math.floor(remainingConsentMs() / 1000)),
    );
    if (maxAge > 0)
      response.headers.append(
        "set-cookie",
        `${COOKIE}=${token}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${maxAge}`,
      );
  }
  if (
    (!consentGranted || remainingConsentMs() <= 0) &&
    (request.headers.get("cookie") || "")
      .split(";")
      .some((part) => part.trim().startsWith(`${COOKIE}=`))
  ) {
    response.headers.append(
      "set-cookie",
      `${COOKIE}=; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=0`,
    );
  }
  // Both arms have identical router/cache overhead. A/A must pass before A/B.
  if (documentRequest || url.pathname.startsWith("/api/"))
    response.headers.set("cache-control", "private, no-store");
  return response;
}

export default {
  fetch(request, env) {
    return handleExperiment(request, env);
  },
};
