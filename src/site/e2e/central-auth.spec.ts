import { test, expect } from "@playwright/test";
import {
  beginCorridoraLogin,
  corridoraOrigin,
  createCorridoraUser,
  freebinOrigin,
  issueCorridoraCode,
  loginWithCorridora,
} from "./helpers/corridora-auth";

test("an existing Corridora login opens Freebin without another sign-in screen and Freebin logout ends that session", async ({
  page,
}) => {
  const user = await createCorridoraUser(
    page.request,
    `shared-session-${Date.now()}@example.test`,
  );
  const signedIn = await page.request.post(`${corridoraOrigin}/__test/login`, {
    form: { email: user.email, redirect: "/freebin/auth/continue" },
    maxRedirects: 0,
  });
  expect(signedIn.status()).toBe(303);
  await page.goto("/");
  await expect(
    page.locator("header.marketing-header .profile-menu summary"),
  ).toBeVisible();
  await expect(
    page.getByRole("heading", { name: "Sign in to Freebin" }),
  ).toHaveCount(0);
  await page.goto("/manage");
  await expect(
    page.getByRole("heading", { name: "Bins & keys", exact: true }),
  ).toBeVisible();
  await page.locator("header.marketing-header .profile-menu summary").click();
  await page
    .locator("header.marketing-header")
    .getByRole("button", { name: "Log out", exact: true })
    .click();
  await expect(
    page.getByRole("heading", { name: "Sign in to Freebin" }),
  ).toBeVisible();
  await page.goto("/account");
  await expect(
    page.getByRole("heading", { name: "Sign in to Freebin" }),
  ).toBeVisible();
  expect(
    (
      await (
        await page.request.get(
          `${corridoraOrigin}/__test/sessions?userId=${user.id}`,
        )
      ).json()
    ).count,
  ).toBe(0);
});

test("Freebin signs in through Corridora and manages the account centrally", async ({
  page,
}) => {
  const email = `central-ui-${Date.now()}@example.test`;
  const user = await createCorridoraUser(page.request, email);
  await page.goto("/account");
  await expect(
    page.getByRole("heading", { name: "Sign in to Freebin" }),
  ).toBeVisible();
  await expect(page.getByLabel("Password", { exact: true })).toHaveCount(0);
  const start = page.getByRole("button", {
    name: "Continue with Corridora",
    exact: true,
  });
  await start.click();
  await expect(page).toHaveURL(new URL("/account", freebinOrigin).href);
  await page.getByRole("checkbox", { name: /I agree to the/ }).check();
  await start.click();
  await expect(page).toHaveURL(
    new RegExp(
      `^${corridoraOrigin.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}/login\\?`,
    ),
  );
  await page.getByLabel("Email", { exact: true }).fill(email);
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(page).toHaveURL(new URL("/account", freebinOrigin).href);
  await expect(
    page.getByRole("heading", { name: email, exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole("link", { name: /Manage.*Corridora|Manage account/i }),
  ).toHaveAttribute("href", `${corridoraOrigin}/freebin/profile`);

  const cookies = await page.context().cookies(freebinOrigin);
  const session = cookies.find((cookie) => cookie.name === "freebin_session");
  expect(session).toMatchObject({
    httpOnly: true,
    secure: true,
    sameSite: "Lax",
  });
  expect(session!.value).toBeTruthy();
  expect(await page.evaluate(() => document.cookie)).not.toContain(
    "freebin_session",
  );
  const active = await page.request.get(
    `${corridoraOrigin}/__test/sessions?userId=${user.id}`,
  );
  expect((await active.json()).count).toBe(1);
  await page.locator("header.marketing-header .profile-menu summary").click();
  await page
    .locator("header.marketing-header")
    .getByRole("button", { name: "Log out", exact: true })
    .click();
  await expect(
    page.getByRole("button", { name: "Continue with Corridora", exact: true }),
  ).toBeVisible();
  const revoked = await page.request.get(
    `${corridoraOrigin}/__test/sessions?userId=${user.id}`,
  );
  expect((await revoked.json()).count).toBe(0);
  expect((await (await page.request.get("/api/me")).json()).user).toBeNull();
});

test("central callbacks require the initiating browser and a verified account", async ({
  request,
  browser,
}) => {
  const user = await createCorridoraUser(
    request,
    `central-bound-${Date.now()}@example.test`,
  );
  const { continuation } = await beginCorridoraLogin(request);
  const authorization = await issueCorridoraCode(
    request,
    user.id,
    continuation,
  );
  const outsider = await browser.newContext();
  try {
    const denied = await outsider.request.get(authorization.callbackUrl, {
      maxRedirects: 0,
    });
    expect(denied.status()).toBe(400);
    expect(
      (await (await outsider.request.get(`${freebinOrigin}/api/me`)).json())
        .user,
    ).toBeNull();
  } finally {
    await outsider.close();
  }
  const accepted = await request.get(authorization.callbackUrl, {
    maxRedirects: 0,
  });
  expect([302, 303]).toContain(accepted.status());
  expect((await (await request.get("/api/me")).json()).user.email).toBe(
    user.email,
  );

  await request.post("/api/auth/logout");
  const unverified = await createCorridoraUser(
    request,
    `central-unverified-${Date.now()}@example.test`,
    false,
  );
  const second = await beginCorridoraLogin(request);
  const invalid = await issueCorridoraCode(
    request,
    unverified.id,
    second.continuation,
  );
  const rejected = await request.get(invalid.callbackUrl, { maxRedirects: 0 });
  expect(rejected.status()).toBe(400);
  expect((await (await request.get("/api/me")).json()).user).toBeNull();
});

test("Corridora revocation invalidates Freebin and local password endpoints are disabled", async ({
  page,
}) => {
  const user = await loginWithCorridora(
    page.request,
    `central-revoke-${Date.now()}@example.test`,
  );
  await page.goto("/account");
  await expect(
    page.getByRole("heading", { name: user.email, exact: true }),
  ).toBeVisible();
  const result = await page.request.post(`${corridoraOrigin}/__test/revoke`, {
    data: { userId: user.id },
  });
  expect((await result.json()).revoked).toBe(1);
  expect((await (await page.request.get("/api/me")).json()).user).toBeNull();
  await page.reload();
  await expect(
    page.getByRole("button", { name: "Continue with Corridora", exact: true }),
  ).toBeVisible();
  for (const path of ["/api/auth/register", "/api/auth/login"]) {
    const response = await page.request.post(path, {
      data: { email: user.email, password: "unused", termsAccepted: true },
    });
    expect(response.status()).toBe(409);
  }
  expect((await page.request.delete("/api/me")).status()).toBe(409);
  const missingTerms = await page.request.get("/api/auth/login", {
    maxRedirects: 0,
  });
  expect(missingTerms.status()).toBe(400);
});
