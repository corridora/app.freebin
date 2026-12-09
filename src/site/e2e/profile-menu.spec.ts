import { expect, test } from "@playwright/test";
import {
  mockAccountData,
  navigateToAccountFixture,
} from "./helpers/ui-fixtures";

test("profile header truncates inline details and switches workspace and theme", async ({
  page,
}) => {
  const name = "Alexandria Morgan-Smith Wellington";
  const organizationName = "Northstar Commerce International Operations";
  const organizationId = "00000000-0000-4000-8000-000000000001";
  const email = "alexandria@example.test";
  const user = {
    id: "profile-user",
    name,
    email,
    profileHref: "https://app.corridora.ai/freebin/profile",
  };
  await mockAccountData(
    page,
    () => ({
      headerUser: user,
      headerBins: [],
      headerOrganizations: [{ id: organizationId, name: organizationName }],
    }),
    () => ({
      user,
      bins: [],
      apiKeys: [],
      organizations: [],
      organizationId: null,
      canManage: true,
    }),
  );
  await navigateToAccountFixture(
    page,
    `/account?organizationId=${organizationId}`,
  );
  await page
    .getByRole("button", { name: "Essential only", exact: true })
    .click();
  const menu = page.locator(".profile-menu");
  const summary = menu.locator("summary");
  await expect(summary).not.toHaveAttribute("title");
  await summary.hover();
  const tooltip = page.getByRole("tooltip");
  await expect(tooltip).toHaveText(`${name}\n${email}\n${organizationName}`);
  await expect(tooltip).toHaveCSS("white-space", "pre-line");
  await expect(summary).toHaveAttribute(
    "aria-describedby",
    (await tooltip.getAttribute("id")) ?? "",
  );
  await page.keyboard.press("Escape");
  await expect(tooltip).toHaveCount(0);
  await summary.focus();
  await expect(tooltip).toBeVisible();
  await expect(summary.locator("b")).toHaveText(
    Array.from(name).slice(0, 30).join("") + "…",
  );
  await expect(summary.locator(".profile-organization")).toHaveText(
    Array.from(organizationName).slice(0, 30).join("") + "…",
  );
  for (const width of [1440, 900, 390]) {
    await page.setViewportSize({ width, height: 900 });
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
    const positions = await summary
      .locator("b, .profile-organization")
      .evaluateAll((nodes) =>
        nodes.map((node) => node.getBoundingClientRect().y),
      );
    expect(Math.abs(positions[0] - positions[1])).toBeLessThan(2);
  }
  await summary.click();
  await expect(tooltip).toHaveCount(0);
  const organizationField = menu.locator("label").filter({
    has: page.getByRole("combobox", { name: "Organization", exact: true }),
  });
  const alignment = await organizationField
    .locator("span, select")
    .evaluateAll((nodes) =>
      nodes.map((node) => {
        const box = node.getBoundingClientRect();
        return box.y + box.height / 2;
      }),
    );
  expect(Math.abs(alignment[0] - alignment[1])).toBeLessThan(2);
  await expect(
    menu.getByRole("link", { name: "Profile", exact: true }),
  ).toHaveAttribute("href", user.profileHref);
  await menu
    .getByRole("combobox", { name: "Theme", exact: true })
    .selectOption("dark");
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  await page.keyboard.press("Escape");
  await expect(summary).toBeFocused();
  await expect(menu).not.toHaveAttribute("open");
  await summary.click();
  await menu
    .getByRole("combobox", { name: "Organization", exact: true })
    .selectOption("");
  await expect(page).toHaveURL(/\/account$/);
  await expect(summary).toContainText("Personal workspace");
  await navigateToAccountFixture(
    page,
    new URL(page.url()).pathname + new URL(page.url()).search,
  );
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
});
