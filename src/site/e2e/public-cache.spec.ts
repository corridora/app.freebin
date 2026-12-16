import { expect, test } from "@playwright/test";

const base = process.env.FREEBIN_TEST_MOUNT || "";

test("anonymous public SSR uses a hash CSP and shared caching while browser state stays private", async ({ request }) => {
  for (const path of ["/", "/pricing"]) {
    const url = path === "/" ? base || "/" : `${base}${path}`;
    const response = await request.get(url, { maxRedirects: 0 });
    expect(response.status()).toBe(200);
    expect(response.headers()["cache-control"]).toBe("public, max-age=60, s-maxage=300");
    expect(response.headers()["set-cookie"]).toBeUndefined();
    expect(response.headers()["content-security-policy"]).toContain("'sha256-");
    expect(response.headers()["content-security-policy"]).not.toContain("'nonce-");
    expect(await response.text()).toContain("Freebin");
    for (const headers of [{ cookie: "unrelated=fixture" }, { authorization: "Bearer fixture" }]) {
      const privateResponse = await request.get(url, { headers, maxRedirects: 0 });
      expect(privateResponse.headers()["cache-control"]).toContain("no-store");
    }
  }
});
