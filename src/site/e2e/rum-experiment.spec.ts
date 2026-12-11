import { test, expect, type Page } from "@playwright/test";
import { loginWithCorridora } from "./helpers/corridora-auth";

const agentSource = `
window.__rumCalls = [];
window.__rumDecisions = [];
window.__rumTag = { endpoint: document.currentScript.dataset.endpoint,
  consent: document.currentScript.dataset.consent,
  service: document.currentScript.dataset.service, version: document.currentScript.dataset.version };
const agent = { async setConsent(value) { window.__rumDecisions.push(value); window.__rumChoice = value; } };
window.CorridoraRum = {
  consentVersion: 2,
  init(config) { window.__rumCalls.push(config); return agent; },
  setConsent: agent.setConsent,
  getConsent() { return window.__rumChoice || "pending"; }
};
if (document.currentScript.dataset.endpoint) window.CorridoraRum.init({ accidentalAutoInit: true });
`;

async function configure(page: Page, extra: Record<string, unknown> = {}) {
  await page.route("**/api/config", (route) =>
    route.fulfill({
      json: {
        rumScriptUrl: "/__test-rum.js?ckid=fixture-key",
        rumAppName: "freebin-web",
        appVersion: "candidate-build",
        deploymentEnvironment: "test",
        ...extra,
      },
    }),
  );
  await page.route("https://ingest.corridora.ai/**", (route) =>
    route.fulfill({ status: 200, body: "{}" }),
  );
}

async function openAccount(page: Page) {
  await loginWithCorridora(page.request, `privacy-${Date.now()}@example.test`);
  await page
    .locator("header.marketing-header")
    .getByRole("link", { name: "Log in", exact: true })
    .click();
  await expect(
    page.getByRole("region", { name: "Privacy preferences", exact: true }),
  ).toBeVisible();
}

test("experiment RUM waits for consent and initializes once across soft navigation", async ({
  page,
}, testInfo) => {
  await configure(page, {
    experiment: {
      id: "lcp-one",
      arm: "candidate",
      unit: "00000000-0000-4000-8000-000000000000",
    },
  });
  let scripts = 0;
  await page.route("**/__test-rum.js**", (route) => {
    scripts++;
    return route.fulfill({ contentType: "text/javascript", body: agentSource });
  });
  await page.goto("/");
  await expect(page.getByTestId("privacy-preferences")).toBeVisible();
  await page.screenshot({
    path: testInfo.outputPath("privacy-preferences-desktop.png"),
  });
  expect(scripts).toBe(0);
  await page
    .getByRole("button", { name: "Allow analytics", exact: true })
    .click();
  await expect
    .poll(() => page.evaluate(() => (window as any).__rumCalls?.length))
    .toBe(1);
  const calls = await page.evaluate(() => (window as any).__rumCalls);
  await expect(
    page.locator("head > script[data-freebin-rum][async]"),
  ).toHaveCount(1);
  const preference = (await page.context().cookies()).find(
    (cookie) => cookie.name === "freebin-analytics-consent",
  );
  expect(JSON.parse(decodeURIComponent(preference!.value)).analytics).toBe(
    "granted",
  );
  expect(calls[0].consent).toBe("pending");
  expect(calls[0].resourceAttributes).toMatchObject({
    "service.namespace": "freebin",
    "service.version": "candidate-build",
    "experiment.id": "lcp-one",
    "experiment.arm": "candidate",
    "experiment.unit": "00000000-0000-4000-8000-000000000000",
  });
  await expect
    .poll(() => page.evaluate(() => window.CorridoraRum?.getConsent()))
    .toBe("granted");
  await page
    .getByRole("navigation", { name: "Main navigation" })
    .getByRole("link", { name: "Docs", exact: true })
    .click();
  await expect(page.locator('[data-view="Docs"]')).toBeVisible();
  expect(await page.evaluate(() => (window as any).__rumCalls.length)).toBe(1);
  await expect(
    page.getByRole("button", { name: "Privacy preferences", exact: true }),
  ).toHaveCount(0);
  await expect(
    page
      .locator("footer")
      .getByRole("button", { name: "Privacy preferences", exact: true }),
  ).toHaveCount(0);
  await openAccount(page);
  await page
    .getByRole("button", { name: "Revoke analytics consent", exact: true })
    .click();
  await expect
    .poll(() => page.evaluate(() => window.CorridoraRum?.getConsent()))
    .toBe("denied");
  const rejection = (await page.context().cookies()).find(
    (cookie) => cookie.name === "freebin-analytics-consent",
  );
  expect(JSON.parse(decodeURIComponent(rejection!.value)).analytics).toBe(
    "denied",
  );
  await expect(page.getByTestId("privacy-preferences")).toHaveCount(0);
  await expect(
    page.getByRole("button", { name: "Revoke analytics consent", exact: true }),
  ).toBeDisabled();
  await page
    .getByRole("button", { name: "Privacy preferences", exact: true })
    .click();
  await expect(page.getByTestId("privacy-preferences")).toContainText(
    "Analytics: off",
  );
  await page.getByRole("button", { name: "Close", exact: true }).click();
  await expect(
    page.getByRole("button", { name: "Privacy preferences", exact: true }),
  ).toBeFocused();
  await page.reload();
  await expect(
    page.getByRole("button", { name: "Privacy preferences", exact: true }),
  ).toBeVisible();
  expect(scripts, "a persisted rejection must not download RUM on reload").toBe(
    1,
  );
});

test("ordinary RUM uses pending initialization and preserves deployment metadata", async ({
  page,
}, testInfo) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await configure(page, { rumConsent: "granted", experiment: null });
  await page.route("**/__test-rum.js**", (route) =>
    route.fulfill({ contentType: "text/javascript", body: agentSource }),
  );
  await page.goto("/");
  await expect(page.getByTestId("privacy-preferences")).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Allow analytics", exact: true }),
  ).toBeInViewport();
  await page.screenshot({
    path: testInfo.outputPath("privacy-preferences-mobile.png"),
  });
  expect(await page.locator("script[data-freebin-rum]").count()).toBe(0);
  await page
    .getByRole("button", { name: "Allow analytics", exact: true })
    .click();
  await expect
    .poll(() => page.evaluate(() => (window as any).__rumTag))
    .toEqual({
      endpoint: undefined,
      consent: "pending",
      service: "freebin-web",
      version: "candidate-build",
    });
  expect(
    await page.evaluate(() => (window as any).__rumCalls[0].endpoint),
  ).toBe("https://ingest.corridora.ai");
});

test("withdrawal while the script loads cannot grant or send a DOM metric", async ({
  page,
}) => {
  await configure(page);
  let fulfill: (() => Promise<void>) | undefined;
  await page.route("**/__test-rum.js**", async (route) => {
    await new Promise<void>((resolve) => {
      fulfill = async () => {
        await route.fulfill({
          contentType: "text/javascript",
          body: agentSource,
        });
        resolve();
      };
    });
  });
  const metrics: string[] = [];
  page.on("request", (request) => {
    if (request.url().includes("/v1/metrics")) metrics.push(request.url());
  });
  await page.goto("/");
  await page
    .getByRole("button", { name: "Allow analytics", exact: true })
    .click();
  await expect.poll(() => Boolean(fulfill)).toBe(true);
  await openAccount(page);
  await page
    .getByRole("button", { name: "Revoke analytics consent", exact: true })
    .click();
  await fulfill!();
  await expect
    .poll(() => page.evaluate(() => (window as any).__rumCalls?.length))
    .toBe(0);
  expect(metrics).toEqual([]);
});

test("preferences synchronize rejection across tabs and invalid choices stay pending", async ({
  page,
  context,
}) => {
  await configure(page);
  await page.route("**/__test-rum.js**", (route) =>
    route.fulfill({ contentType: "text/javascript", body: agentSource }),
  );
  await page.goto("/");
  await page
    .getByRole("button", { name: "Allow analytics", exact: true })
    .click();
  await expect
    .poll(() => page.evaluate(() => window.CorridoraRum?.getConsent()))
    .toBe("granted");
  const second = await context.newPage();
  await configure(second);
  await second.route("**/__test-rum.js**", (route) =>
    route.fulfill({ contentType: "text/javascript", body: agentSource }),
  );
  await loginWithCorridora(
    second.request,
    `privacy-tabs-${Date.now()}@example.test`,
  );
  await second.goto("/account");
  await second
    .getByRole("button", { name: "Revoke analytics consent", exact: true })
    .click();
  await expect
    .poll(() => page.evaluate(() => window.CorridoraRum?.getConsent()))
    .toBe("denied");
  await second.evaluate(() =>
    localStorage.setItem(
      "freebin.analytics-consent.v1",
      JSON.stringify({
        policyVersion: 0,
        analytics: "granted",
        savedAt: Date.now(),
        expiresAt: Date.now() + 1000,
      }),
    ),
  );
  await expect
    .poll(() => page.evaluate(() => window.CorridoraRum?.getConsent()))
    .toBe("pending");
  await expect(page.getByTestId("privacy-preferences")).toBeVisible();
  await second.close();
});

test("an older RUM bundle cannot grant analytics without live consent enforcement", async ({
  page,
}) => {
  await configure(page);
  await page.route("**/__test-rum.js**", (route) =>
    route.fulfill({
      contentType: "text/javascript",
      body: agentSource.replace("consentVersion: 2", "consentVersion: 1"),
    }),
  );
  await page.goto("/");
  await page
    .getByRole("button", { name: "Allow analytics", exact: true })
    .click();
  await expect
    .poll(() => page.evaluate(() => (window as any).__rumCalls?.length))
    .toBe(0);
  expect(await page.evaluate(() => (window as any).__rumDecisions)).toEqual([]);
});

test("withdrawal clears a granted routing preference even when browser persistence fails", async ({
  page,
}) => {
  await configure(page);
  await page.route("**/__test-rum.js**", (route) =>
    route.fulfill({ contentType: "text/javascript", body: agentSource }),
  );
  let cleanupRequests = 0;
  page.on("request", (request) => {
    if (request.url().endsWith("/api/config")) cleanupRequests++;
  });
  await page.goto("/");
  await page
    .getByRole("button", { name: "Allow analytics", exact: true })
    .click();
  await expect
    .poll(() => page.evaluate(() => window.CorridoraRum?.getConsent()))
    .toBe("granted");
  await openAccount(page);
  const before = cleanupRequests;
  await page.evaluate(() => {
    Storage.prototype.setItem = () => {
      throw new Error("blocked");
    };
  });
  await page
    .getByRole("button", { name: "Revoke analytics consent", exact: true })
    .click();
  await expect(page.getByRole("alert")).toContainText("Analytics remains off");
  await expect
    .poll(() => page.evaluate(() => window.CorridoraRum?.getConsent()))
    .not.toBe("granted");
  expect(
    (await page.context().cookies()).find(
      (cookie) => cookie.name === "freebin-analytics-consent",
    ),
  ).toBeUndefined();
  await expect.poll(() => cleanupRequests).toBe(before + 1);
});
