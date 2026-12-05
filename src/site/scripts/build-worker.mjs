import { execFileSync, spawnSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { projectRoot, deploymentSettings } from "./cloudflare-config.mjs";

const build = spawnSync(
  resolve(projectRoot, "node_modules/.bin/vite"),
  ["build"],
  {
    cwd: projectRoot,
    stdio: "inherit",
  },
);
if (build.error) throw build.error;
if (build.status !== 0) process.exit(build.status ?? 1);

const output = resolve(projectRoot, ".svelte-kit/cloudflare/worker");
const configFile = resolve(output, "wrangler.json");
const config = JSON.parse(readFileSync(configFile, "utf8"));
let commit = process.env.FREEBIN_GIT_COMMIT || process.env.GITHUB_SHA || "";
if (!commit) {
  try {
    commit = execFileSync("git", ["rev-parse", "HEAD"], {
      cwd: projectRoot,
      encoding: "utf8",
      stdio: ["ignore", "pipe", "ignore"],
    }).trim();
  } catch {
    /* Build exports can omit Git metadata. */
  }
}
const base =
  process.env.FREEBIN_BASE_PATH ?? deploymentSettings().FREEBIN_BASE_PATH ?? "";
writeFileSync(
  resolve(output, "edge.js"),
  `import renderer from './index.js';
import { createFreebinWorker } from '../../../worker.js';
import { pageContext } from '../../../server/page-context.ts';
export default createFreebinWorker((request, env, ctx, readers) => {
  Object.defineProperty(request, pageContext, { value: readers });
  return renderer.fetch(request, env, ctx);
});
`,
);
config.main = "edge.js";
// The adapter emits standalone ESM with bundling disabled. Freebin's edge
// entry also imports the API/OAuth source and needs Wrangler to bundle it.
config.no_bundle = false;
config.rules = (config.rules ?? []).filter((rule) => rule.type !== "ESModule");
config.define = {
  ...config.define,
  "process.env.FREEBIN_BASE_PATH": JSON.stringify(base),
  "process.env.FREEBIN_GIT_COMMIT": JSON.stringify(
    /^[0-9a-f]{40}$/i.test(commit) ? commit : "",
  ),
};
for (const binding of config.d1_databases ?? [])
  binding.migrations_dir = resolve(projectRoot, "migrations");
writeFileSync(configFile, JSON.stringify(config, null, 2) + "\n");
