import { test, expect } from "@playwright/test";
import {
  createCorridoraUser,
  beginCorridoraLogin,
  issueCorridoraCode,
  corridoraOrigin,
} from "./helpers/corridora-auth";

test.skip(
  process.env.FREEBIN_TEST_MOUNT !== "/freebin",
  "Run against a /freebin build with FREEBIN_TEST_MOUNT=/freebin",
);

test("mounted pages, assets, demo capture, documentation, and sign-in form work", async ({
  page,
}) => {
  const failures: string[] = [];
  page.on("response", (response) => {
    const url = new URL(response.url());
    if (url.hostname === "localhost" && response.status() >= 400)
      failures.push(url.pathname);
  });
  await page.goto("/freebin");
  await expect(page.locator('[data-view="Home"]')).toBeVisible();
  const essential = page.getByRole("button", {
    name: "Essential only",
    exact: true,
  });
  if (await essential.count()) await essential.click();
  await page
    .getByRole("link", { name: "Explore the demo", exact: true })
    .first()
    .click();
  await expect(page).toHaveURL(/\/freebin\/demo$/);
  await expect(page.locator('[data-view="Demo"]')).toBeVisible();
  const snapshot = await (
    await page.request.get("/freebin/api/ui/page?path=%2Fdemo")
  ).json();
  const capture = await page.request.post(
    `/freebin/b/${snapshot.id}/mounted-test`,
    {
      headers: { authorization: `Bearer ${snapshot.demoApiKey}` },
      data: { source: "mounted-test" },
    },
  );
  expect(capture.headers()["x-freebin-captured"]).toBe("true");
  await page.getByRole("link", { name: "Docs", exact: true }).first().click();
  await expect(page).toHaveURL(/\/freebin\/docs$/);
  expect((await page.request.get("/freebin/openapi.yaml")).status()).toBe(200);
  await page.getByRole("link", { name: "Log in", exact: true }).first().click();
  await expect(
    page.locator('form[action="/freebin/api/auth/login"]'),
  ).toBeVisible();
  expect(failures).toEqual([]);
});

test("mounted callback and authenticated bin URLs stay inside Freebin", async ({
  page,
}) => {
  const client = page.request;
  const user = await createCorridoraUser(
    client,
    `mount-${Date.now()}@example.test`,
  );
  const { continuation } = await beginCorridoraLogin(client);
  const authorization = await issueCorridoraCode(client, user.id, continuation);
  const callback = new URL(authorization.callbackUrl);
  callback.pathname = "/freebin/api/auth/callback";
  const completed = await client.get(callback.href, { maxRedirects: 0 });
  expect(completed.status()).toBe(303);
  expect(completed.headers().location).toBe("/freebin/account");
  await page.goto("/freebin/account");
  await expect(page.getByRole("heading", { name: user.email })).toBeVisible();
  const created = await client.post("/freebin/api/v1/bins", {
    data: { name: "Mounted bin", termsAccepted: true },
  });
  expect(created.status()).toBe(201);
  const result = await created.json();
  expect(new URL(result.bin.url).pathname).toMatch(/^\/freebin\/b\//);
  expect(new URL(result.inspectUrl).pathname).toMatch(/^\/freebin\/bin\//);
  await page.goto(result.inspectUrl);
  await expect(page.locator('[data-view="Inspector"]')).toBeVisible();
});

test("mounted Freebin reuses an existing central login and anonymous returns clear their host-only marker", async ({
  page,
}) => {
  await page.goto("/freebin/account");
  await expect(
    page.getByRole("heading", { name: "Sign in to Freebin" }),
  ).toBeVisible();
  expect(
    (await page.context().cookies()).some(
      (cookie) => cookie.name === "__Host-freebin_session_checked",
    ),
  ).toBe(false);
  const user = await createCorridoraUser(
    page.request,
    `mounted-sso-${Date.now()}@example.test`,
  );
  const signedIn = await page.request.post(`${corridoraOrigin}/__test/login`, {
    form: { email: user.email, redirect: "/freebin/auth/continue" },
    maxRedirects: 0,
  });
  expect(signedIn.status()).toBe(303);
  await page.goto("/freebin/account");
  await expect(
    page.getByRole("heading", { name: user.email, exact: true }),
  ).toBeVisible();
});
