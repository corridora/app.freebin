import { appPath, internalPath } from "../mount-path.js";

/** Only anonymous public documents may enter the shared page cache. */
export function canCachePublicPage(request, response) {
  const path = internalPath(new URL(request.url).pathname).replace(/\/$/, "") || "/";
  return request.method === "GET"
    && ["/", "/pricing"].includes(path)
    && !request.headers.has("cookie")
    && !request.headers.has("authorization")
    && !request.headers.has("x-freebin-experiment-unit")
    && response.status === 200
    && response.headers.get("content-type")?.startsWith("text/html")
    && !response.headers.has("set-cookie")
    && !response.headers.has("content-encoding")
    && !/(?:private|no-store)/i.test(response.headers.get("cache-control") || "");
}

/** Hash the trusted public SSR document's scripts instead of caching a nonce. */
export async function cachePublicPage(request, response) {
  // These two compositions contain only public product copy and fixed demo
  // configuration; capture, account, and other dynamic documents never enter.
  let html = (await response.text()).replace(/\snonce="[^"]*"/g, "");
  const path = internalPath(new URL(request.url).pathname).replace(/\/$/, "") || "/";
  if (path === "/") {
    // Preserve the passive cross-origin sign-in before the document becomes
    // interactive, just as the previous server redirect did. The return uses
    // the existing browser-bound marker and remains private.
    const destination = appPath("/api/auth/login?returnTo=%2F&prompt=none");
    html = html.replace("</head>", `<script>location.replace(${JSON.stringify(destination)})</script></head>`);
  }
  const scripts = [...html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script\s*>/gi)]
    .filter(([, attributes]) => !/\bsrc\s*=/i.test(attributes));
  const hashes = await Promise.all(scripts.map(async ([, , script]) => {
    const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(script));
    return `'sha256-${btoa(String.fromCharCode(...new Uint8Array(digest)))}'`;
  }));
  const headers = new Headers(response.headers);
  headers.set("content-security-policy", (headers.get("content-security-policy") || "").replace(
    /(?:^|;)\s*script-src\s+([^;]*)/,
    (_, sources) => `; script-src ${sources.replace(/'nonce-[^']+'\s*/g, "").trim()} ${[...new Set(hashes)].join(" ")}`,
  ).replace(/^;\s*/, ""));
  const vary = new Set((headers.get("vary") || "").split(",").map(value => value.trim()).filter(Boolean));
  for (const name of ["Host", "Cookie", "Authorization", "Accept"]) vary.add(name);
  headers.set("vary", [...vary].join(", "));
  headers.set("cache-control", "public, max-age=60, s-maxage=300");
  headers.delete("content-length");
  headers.delete("etag");
  return new Response(html, { status: response.status, headers });
}
