import { expect, test } from "@playwright/test";
import { loginWithCorridora } from "./helpers/corridora-auth";
import {
  mockAccountData,
  navigateToAccountFixture,
} from "./helpers/ui-fixtures";

test("management requires sign-in and keeps private responses", async ({
  request,
}) => {
  const response = await request.get("/manage", { maxRedirects: 0 });
  expect(response.status()).toBe(303);
  expect(response.headers().location).toBe(
    "/api/auth/login?returnTo=%2Fmanage&prompt=none",
  );
  expect(response.headers()["cache-control"]).toBe("private, no-store");
  const anonymous = await request.get("/manage");
  expect(anonymous.status()).toBe(200);
  expect(new URL(anonymous.url()).pathname).toBe("/account");
});

test("manage bins and keys through the compiled Worker", async ({
  page,
}, testInfo) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, "clipboard", {
      value: {
        writeText: async (value: string) => {
          (window as any).copiedText = value;
        },
      },
    });
  });
  await loginWithCorridora(
    page.request,
    `management-${Date.now()}@example.test`,
  );
  const response = await page.goto("/manage");
  expect(response!.headers()["cache-control"]).toBe("private, no-store");
  await expect(
    page.getByRole("heading", { name: "Bins & keys", exact: true }),
  ).toBeVisible();
  await page
    .getByRole("button", { name: "Essential only", exact: true })
    .click();
  const bins = page.getByRole("region", { name: /^Bins\b/ });
  const keys = page.getByRole("region", { name: /^Keys\b/ });
  await bins.getByLabel("Bin name", { exact: true }).fill("Payment webhooks");
  await bins.getByRole("button", { name: "Add", exact: true }).click();
  await expect(page).toHaveURL(/\/bin\//);
  const binId = new URL(page.url()).pathname.split("/").pop()!;
  await page
    .getByRole("link", { name: "Bins & keys", exact: true })
    .first()
    .click();
  await expect(page).toHaveURL(/\/manage$/);
  await expect(
    bins.getByRole("link", { name: "Payment webhooks", exact: true }),
  ).toBeVisible();
  await bins.getByRole("button", { name: "Copy link", exact: true }).click();
  await expect
    .poll(() => page.evaluate(() => (window as any).copiedText))
    .toBe(`http://localhost:8788/b/${binId}`);
  await page.getByLabel("Search bins", { exact: true }).fill("unknown");
  await expect(bins.getByText("No bins match your search.")).toBeVisible();
  await expect(bins.getByLabel("Bin name", { exact: true })).toBeEnabled();
  await page.getByLabel("Search bins", { exact: true }).fill(binId);
  await expect(
    bins.getByRole("link", { name: "Payment webhooks", exact: true }),
  ).toBeVisible();
  await page.getByLabel("Search bins", { exact: true }).fill("");

  await keys
    .getByLabel("Key name", { exact: true })
    .fill("Development capture");
  await keys.getByRole("button", { name: "Add", exact: true }).click();
  const token = keys.locator(".new-token code");
  await expect(token).toBeVisible();
  const secret = (await token.textContent())!.trim();
  await keys.getByRole("button", { name: "Copy", exact: true }).click();
  await expect
    .poll(() => page.evaluate(() => (window as any).copiedText))
    .toBe(secret);
  await expect(
    keys.getByRole("button", { name: "Copied!", exact: true }),
  ).toBeVisible();
  const capture = await page.request.post(`/b/${binId}`, {
    headers: { authorization: `Bearer ${secret}` },
    data: { event: "payment.created" },
  });
  expect(capture.headers()["x-freebin-captured"]).toBe("true");
  await keys.getByRole("button", { name: "Dismiss key", exact: true }).click();
  await expect(token).toHaveCount(0);
  await page.getByLabel("Search keys", { exact: true }).fill("missing");
  await expect(keys.getByText("No keys match your search.")).toBeVisible();
  await page.getByLabel("Search keys", { exact: true }).fill("development");
  await expect(keys.getByRole("table")).toContainText("Development capture");
  await page.getByLabel("Search keys", { exact: true }).fill("");
  await page.reload();
  await expect(token).toHaveCount(0);
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.screenshot({
    path: testInfo.outputPath("management-desktop.png"),
    fullPage: true,
  });
  await page.setViewportSize({ width: 390, height: 844 });
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
  await page.screenshot({
    path: testInfo.outputPath("management-mobile.png"),
    fullPage: true,
  });

  await keys.getByRole("button", { name: "Revoke", exact: true }).click();
  await keys.getByRole("button", { name: "Cancel", exact: true }).click();
  await expect(keys.getByRole("table")).toContainText("Development capture");
  await keys.getByRole("button", { name: "Revoke", exact: true }).click();
  await keys.getByRole("button", { name: "Revoke key", exact: true }).click();
  await expect(keys.getByRole("table")).not.toContainText(
    "Development capture",
  );
  const rejected = await page.request.post(`/b/${binId}`, {
    headers: { authorization: `Bearer ${secret}` },
  });
  expect(rejected.status()).toBe(401);

  await bins.getByRole("button", { name: "Delete", exact: true }).click();
  const confirmation = bins.getByRole("button", {
    name: "Delete bin permanently",
    exact: true,
  });
  await expect(confirmation).toBeDisabled();
  await bins
    .getByLabel("Type the bin name to confirm", { exact: true })
    .fill("Wrong name");
  await expect(confirmation).toBeDisabled();
  await bins.getByRole("button", { name: "Cancel", exact: true }).click();
  expect((await page.request.get(`/api/v1/bins/${binId}`)).status()).toBe(200);
  await bins.getByRole("button", { name: "Delete", exact: true }).click();
  await bins
    .getByLabel("Type the bin name to confirm", { exact: true })
    .fill("Payment webhooks");
  await confirmation.click();
  await expect(
    bins.getByRole("link", { name: "Payment webhooks", exact: true }),
  ).toHaveCount(0);
  expect((await page.request.get(`/api/v1/bins/${binId}`)).status()).toBe(403);
});

test("management preserves workspace scope and hides mutations for members and shared bins", async ({
  page,
}) => {
  const user = { id: "management-fixture", email: "manager@example.test" };
  const organizations = [
    { id: "organization-admin", name: "Operations", role: "tenant_admin" },
    { id: "organization-member", name: "Partners", role: "member" },
  ];
  const key = {
    id: "org-key",
    name: "Organization key",
    prefix: "fb_org",
    createdAt: "2026-12-01T00:00:00Z",
  };
  let issued = false;
  const commands: unknown[] = [];
  const workspace = (url: URL) => {
    const organizationId = url.searchParams.get("organizationId");
    return {
      user,
      organizations,
      organizationId,
      canManage: organizationId !== "organization-member",
      bins: [
        {
          binId: "shared-bin",
          name: "Shared inbox",
          isOwner: organizationId === "organization-admin" ? 1 : 0,
          ownerEmail: "partner@example.test",
          interactionCount: 0,
        },
      ],
      apiKeys: issued && organizationId === "organization-admin" ? [key] : [],
    };
  };
  await mockAccountData(
    page,
    () => ({
      headerUser: user,
      headerBins: [],
      headerOrganizations: organizations,
    }),
    workspace,
  );
  await page.route("**/api/me?organizationId=*", (route) =>
    route.fulfill({ json: workspace(new URL(route.request().url())) }),
  );
  await page.route("**/api/account/token", (route) => {
    commands.push(route.request().postDataJSON());
    issued = true;
    return route.fulfill({ status: 201, json: { token: "fixture-org-key" } });
  });
  await navigateToAccountFixture(page, "/manage");
  await page
    .getByRole("button", { name: "Essential only", exact: true })
    .click();
  await expect(
    page.getByRole("button", { name: "Delete", exact: true }),
  ).toHaveCount(0);
  const workspacePicker = page.getByRole("combobox", {
    name: "Workspace",
    exact: true,
  });
  await workspacePicker.selectOption("organization-admin");
  await expect(page).toHaveURL(/\/manage\?organizationId=organization-admin$/);
  await expect(
    page.getByRole("link", { name: "Bins & keys", exact: true }).first(),
  ).toHaveAttribute("href", "/manage?organizationId=organization-admin");
  await expect(
    page.getByRole("link", { name: "Account settings", exact: true }),
  ).toHaveCount(0);
  await expect(
    page.getByRole("link", { name: "Manage Corridora account", exact: true }),
  ).toHaveCount(0);
  await expect(
    page.getByRole("button", { name: "Delete", exact: true }),
  ).toBeVisible();
  const keys = page.getByRole("region", { name: /^Keys\b/ });
  await keys.getByLabel("Key name", { exact: true }).fill(key.name);
  await keys.getByRole("button", { name: "Add", exact: true }).click();
  await expect(keys.locator(".new-token code")).toHaveText("fixture-org-key");
  expect(commands).toEqual([
    { organizationId: "organization-admin", name: key.name },
  ]);
  await page.locator(".profile-menu summary").click();
  await expect(
    page.getByRole("combobox", { name: "Organization", exact: true }),
  ).toHaveValue("organization-admin");
  await page
    .getByRole("combobox", { name: "Organization", exact: true })
    .selectOption("organization-member");
  await expect(page).toHaveURL(/\/manage\?organizationId=organization-member$/);
  await expect(keys.locator(".new-token")).toHaveCount(0);
  await expect(keys.getByLabel("Key name", { exact: true })).toBeDisabled();
  await expect(page.getByLabel("Bin name", { exact: true })).toBeDisabled();
  await expect(
    page.getByRole("button", { name: "Delete", exact: true }),
  ).toHaveCount(0);
  await expect(
    page.getByRole("button", { name: "Revoke", exact: true }),
  ).toHaveCount(0);
});

test("failed deletion and revocation keep resources visible and allow retry", async ({
  page,
}) => {
  const user = { id: "failure-fixture", email: "manager@example.test" };
  await mockAccountData(
    page,
    () => ({ headerUser: user, headerBins: [] }),
    () => ({
      user,
      bins: [
        {
          binId: "failure-bin",
          name: "Retained bin",
          isOwner: 1,
          ownerEmail: user.email,
          interactionCount: 2,
        },
      ],
      apiKeys: [
        {
          id: "failure-key",
          name: "Retained key",
          prefix: "fb_keep",
          createdAt: "2026-12-01T00:00:00Z",
        },
      ],
    }),
  );
  await page.route("**/api/v1/bins/failure-bin", (route) =>
    route.fulfill({ status: 403, json: { error: "Bin permission changed." } }),
  );
  await page.route("**/api/account/token", (route) =>
    route.fulfill({ status: 403, json: { error: "Key permission changed." } }),
  );
  await navigateToAccountFixture(page, "/manage");
  await page
    .getByRole("button", { name: "Essential only", exact: true })
    .click();
  await page.getByRole("button", { name: "Delete", exact: true }).click();
  await page
    .getByLabel("Type the bin name to confirm", { exact: true })
    .fill("Retained bin");
  await page
    .getByRole("button", { name: "Delete bin permanently", exact: true })
    .click();
  await expect(page.getByRole("alert")).toHaveText("Bin permission changed.");
  await expect(
    page.getByRole("link", { name: "Retained bin", exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Delete bin permanently", exact: true }),
  ).toBeEnabled();
  await page.getByRole("button", { name: "Revoke", exact: true }).click();
  await page.getByRole("button", { name: "Revoke key", exact: true }).click();
  await expect(page.getByRole("alert")).toHaveText("Key permission changed.");
  await expect(
    page.getByRole("table", { name: "Keys", exact: true }),
  ).toContainText("Retained key");
  await expect(
    page.getByRole("button", { name: "Revoke key", exact: true }),
  ).toBeEnabled();
});
