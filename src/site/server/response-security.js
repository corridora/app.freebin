import { rumConfig } from "./telemetry-config.js";
import { internalPath } from "../mount-path.js";

const DENY_CONTENT_POLICY = [
  "default-src 'none'",
  "script-src 'none'",
  "style-src 'none'",
  "object-src 'none'",
  "base-uri 'none'",
  "frame-ancestors 'none'",
  "form-action 'none'",
].join("; ");

function isLoopback(hostname) {
  if (["localhost", "[::1]"].includes(hostname)) return true;
  const match = /^127\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(hostname);
  return match !== null && match.slice(1).every((part) => Number(part) <= 255);
}

export function httpsRedirect(request) {
  const url = new URL(request.url);
  if (url.protocol !== "http:" || isLoopback(url.hostname)) return null;
  // Run before OAuthProvider: a public HTTP resource URI is rejected by the
  // provider constructor. A 308 also preserves webhook methods and bodies.
  url.protocol = "https:";
  return new Response(null, {
    status: 308,
    headers: { location: url.href, "cache-control": "no-store" },
  });
}

function rumOrigin(value, origin) {
  if (!value) return null;
  try {
    const url = new URL(value, origin);
    const local =
      isLoopback(new URL(origin).hostname) && isLoopback(url.hostname);
    return (url.protocol === "https:" || (url.protocol === "http:" && local)) &&
      !url.username &&
      !url.password
      ? url.origin
      : null;
  } catch {
    return null;
  }
}

function contentPolicy(url, env, nonce) {
  const local = isLoopback(url.hostname);
  const scriptSources = ["'self'", `'nonce-${nonce}'`];
  const rum = rumConfig(env);
  const configuredRumOrigin = rumOrigin(rum.rumScriptUrl, url.origin);
  if (configuredRumOrigin && configuredRumOrigin !== url.origin)
    scriptSources.push(configuredRumOrigin);
  // Reserve diagnostic allowances for loopback development.
  if (local) scriptSources.push("'unsafe-eval'");
  const connections = ["'self'", "https://ingest.corridora.ai"];
  const collectorOrigin =
    rum.rumScriptUrl && rumOrigin(rum.rumEndpoint, url.origin);
  // Source-map downloads use connect-src as well as the RUM collector.
  for (const connectionOrigin of [configuredRumOrigin, collectorOrigin]) {
    if (
      connectionOrigin &&
      !connections.includes(connectionOrigin) &&
      connectionOrigin !== url.origin
    )
      connections.push(connectionOrigin);
  }
  if (local)
    connections.push(
      `${url.protocol === "https:" ? "wss:" : "ws:"}//${url.host}`,
    );
  return [
    "default-src 'self'",
    `script-src ${scriptSources.join(" ")}`,
    "script-src-attr 'none'",
    // Chart components use style attributes for data-driven dimensions.
    "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
    "font-src 'self' https://fonts.gstatic.com",
    "img-src 'self' data: blob: https://gravatar.com",
    `connect-src ${connections.join(" ")}`,
    "object-src 'none'",
    "base-uri 'none'",
    "frame-ancestors 'none'",
    "frame-src 'none'",
    // OAuth consent POSTs redirect to the client's registered external URI.
    // A same-origin form-action can block that 303 in some browsers, including
    // when consent is reached through client navigation under an existing CSP.
    ...(url.protocol === "https:" && !local
      ? ["upgrade-insecure-requests"]
      : []),
  ].join("; ");
}

export function prepareSecurityRequest(request, env) {
  const url = new URL(request.url);
  if (internalPath(url.pathname).startsWith("/b/")) {
    // Captured mock responses can contain user-defined HTML. Never grant them
    // the application's script nonce or same-origin browser privileges.
    return { request, policy: `${DENY_CONTENT_POLICY}; sandbox` };
  }
  const bytes = crypto.getRandomValues(new Uint8Array(24));
  const nonce = btoa(String.fromCharCode(...bytes));
  const policy = contentPolicy(url, env, nonce);
  const headers = new Headers(request.headers);
  headers.delete("content-security-policy-report-only");
  headers.set("content-security-policy", policy);
  headers.set("x-nonce", nonce);
  // Drop caller-supplied policy/nonce values before entering the application.
  return { request: new Request(request, { headers }), policy };
}

export function applyResponseSecurity(
  request,
  response,
  policy = DENY_CONTENT_POLICY,
) {
  if (response.status === 101) return response;
  const url = new URL(request.url);
  const secured = new Response(response.body, response);
  // Adopt the nonce supplied by the trusted SvelteKit renderer while keeping
  // the Worker policy restrictions. Capture responses always stay sandboxed.
  if (!policy.includes('; sandbox') && (response.headers.get('content-type') || '').startsWith('text/html')) {
    const rendered = response.headers.get('content-security-policy') || '';
    const nonce = /(?:^|;)\s*script-src\s+[^;]*?'nonce-([A-Za-z0-9+/=_-]+)'/.exec(rendered)?.[1];
    if (nonce) policy = policy.replace(/'nonce-[^']+'/, `'nonce-${nonce}'`);
  }
  secured.headers.set("content-security-policy", policy);
  secured.headers.set("x-frame-options", "DENY");
  secured.headers.set("x-content-type-options", "nosniff");
  secured.headers.set("referrer-policy", "no-referrer");
  secured.headers.set("cross-origin-opener-policy", "same-origin");
  secured.headers.set(
    "permissions-policy",
    "camera=(), geolocation=(), microphone=(), payment=(), usb=()",
  );
  if (url.protocol === "https:" && !isLoopback(url.hostname))
    secured.headers.set("strict-transport-security", "max-age=15552000");
  if (!secured.headers.has("cache-control"))
    secured.headers.set("cache-control", "private, no-store");
  if (
    !internalPath(url.pathname).startsWith("/b/") &&
    /(?:text\/html|application\/xhtml\+xml)/i.test(
      secured.headers.get("content-type") || "",
    )
  ) {
    // A nonce belongs to one document response and must not enter shared caches.
    secured.headers.set("cache-control", "private, no-store");
    secured.headers.delete("etag");
    secured.headers.delete("last-modified");
  }
  return secured;
}
