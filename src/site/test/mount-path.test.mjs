import assert from "node:assert/strict";
import test from "node:test";

const previous = process.env.FREEBIN_BASE_PATH;
process.env.FREEBIN_BASE_PATH = "/freebin";
const { appPath, internalPath, appFetch } = await import("../mount-path.js");
const { prepareSecurityRequest } =
  await import("../server/response-security.js");
if (previous === undefined) delete process.env.FREEBIN_BASE_PATH;
else process.env.FREEBIN_BASE_PATH = previous;

test("mounted paths retain queries and avoid changing external or already mounted URLs", () => {
  assert.equal(
    appPath("/api/me?organizationId=example"),
    "/freebin/api/me?organizationId=example",
  );
  assert.equal(appPath("/freebin/account"), "/freebin/account");
  assert.equal(appPath("https://example.test/api"), "https://example.test/api");
  assert.equal(appPath("//example.test/api"), "//example.test/api");
  assert.equal(appPath("#quickstart"), "#quickstart");
  assert.equal(appPath("/api/me", ""), "/api/me");
  assert.equal(internalPath("/freebin"), "/");
  assert.equal(internalPath("/freebin/api/me"), "/api/me");
  assert.equal(internalPath("/freebinning/api/me"), "/freebinning/api/me");
});

test("mounted API fetch preserves method, headers, and body without reading it", async (t) => {
  const init = {
    method: "POST",
    headers: { authorization: "Bearer synthetic" },
    body: "synthetic payload",
  };
  t.mock.method(globalThis, "fetch", async (url, options) => {
    assert.equal(url, "/freebin/api/v1/bins?test=1");
    assert.equal(options, init);
    return new Response("ok");
  });
  assert.equal(
    await (await appFetch("/api/v1/bins?test=1", init)).text(),
    "ok",
  );
});

test("mounted capture responses retain their sandbox and never receive an application nonce", () => {
  const { request, policy } = prepareSecurityRequest(
    new Request("https://corridora.ai/freebin/b/example/hook"),
    {},
  );
  assert.ok(policy.includes("sandbox"));
  assert.ok(policy.includes("script-src 'none'"));
  assert.equal(request.headers.get("x-nonce"), null);
});
