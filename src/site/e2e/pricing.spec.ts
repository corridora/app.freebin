import { test, expect } from "@playwright/test";

const base = process.env.FREEBIN_TEST_MOUNT || "";

for (const viewport of [{ width: 1280, height: 900 }, { width: 390, height: 844 }]) {
  test(`Free pricing is centered at ${viewport.width}px`, async ({ page }, testInfo) => {
    await page.setViewportSize(viewport);
    await page.goto(`${base}/pricing`);
    const consent = page.getByRole("button", { name: "Essential only", exact: true });
    if (await consent.count()) await consent.click();

    const title = page.getByRole("heading", { name: "Free", exact: true });
    await expect(title).toBeVisible();
    await expect(page.getByText("5 MB data cap and 20 requests per second", { exact: true })).toBeVisible();
    await expect(title).toHaveCSS("text-decoration-line", "underline");
    const underline = await title.evaluate((node) => getComputedStyle(node).textDecorationColor);
    expect(underline).toBe("rgb(255, 210, 63)");

    await expect.poll(async () => page.locator(".pricing-content").evaluate((node) => {
      const content = node.getBoundingClientRect();
      const frame = node.closest("main")!.getBoundingClientRect();
      return Math.max(
        Math.abs(content.x + content.width / 2 - (frame.x + frame.width / 2)),
        Math.abs(content.y + content.height / 2 - (frame.y + frame.height / 2)),
      );
    })).toBeLessThan(2);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);

    if (viewport.width > 720) {
      await expect(page.getByRole("navigation", { name: "Main navigation", exact: true })
        .getByRole("link", { name: "Pricing", exact: true }))
        .toHaveAttribute("aria-current", "page");
    } else {
      await page.getByLabel("Open navigation", { exact: true }).click();
      const pricing = page.getByRole("navigation", { name: "Mobile navigation", exact: true })
        .getByRole("link", { name: "Pricing", exact: true });
      await expect(pricing).toHaveAttribute("href", `${base}/pricing`);
      await expect(pricing).toHaveAttribute("aria-current", "page");
      await page.getByLabel("Open navigation", { exact: true }).click();
    }
    await page.screenshot({ path: testInfo.outputPath("pricing.png") });
  });
}
