import { test, expect } from "@playwright/test";

const base = process.env.FREEBIN_TEST_MOUNT || "";
const productLinks = ["Home", "Pricing", "Features", "Terms and Conditions", "Docs"];

for (const viewport of [{ width: 1280, height: 900 }, { width: 390, height: 844 }]) {
  test(`shared product footer at ${viewport.width}px`, async ({ page }, testInfo) => {
    await page.setViewportSize(viewport);
    await page.goto(`${base}/pricing`);
    await expect(page.getByRole("heading", { name: "Free", exact: true })).toBeVisible();
    const consent = page.getByRole("button", { name: "Essential only", exact: true });
    if (await consent.count()) await consent.click();

    const footer = page.locator("footer");
    expect(await footer.getByRole("navigation").evaluateAll(nodes => nodes.map(node => node.getAttribute("aria-label")))).toEqual(["CBT", "Freebin", "Corridora", "Company"]);
    for (const product of ["CBT", "Freebin"]) {
      await expect(footer.getByRole("navigation", { name: product, exact: true }).getByRole("link")).toHaveText(productLinks);
    }
    for (const product of ["CBT", "Freebin"]) {
      await expect(footer.getByRole("navigation", { name: product, exact: true }).getByRole("link", { name: "Terms and Conditions", exact: true })).toHaveAttribute("href", "https://corridora.ai/terms");
    }
    const freebin = footer.getByRole("navigation", { name: "Freebin", exact: true });
    for (const [label, path] of [["Home", "/"], ["Pricing", "/pricing"], ["Features", "/#capabilities"], ["Docs", "/docs"]]) {
      await expect(freebin.getByRole("link", { name: label, exact: true })).toHaveAttribute("href", `${base}${path}`);
    }
    await expect(footer.getByRole("navigation", { name: "Corridora", exact: true }).getByRole("link")).toHaveText(["Home"]);
    const company = footer.getByRole("navigation", { name: "Company", exact: true });
    await expect(company.getByRole("link")).toHaveText(["Blog", "Contact us", "Privacy Policy"]);
    await expect(company.getByRole("link", { name: "Contact us", exact: true })).toHaveAttribute("href", "https://corridora.ai/contact");
    await expect(company.getByRole("link", { name: "Privacy Policy", exact: true })).toHaveAttribute("href", "https://corridora.ai/privacy");
    if (viewport.width > 980) {
      const top = await footer.getByRole("navigation").evaluateAll(nodes => nodes.map(node => node.getBoundingClientRect().y));
      expect(Math.max(...top) - Math.min(...top)).toBeLessThan(2);
    }
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    await footer.screenshot({ path: testInfo.outputPath("footer.png") });
  });
}

test("legacy terms URLs permanently redirect to the shared corporate policy", async ({ request }) => {
  for (const method of ["GET", "HEAD"]) {
    for (const path of ["/terms", "/terms/"]) {
      const response = await request.fetch(`${base}${path}?source=legacy`, { method, maxRedirects: 0 });
      expect(response.status()).toBe(308);
      expect(response.headers().location).toBe("https://corridora.ai/terms");
    }
  }
  const response = await request.post(`${base}/terms`, { maxRedirects: 0 });
  expect(response.status()).toBe(405);
});
