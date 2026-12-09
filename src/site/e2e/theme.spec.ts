import { test, expect } from "@playwright/test";

test.beforeEach(async ({ page }) => {
  await page.route("**/api/ui/layout", (route) =>
    route.fulfill({ json: { headerUser: null, headerBins: [] } }),
  );
  await page.route("**/api/ui/page?path=%2F", (route) =>
    route.fulfill({ json: { signupsEnabled: true } }),
  );
});

test("Classic and Dark retain layout and persist through navigation and reload", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto("/");
  const toggle = page.getByRole("button", { name: "Dark theme" });
  await expect(toggle).toHaveAttribute("aria-pressed", "false");
  await expect(page.locator("body")).toHaveCSS(
    "background-color",
    "rgb(248, 249, 251)",
  );
  await page.evaluate(() => document.fonts.ready);
  const geometry = () =>
    page
      .locator(".product-hero, .product-section, .product-cta, .marketing-header")
      .evaluateAll((nodes) =>
        nodes.map((node) => {
          const { x, y, width, height } = node.getBoundingClientRect();
          return { x, y, width, height };
        }),
      );
  const classic = await geometry();
  await toggle.click();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  await expect(page.locator("body")).toHaveCSS(
    "background-color",
    "rgb(16, 17, 20)",
  );
  await expect(
    page.getByRole("link", { name: "Sign up", exact: true }).first(),
  ).toHaveCSS("color", "rgb(11, 12, 14)");
  expect(await geometry()).toEqual(classic);
  expect(await page.evaluate(() => localStorage.getItem("freebin.theme"))).toBe(
    "dark",
  );
  await page
    .getByRole("navigation", { name: "Main navigation" })
    .getByRole("link", { name: "API docs", exact: true })
    .click();
  await expect(page).toHaveURL(/\/docs$/);
  await expect(toggle).toHaveAttribute("aria-pressed", "true");
  await page.reload();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  await expect(toggle).toHaveAttribute("aria-pressed", "true");
  await toggle.click();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "classic");
  expect(errors).toEqual([]);
});

test("saved Dark palette applies before Svelte hydrates", async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("freebin.theme", "dark"));
  // The small local theme script must work independently of the Svelte bundle.
  await page.route("**/_app/immutable/**/*.js", (route) => route.abort());
  await page.goto("/");
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  await expect(page.locator("body")).toHaveCSS(
    "background-color",
    "rgb(16, 17, 20)",
  );
});

test("theme switching works on mobile when browser storage is unavailable", async ({
  page,
}) => {
  await page.addInitScript(() => {
    Object.defineProperty(window, "localStorage", {
      get() {
        throw new DOMException("Storage unavailable", "SecurityError");
      },
    });
  });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  const toggle = page.getByRole("button", { name: "Dark theme" });
  await expect(page.locator("html")).toHaveAttribute("data-theme", "classic");
  await toggle.click();
  await expect(toggle).toHaveAttribute("aria-pressed", "true");
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBeTruthy();
  await toggle.click();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "classic");
});
