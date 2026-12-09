import { test, expect } from "@playwright/test";
import { loginWithCorridora } from "./helpers/corridora-auth";

test("demo polling preserves the current view and expanded request nodes", async ({
  page,
}) => {
  await page.clock.install();
  const interactions = [
    {
      id: "existing-request",
      method: "POST",
      path: "/existing",
      timestamp: "2026-12-09T12:00:00Z",
      headers: {},
      query: {},
      body: '{"message":"existing"}',
    },
  ];
  let snapshots = 0;
  await page.route("**/api/ui/page?path=%2Fdemo", (route) => {
    snapshots += 1;
    return route.fulfill({
      json: {
        id: "demo-public",
        bin: {
          name: "Refresh fixture",
          responseStatus: 200,
          responseBody: "OK",
          responseHeaders: {},
        },
        interactions,
        rules: [],
        auditEvents: [],
      },
    });
  });
  await page.goto("/demo");
  await page
    .getByRole("button", { name: "Essential only", exact: true })
    .click();
  const inspector = page.locator('[data-view="Inspector"]');
  await expect(inspector.locator(".request-row")).toHaveCount(1);
  await inspector
    .getByRole("button", { name: "Bin settings", exact: true })
    .click();
  await inspector.getByRole("button", { name: "Config", exact: true }).click();
  const config = inspector.locator(".response-settings");
  await expect(config).toBeVisible();
  await config.evaluate((node) =>
    node.setAttribute("data-refresh-marker", "retained"),
  );
  const before = snapshots;
  await page.clock.runFor(5000);
  await expect.poll(() => snapshots).toBeGreaterThan(before);
  await expect(config).toBeVisible();
  await expect(config).toHaveAttribute("data-refresh-marker", "retained");

  await inspector
    .getByRole("button", { name: "← Requests", exact: true })
    .click();
  await inspector.locator(".request-row").click();
  const details = inspector.locator("#request-details-existing-request");
  await expect(details).toBeVisible();
  await details.evaluate((node) =>
    node.setAttribute("data-refresh-marker", "retained"),
  );
  interactions.unshift({ ...interactions[0], id: "new-request", path: "/new" });
  await page.clock.runFor(5000);
  await expect(inspector.locator(".request-row")).toHaveCount(2);
  await expect(details).toBeVisible();
  await expect(details).toHaveAttribute("data-refresh-marker", "retained");
});

test("live refresh and route revalidation preserve request drafts and settings", async ({
  page,
}) => {
  await loginWithCorridora(page.request, `refresh-${Date.now()}@example.test`);
  const created = await page.request.post("/api/v1/bins", {
    data: { name: "Refresh fixture", termsAccepted: true },
  });
  expect(created.status()).toBe(201);
  const id = (await created.json()).bin.binId;
  let interactions = [
    {
      id: "existing-request",
      method: "POST",
      path: "/existing",
      timestamp: "2026-12-09T12:00:00Z",
      headers: {},
      query: {},
      body: '{"message":"original"}',
    },
  ];
  await page.route(`**/api/v1/bins/${id}/interactions?limit=all`, (route) =>
    route.fulfill({ json: { interactions } }),
  );
  await page.goto(`/bin/${id}`);
  await page
    .getByRole("button", { name: "Essential only", exact: true })
    .click();
  const inspector = page.locator('[data-view="Inspector"]');
  await inspector.locator(".request-row").click();
  const details = inspector.locator("#request-details-existing-request");
  const body = details.locator(".replay-body textarea");
  await body.fill("Unsaved replay draft");
  await details.evaluate((node) =>
    node.setAttribute("data-refresh-marker", "retained"),
  );
  interactions = [
    { ...interactions[0], id: "new-request", path: "/new" },
    ...interactions,
  ];
  await inspector
    .getByRole("button", { name: "Refresh requests", exact: true })
    .click();
  await expect(inspector.locator(".request-row")).toHaveCount(2);
  await expect(details).toHaveAttribute("data-refresh-marker", "retained");
  await expect(body).toHaveValue("Unsaved replay draft");

  await inspector
    .getByRole("button", { name: "Bin settings", exact: true })
    .click();
  await inspector.getByRole("button", { name: "Config", exact: true }).click();
  const config = inspector.locator(".response-settings");
  const responseBody = config.getByLabel(/^Response body/);
  await responseBody.fill("Unsaved response draft");
  const revalidated = page.waitForResponse((response) =>
    response.url().includes("/__data.json"),
  );
  await page.evaluate(() => window.dispatchEvent(new Event("freebin:session")));
  await revalidated;
  await expect(config).toBeVisible();
  await expect(responseBody).toHaveValue("Unsaved response draft");
});
