import { defineConfig } from "@playwright/test";
export default defineConfig({
  testDir: "./e2e",
  workers: 1,
  timeout: 30000,
  use: {
    baseURL: process.env.FREEBIN_TEST_URL || "http://localhost:8788",
    trace: "retain-on-failure",
  },
  reporter: [["list"], ["html", { open: "never" }]],
  webServer: process.env.FREEBIN_TEST_URL
    ? undefined
    : [
        {
          command: "node scripts/e2e/corridora-auth.mjs",
          url: "http://127.0.0.1:8790/__health",
          reuseExistingServer: false,
          timeout: 10000,
        },
        {
          command: "node scripts/e2e/start-freebin.mjs",
          url: "http://localhost:8788/api/config",
          reuseExistingServer: false,
          timeout: 60000,
        },
      ],
});
