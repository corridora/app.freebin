import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import test from "node:test";
import { canCachePublicPage, cachePublicPage } from "../server/public-page-cache.js";

const document = () => new Response('<head><script nonce="fixture">hydrate()</script><script src="/_app/app.js"></script></head>', {
  headers: { "content-type": "text/html", "content-security-policy": "default-src 'self'; script-src 'self' 'nonce-fixture'; object-src 'none'" },
});

test("only anonymous home and pricing documents are eligible for shared caching", () => {
  for (const path of ["/", "/pricing", "/pricing/"]) {
    assert.equal(canCachePublicPage(new Request(`https://freebin.test${path}`), document()), true);
  }
  for (const path of ["/account", "/manage", "/bin/private", "/api/ui/layout", "/shared/bin/secret", "/pricing/__data.json"]) {
    assert.equal(canCachePublicPage(new Request(`https://freebin.test${path}`), document()), false);
  }
  for (const headers of [{ cookie: "freebin_session=private" }, { cookie: "corridora_session=private" },
    { authorization: "Bearer private" }, { "x-freebin-experiment-unit": "visitor" }]) {
    assert.equal(canCachePublicPage(new Request("https://freebin.test/", { headers }), document()), false);
  }
  for (const headers of [{ "set-cookie": "session=private" }, { "cache-control": "private, no-store" }]) {
    const response = document();
    for (const [name, value] of Object.entries(headers)) response.headers.set(name, value);
    assert.equal(canCachePublicPage(new Request("https://freebin.test/"), response), false);
  }
  assert.equal(canCachePublicPage(new Request("https://freebin.test/", { method: "POST" }), document()), false);
  assert.equal(canCachePublicPage(new Request("https://freebin.test/", { method: "HEAD" }), document()), false);
});

test("cached SSR preserves executable script bytes with hashes instead of nonce permissions", async () => {
  const response = await cachePublicPage(new Request("https://freebin.test/pricing"), document());
  const hash = createHash("sha256").update("hydrate()").digest("base64");
  const policy = response.headers.get("content-security-policy");
  assert.ok(policy.includes(`'sha256-${hash}'`));
  assert.ok(policy.includes("object-src 'none'"));
  assert.ok(!policy.includes("nonce-"));
  assert.ok(!policy.includes("'unsafe-inline'"));
  assert.equal(response.headers.get("cache-control"), "public, max-age=60, s-maxage=300");
  assert.match(response.headers.get("vary"), /Cookie/);
  assert.match(response.headers.get("vary"), /Authorization/);
  assert.equal(await response.text(), '<head><script>hydrate()</script><script src="/_app/app.js"></script></head>');
});

test("the public homepage retains the browser-bound passive sign-in before hydration", async () => {
  const response = await cachePublicPage(new Request("https://freebin.test/"), document());
  const html = await response.text();
  const probe = 'location.replace("/api/auth/login?returnTo=%2F&prompt=none")';
  assert.ok(html.includes(`<script>${probe}</script></head>`));
  const digest = createHash("sha256").update(probe).digest("base64");
  assert.ok(response.headers.get("content-security-policy").includes(`'sha256-${digest}'`));
});
