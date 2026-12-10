import type { Page } from "@playwright/test";
import { stringify } from "devalue";

// The real SSR path is covered against the local Worker. These fixture tests
// isolate browser controls by supplying synthetic SvelteKit navigation data.
export async function mockAccountData(
  page: Page,
  layout: () => Record<string, unknown>,
  account: (url: URL) => Record<string, unknown>,
) {
  await page.route(/\/(?:account|manage)\/__data\.json(?:\?|$)/, (route) => {
    const url = new URL(route.request().url());
    return route.fulfill({
      json: {
        type: "data",
        nodes: [
          {
            type: "data",
            data: JSON.parse(stringify({ layout: layout() })),
            uses: {},
          },
          {
            type: "data",
            data: JSON.parse(stringify({ pageData: account(url) })),
            uses: { url: 1 },
          },
        ],
      },
    });
  });
}

export async function navigateToAccountFixture(page: Page, path = "/account") {
  const hydrated = page.waitForResponse((response) =>
    new URL(response.url()).pathname.endsWith("/api/config"),
  );
  await page.goto("/", { waitUntil: "domcontentloaded" });
  await hydrated;
  const loaded = page.waitForResponse((response) =>
    /\/(?:account|manage)\/__data\.json$/.test(new URL(response.url()).pathname),
  );
  await page.evaluate((href) => {
    const link = document.createElement("a");
    link.href = href;
    document.querySelector("#page-content")?.append(link);
    link.click();
    link.remove();
  }, path);
  await loaded;
}
