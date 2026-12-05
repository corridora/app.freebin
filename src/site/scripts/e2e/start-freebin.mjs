import { spawn, spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const projectRoot = fileURLToPath(new URL("../../", import.meta.url));
const persistence = fileURLToPath(
  new URL("../../.wrangler/e2e-state", import.meta.url),
);
// The existing seeder applies every local migration before provisioning demo traffic.
const migration = spawnSync(
  process.execPath,
  ["scripts/create-demo-bin.mjs", "--local", "--persist-to", persistence],
  {
    cwd: projectRoot,
    stdio: "inherit",
  },
);
if (migration.error) throw migration.error;
if (migration.status !== 0) process.exit(migration.status ?? 1);
const provider = process.env.CORRIDORA_TEST_URL || "http://127.0.0.1:8790";
const server = spawn(
  fileURLToPath(new URL("../../node_modules/.bin/wrangler", import.meta.url)),
  [
    "dev",
    "--config",
    ".svelte-kit/cloudflare/worker/wrangler.json",
    "--port",
    "8788",
    "--persist-to",
    persistence,
    "--var",
    `CORRIDORA_API_URL:${provider}`,
    "--var",
    `CORRIDORA_DASHBOARD_URL:${provider}`,
    "--var",
    "OTEL_EXPORTER_OTLP_ENDPOINT:",
    "--var",
    "OTEL_SERVER_KEY:",
    "--var",
    "OTEL_EXPORTER_OTLP_HEADERS:",
    "--var",
    "RUM_SCRIPT_URL:",
    "--var",
    "RUM_SCRIPT_TAG:",
  ],
  {
    cwd: projectRoot,
    stdio: "inherit",
  },
);
for (const signal of ["SIGINT", "SIGTERM"])
  process.on(signal, () => server.kill(signal));
server.on("error", (error) => {
  console.error(error.message);
  process.exitCode = 1;
});
server.on("exit", (code) => {
  process.exitCode = code || 0;
});
