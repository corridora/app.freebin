import { expect, test, type Page } from "@playwright/test";
import {
  mockAccountData,
  navigateToAccountFixture,
} from "./helpers/ui-fixtures";

const user = {
  id: "account-panels-user",
  email: "panels@example.test",
  storageUsedBytes: 0,
  storageLimitBytes: 1024 * 1024,
};
const ownedBin = {
  binId: "panelbin",
  name: "Payments",
  isOwner: 1,
  ownerEmail: user.email,
  interactionCount: 12,
};
const sharedBin = {
  ...ownedBin,
  binId: "sharedpanelbin",
  name: "Partner inbox",
  isOwner: 0,
  ownerEmail: "partner@example.test",
  interactionCount: 3,
};
const apiKey = {
  id: "panel-key",
  name: "Development",
  prefix: "fb_panel",
  createdAt: "2026-12-01T14:15:00Z",
};

type AccountFixture = {
  user: typeof user;
  bins: Array<typeof ownedBin>;
  apiKeys: Array<typeof apiKey>;
  binLimit: number;
  keyLimit: number;
  organizations: never[];
  organizationId: null;
  canManage: boolean;
  siteOrigin: string;
};

function fixture(): AccountFixture {
  return {
    user,
    bins: [ownedBin, sharedBin],
    apiKeys: [apiKey],
    binLimit: 2,
    keyLimit: 2,
    organizations: [],
    organizationId: null,
    canManage: true,
    siteOrigin: "http://localhost:8788",
  };
}

async function mockAccount(page: Page, current: () => AccountFixture) {
  await mockAccountData(
    page,
    () => ({ headerUser: user, headerBins: [] }),
    current,
  );
  await page.route("**/api/me", (route) => route.fulfill({ json: current() }));
  await navigateToAccountFixture(page);
  await expect(
    page.getByRole("heading", { name: user.email, exact: true }),
  ).toBeVisible();
  await page
    .getByRole("button", { name: "Essential only", exact: true })
    .click();
}

function panels(page: Page) {
  return {
    bins: page.getByRole("region", { name: /^Bins\b/ }),
    keys: page.getByRole("region", { name: /^Keys\b/ }),
  };
}

test("account tables keep creation in each panel header and fit narrow screens", async ({
  page,
}, testInfo) => {
  const data = fixture();
  await page.setViewportSize({ width: 1280, height: 1000 });
  await mockAccount(page, () => data);
  const { bins, keys } = panels(page);
  await expect(page.locator(".account-panel")).toHaveCount(2);
  await expect(
    bins.getByRole("table", { name: "Bins", exact: true }),
  ).toBeVisible();
  await expect(
    keys.getByRole("table", { name: "Keys", exact: true }),
  ).toBeVisible();
  await expect(
    bins.getByRole("link", { name: ownedBin.name, exact: true }),
  ).toBeVisible();
  await expect(
    bins.getByRole("link", { name: sharedBin.name, exact: true }),
  ).toBeVisible();
  // A shared bin does not consume the owner's remaining creation allowance.
  await expect(bins.getByLabel("Bin name", { exact: true })).toBeEnabled();
  await expect(keys.getByLabel("Key name", { exact: true })).toBeEnabled();
  await page.evaluate(() => document.fonts.ready);
  for (const panel of [bins, keys]) {
    const header = panel.locator(".panel-header");
    const heading = await header.getByRole("heading").boundingBox();
    const form = await header.locator("form.create-resource").boundingBox();
    const headerBox = await header.boundingBox();
    const rightPadding = await header.evaluate((element) =>
      Number.parseFloat(getComputedStyle(element).paddingRight),
    );
    expect(heading).not.toBeNull();
    expect(form).not.toBeNull();
    expect(headerBox).not.toBeNull();
    expect(form!.x).toBeGreaterThan(heading!.x + heading!.width);
    expect(
      Math.abs(
        form!.x + form!.width - headerBox!.x - headerBox!.width + rightPadding,
      ),
    ).toBeLessThan(2);
    await expect(
      panel.getByRole("button", { name: "Add", exact: true }),
    ).toBeEnabled();
  }
  await page.screenshot({
    path: testInfo.outputPath("account-panels-desktop.png"),
    fullPage: true,
  });
  await page.locator(".profile-menu summary").click();
  const theme = page.getByRole("combobox", { name: "Theme", exact: true });
  await theme.selectOption("dark");
  await expect(theme).toHaveValue("dark");
  await page.screenshot({
    path: testInfo.outputPath("account-panels-dark.png"),
    fullPage: true,
  });
  await theme.selectOption("classic");
  await expect(theme).toHaveValue("classic");
  await page.keyboard.press("Escape");
  await page.setViewportSize({ width: 390, height: 844 });
  for (const panel of [bins, keys]) {
    await expect(
      panel.getByRole("button", { name: "Add", exact: true }),
    ).toBeVisible();
  }
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
  await page.screenshot({
    path: testInfo.outputPath("account-panels-mobile.png"),
    fullPage: true,
  });
});

test("zero and exhausted quotas disable both inputs and Add without hiding tables", async ({
  page,
}) => {
  const data: AccountFixture = {
    ...fixture(),
    bins: [],
    apiKeys: [],
    binLimit: 0,
    keyLimit: 0,
  };
  await mockAccount(page, () => data);
  const { bins, keys } = panels(page);
  for (const [panel, name] of [
    [bins, "Bin name"],
    [keys, "Key name"],
  ] as const) {
    await expect(panel.getByRole("table")).toBeVisible();
    await expect(panel.getByLabel(name, { exact: true })).toBeDisabled();
    await expect(
      panel.getByRole("button", { name: "Add", exact: true }),
    ).toBeDisabled();
  }
  data.bins = [ownedBin];
  data.apiKeys = [apiKey];
  data.binLimit = 1;
  data.keyLimit = 1;
  await navigateToAccountFixture(page);
  await expect(
    bins.getByRole("link", { name: ownedBin.name, exact: true }),
  ).toBeVisible();
  for (const [panel, name] of [
    [bins, "Bin name"],
    [keys, "Key name"],
  ] as const) {
    await expect(panel.getByLabel(name, { exact: true })).toBeDisabled();
    await expect(
      panel.getByRole("button", { name: "Add", exact: true }),
    ).toBeDisabled();
  }
});

test("adding and revoking a key updates the panel table and creation availability", async ({
  page,
}) => {
  const data: AccountFixture = { ...fixture(), apiKeys: [], keyLimit: 1 };
  const commands: Array<{ method: string; body: unknown }> = [];
  await page.route("**/api/account/token", (route) => {
    const request = route.request();
    commands.push({ method: request.method(), body: request.postDataJSON() });
    if (request.method() === "POST") {
      data.apiKeys = [apiKey];
      return route.fulfill({
        status: 201,
        json: { token: "fixture-copy-once-key" },
      });
    }
    data.apiKeys = [];
    return route.fulfill({ json: { ok: true } });
  });
  await mockAccount(page, () => data);
  const { keys } = panels(page);
  const name = keys.getByLabel("Key name", { exact: true });
  const add = keys.getByRole("button", { name: "Add", exact: true });
  await name.fill(apiKey.name);
  await add.click();
  await expect(keys.getByRole("table")).toContainText(apiKey.name);
  await expect(
    keys.getByText("fixture-copy-once-key", { exact: true }),
  ).toBeVisible();
  await expect(name).toHaveValue("");
  await expect(name).toBeDisabled();
  await expect(add).toBeDisabled();
  await keys.getByRole("button", { name: "Revoke", exact: true }).click();
  await keys.getByRole("button", { name: "Revoke key", exact: true }).click();
  await expect(keys.getByRole("table")).not.toContainText(apiKey.name);
  await expect(name).toBeEnabled();
  await expect(add).toBeEnabled();
  expect(commands).toEqual([
    { method: "POST", body: { name: apiKey.name } },
    { method: "DELETE", body: { id: apiKey.id } },
  ]);
});
