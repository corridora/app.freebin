import { test, expect } from "@playwright/test";

test("workspace selection scopes bins and keys, and a bin move requires review and confirmation", async ({
  page,
}) => {
  const admin = {
    id: "00000000-0000-4000-8000-000000000001",
    name: "Operations",
    role: "tenant_admin",
  };
  const member = {
    id: "00000000-0000-4000-8000-000000000002",
    name: "Partners",
    role: "member",
  };
  const user = {
    id: "fixture-freebin-user",
    email: "owner@example.test",
    storageUsedBytes: 0,
    storageLimitBytes: 1024 * 1024,
  };
  const personalBin = {
    binId: "personalbin",
    name: "My personal bin",
    isOwner: 1,
    ownerEmail: user.email,
    interactionCount: 3,
  };
  const partnerBin = {
    ...personalBin,
    binId: "partnerbin",
    name: "Partner bin",
    isOwner: 0,
  };
  const organizationBin = {
    ...personalBin,
    binId: "orgbin",
    name: "Operations bin",
  };
  const key = {
    id: "key-id",
    name: "Worker capture",
    prefix: "fb_fixture",
    createdAt: "2026-12-01T14:15:00Z",
  };
  const reviewVersion = "a".repeat(64);
  let moved = false;
  let createdKey = false;
  const commands: unknown[] = [];
  function workspace(organizationId: string | null) {
    const bins =
      organizationId === admin.id
        ? [organizationBin, ...(moved ? [personalBin] : [])]
        : organizationId === member.id
          ? [partnerBin]
          : moved
            ? []
            : [personalBin];
    return {
      user,
      organizationId,
      organizations: [admin, member],
      canManage: organizationId !== member.id,
      bins,
      apiKeys: organizationId === admin.id && createdKey ? [key] : [],
      siteOrigin: "http://localhost",
    };
  }
  await page.route("**/api/ui/layout", (route) =>
    route.fulfill({ json: { headerUser: user, headerBins: [] } }),
  );
  await page.route("**/api/ui/page?path=*", (route) => {
    const url = new URL(route.request().url());
    const current = new URL(
      url.searchParams.get("path") ?? "/account",
      url.origin,
    );
    return route.fulfill({
      json: workspace(current.searchParams.get("organizationId")),
    });
  });
  await page.route("**/api/me?organizationId=*", (route) =>
    route.fulfill({
      json: workspace(
        new URL(route.request().url()).searchParams.get("organizationId"),
      ),
    }),
  );
  await page.route("**/api/account/token", (route) => {
    commands.push(route.request().postDataJSON());
    createdKey = true;
    return route.fulfill({
      status: 201,
      json: { token: "fixture-organization-capture-key" },
    });
  });
  await page.route("**/api/v1/bins/personalbin/move*", (route) => {
    const request = route.request();
    if (request.method() === "GET")
      return route.fulfill({
        json: {
          review: {
            binId: personalBin.binId,
            organizationId: new URL(request.url()).searchParams.get(
              "organizationId",
            ),
            version: reviewVersion,
            collaboratorCount: 2,
            captureCount: 3,
            replayCount: 1,
            ruleCount: 1,
            forwardingEnabled: true,
            publicSharingEnabled: true,
          },
        },
      });
    commands.push(request.postDataJSON());
    moved = true;
    return route.fulfill({ json: { ok: true } });
  });

  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/account");
  const chooser = page.getByRole("combobox", {
    name: "Workspace",
    exact: true,
  });
  await expect(chooser).toHaveValue("");
  await expect(
    page.getByRole("link", { name: /My personal bin/ }),
  ).toBeVisible();
  await chooser.selectOption(member.id);
  await expect(chooser).toHaveValue(member.id);
  await expect(page.getByRole("link", { name: /Partner bin/ })).toBeVisible();
  await expect(page.getByRole("link", { name: /My personal bin/ })).toHaveCount(
    0,
  );
  const binsPanel = page.getByRole("region", { name: /^Bins\b/ });
  const keysPanel = page.getByRole("region", { name: /^Keys\b/ });
  await expect(
    binsPanel.getByRole("table", { name: "Bins", exact: true }),
  ).toBeVisible();
  await expect(
    keysPanel.getByRole("table", { name: "Keys", exact: true }),
  ).toBeVisible();
  await expect(
    binsPanel.getByLabel("Bin name", { exact: true }),
  ).toBeDisabled();
  await expect(
    keysPanel.getByLabel("Key name", { exact: true }),
  ).toBeDisabled();
  await expect(
    binsPanel.getByRole("button", { name: "Add", exact: true }),
  ).toBeDisabled();
  await expect(
    keysPanel.getByRole("button", { name: "Add", exact: true }),
  ).toBeDisabled();
  await chooser.selectOption(admin.id);
  await expect(chooser).toHaveValue(admin.id);
  await keysPanel.getByLabel("Key name", { exact: true }).fill(key.name);
  await keysPanel.getByRole("button", { name: "Add", exact: true }).click();
  await expect(
    page.getByText("fixture-organization-capture-key", { exact: true }),
  ).toBeVisible();
  expect(commands).toEqual([{ name: key.name, organizationId: admin.id }]);
  await chooser.selectOption("");
  await expect(
    page.getByText("fixture-organization-capture-key", { exact: true }),
  ).toHaveCount(0);
  await page.getByRole("button", { name: "Move to organization" }).click();
  const destination = page.getByRole("combobox", {
    name: "Destination organization",
  });
  await expect(
    destination.getByRole("option", { name: member.name }),
  ).toHaveCount(0);
  await destination.selectOption(admin.id);
  await page.getByRole("button", { name: "Review move" }).click();
  await expect(
    page.getByText("2 grants removed", { exact: true }),
  ).toBeVisible();
  await expect(
    page.getByText("Existing links revoked", { exact: true }),
  ).toBeVisible();
  const moveButton = page.getByRole("button", {
    name: "Move bin",
    exact: true,
  });
  await expect(moveButton).toBeDisabled();
  expect(commands).toHaveLength(1);
  await page.getByRole("checkbox", { name: /I confirm the move/ }).check();
  await moveButton.click();
  await expect(chooser).toHaveValue(admin.id);
  await expect(
    page.getByRole("link", { name: /My personal bin/ }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Share", exact: true }),
  ).toHaveCount(0);
  expect(commands).toEqual([
    { name: key.name, organizationId: admin.id },
    { organizationId: admin.id, version: reviewVersion },
  ]);
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
});

test("organization inspectors keep member reads and remove public sharing for all roles", async ({
  page,
}) => {
  await page.route("**/api/ui/layout", (route) =>
    route.fulfill({ json: { headerBins: [] } }),
  );
  await page.route("**/api/ui/page?path=*", (route) => {
    const id = new URL(route.request().url()).searchParams
      .get("path")!
      .split("/")
      .pop();
    return route.fulfill({ json: { id } });
  });
  await page.route("**/api/v1/bins/orginspect*/**", (route) => {
    const { pathname } = new URL(route.request().url());
    if (pathname.endsWith("/interactions"))
      return route.fulfill({
        json: {
          interactions: [
            {
              id: "captured",
              method: "POST",
              path: "/checkout",
              timestamp: "2026-12-01T14:15:00Z",
              headers: {},
              query: {},
              body: "fixture",
              publicShareToken: "fixture-revoked-share",
            },
          ],
        },
      });
    if (pathname.endsWith("/stream"))
      return route.fulfill({
        contentType: "text/event-stream",
        body: ": ready\n\n",
      });
    return route.fulfill({ json: { rules: [], attempts: [] } });
  });
  await page.route("**/api/v1/bins/orginspect*", (route) => {
    const { pathname } = new URL(route.request().url());
    return route.fulfill({
      json: {
        bin: {
          name: "Organization fixture",
          organizationId: "fixture-organization",
          canManage: pathname.endsWith("admin"),
          responseStatus: 200,
          responseBody: "{}",
          responseContentType: "application/json",
          responseHeaders: {},
        },
      },
    });
  });

  for (const role of ["member", "admin"]) {
    await page.goto(`/bin/orginspect${role}`);
    await expect(page).toHaveTitle(/Organization fixture/);
    if (role === "member")
      await page
        .getByRole("button", { name: "Essential only", exact: true })
        .click();
    await expect(
      page.getByRole("button", { name: "Share bin", exact: true }),
    ).toHaveCount(0);
    await page.getByRole("button", { name: /POST \/checkout/ }).click();
    await expect(
      page
        .locator('[data-view="RequestBody"]')
        .getByText("fixture", { exact: true }),
    ).toBeVisible();
    await expect(
      page.getByRole("button", { name: /^(?:Share|Unshare) request$/ }),
    ).toHaveCount(0);
    await expect(
      page.getByRole("link", { name: /fixture-revoked-share/ }),
    ).toHaveCount(0);
    await expect(
      page.getByRole("button", { name: "Export request", exact: true }),
    ).toBeEnabled();
    const remove = page.getByRole("button", {
      name: "Delete request",
      exact: true,
    });
    if (role === "member") await expect(remove).toBeDisabled();
    else await expect(remove).toBeEnabled();
  }
});
