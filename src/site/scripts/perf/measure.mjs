import { readFileSync, writeFileSync, mkdirSync, existsSync, realpathSync } from "node:fs";
import { resolve, dirname, relative, isAbsolute } from "node:path";
import { createRequire } from "node:module";
import { randomInt } from "node:crypto";
import { chromium } from "@playwright/test";
const require = createRequire(import.meta.url);

// Telescope may choose a subdirectory, but never a file outside this run.
export function readMeasurementMetrics(resultsPath, output) {
  if (typeof resultsPath !== "string" || !resultsPath) throw new Error("Missing Telescope artifact path");
  const root = realpathSync(output);
  const artifact = realpathSync(resolve(root, resultsPath));
  const metrics = realpathSync(resolve(artifact, "metrics.json"));
  for (const path of [artifact, metrics]) {
    const child = relative(root, path);
    if (child === ".." || child.startsWith("../") || child.startsWith("..\\") || isAbsolute(child)) {
      throw new Error("Telescope artifact must stay inside the measurement output directory");
    }
  }
  return { artifact, metrics: JSON.parse(readFileSync(metrics, "utf8")) };
}

export function telescopeMetrics(raw) {
  const nav = raw.navigationTiming || {};
  const last = raw.largestContentfulPaint?.at(-1);
  let max = 0,
    sum = 0,
    first = 0,
    previous = 0;
  for (const shift of (raw.layoutShifts || [])
    .filter((s) => !s.hadRecentInput)
    .sort((a, b) => a.startTime - b.startTime)) {
    if (
      sum &&
      shift.startTime - previous < 1000 &&
      shift.startTime - first < 5000
    )
      sum += shift.value;
    else {
      sum = shift.value;
      first = shift.startTime;
    }
    previous = shift.startTime;
    max = Math.max(max, sum);
  }
  return {
    LCP: last?.startTime ?? null,
    TTFB:
      nav.responseStart > 0
        ? nav.responseStart - (nav.activationStart || 0)
        : null,
    CLS: Array.isArray(raw.layoutShifts) ? max : null,
    INP: null,
  };
}

export function validateConfig(c) {
  if (
    c.browser &&
    !["chrome", "chromium", "chrome-beta", "canary", "edge"].includes(c.browser)
  )
    throw new Error(
      "This harness requires Chromium-family vitals support; use a validated adapter for other browsers",
    );
  if (
    !["hard", "soft"].includes(c.mode) ||
    !["LCP", "TTFB", "CLS", "INP"].includes(c.primary)
  )
    throw new Error("Choose mode hard|soft and one primary metric");
  if (c.mode === "soft" && c.primary === "TTFB")
    throw new Error("Soft navigations have no document TTFB");
  if (!Number.isInteger(c.runs) || c.runs < 15 || c.runs > 100)
    throw new Error("runs must be 15..100 per arm/route");
  if (
    !Array.isArray(c.routes) ||
    !c.routes.length ||
    !c.profile ||
    !c.control ||
    !c.candidate
  )
    throw new Error("Require routes, profile, control and candidate origins");
  for (const origin of [c.control, c.candidate]) {
    const url = new URL(origin);
    if (
      !["http:", "https:"].includes(url.protocol) ||
      url.username ||
      url.password ||
      url.search ||
      url.hash ||
      url.pathname !== "/"
    )
      throw new Error(
        "Arms must be HTTP(S) origins without credentials or query strings",
      );
  }
  for (const route of c.routes) {
    if (
      !route.path?.startsWith("/") ||
      route.path.startsWith("//") ||
      /[?#]/.test(route.path) ||
      !route.stratum
    )
      throw new Error(
        "Each route needs a concrete path without secrets/queries and a stratum label",
      );
    if (
      c.mode === "soft" &&
      (!route.from?.startsWith("/") ||
        route.from.startsWith("//") ||
        /[?#]/.test(route.from) ||
        !route.trigger ||
        !route.ready)
    )
      throw new Error(
        "Soft routes need from, trigger (real click selector), and ready selector",
      );
    if (c.primary === "INP" && (!route.ready || !route.interactions?.length))
      throw new Error("INP needs ready and representative real interactions");
  }
  if (
    !Number.isFinite(c.profile.cpuThrottle) ||
    c.profile.cpuThrottle < 1 ||
    !Number.isInteger(c.profile.width) ||
    !Number.isInteger(c.profile.height) ||
    c.profile.width < 100 ||
    c.profile.height < 100
  )
    throw new Error("Invalid profile");
  if (
    Object.keys(c.profile).some(
      (key) =>
        ![
          "width",
          "height",
          "cpuThrottle",
          "connectionType",
          "device",
        ].includes(key),
    )
  )
    throw new Error(
      "Unsupported profile option; do not change content or block instrumentation in benchmarks",
    );
  if (
    (c.mode === "soft" || c.primary === "INP") &&
    (c.profile.connectionType || c.profile.device)
  )
    throw new Error(
      "Soft harness currently supports viewport + CPU only; do not claim a network/device profile",
    );
  if (!Number.isFinite(c.settleMs) || c.settleMs < 1000 || c.settleMs > 30000)
    throw new Error("Choose settleMs=1000..30000");
  return c;
}

export async function journeySample(
  browser,
  url,
  route,
  config,
  cookies,
  output,
) {
  const records = [];
  const context = await browser.newContext({
    viewport: { width: config.profile.width, height: config.profile.height },
    recordHar: { path: `${output}.har` },
  });
  if (cookies.length) await context.addCookies(cookies);
  const page = await context.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.exposeBinding("__freebinVital", (_, metric) =>
    records.push(metric),
  );
  const bundle = readFileSync(
    resolve(dirname(require.resolve("web-vitals")), "web-vitals.iife.js"),
    "utf8",
  );
  await page.addInitScript({
    content:
      bundle +
      `
    for (const name of ["LCP", "CLS", "INP", "TTFB"]) webVitals["on" + name](metric => {
      void window.__freebinVital({ name: metric.name, value: metric.value,
        navigationType: metric.navigationType, navigationURL: metric.navigationURL,
        navigationId: metric.navigationId, id: metric.id });
    }, { reportSoftNavs: ${config.mode === "soft"}, reportAllChanges: true });
  `,
  });
  const client = await context.newCDPSession(page);
  await client.send("Emulation.setCPUThrottlingRate", {
    rate: config.profile.cpuThrottle,
  });
  try {
    const response = await page.goto(
      new URL(config.mode === "soft" ? route.from : route.path, url).href,
    );
    if (!response?.ok()) throw new Error("Initial page did not succeed");
    const supported = await page.evaluate(
      () =>
        PerformanceObserver.supportedEntryTypes.includes("soft-navigation") &&
        typeof globalThis.PerformanceSoftNavigation?.prototype
          ?.getLargestInteractionContentfulPaint === "function",
    );
    if (config.mode === "soft" && !supported)
      throw new Error(
        "Browser lacks the Soft Navigation API required by web-vitals 6.2.3",
      );
    await page.waitForTimeout(config.settleMs);
    const timeOrigin = await page.evaluate(() => performance.timeOrigin);
    if (config.mode === "soft") {
      await page.locator(route.trigger).click();
      await page.waitForURL((u) => u.pathname === route.path);
    }
    await page.locator(route.ready).waitFor({ state: "visible" });
    if ((await page.evaluate(() => performance.timeOrigin)) !== timeOrigin)
      throw new Error("Journey performed a hard navigation");
    await page.waitForTimeout(config.settleMs);
    for (const step of route.interactions || []) {
      if (step.action === "click") await page.locator(step.selector).click();
      else if (step.action === "fill")
        await page.locator(step.selector).fill(step.value);
      else throw new Error("Interaction action must be click|fill");
      if (step.ready)
        await page.locator(step.ready).waitFor({ state: "visible" });
    }
    await page.waitForTimeout(config.settleMs);
    await page.screenshot({ path: `${output}.png` });
    // Real document exit finalizes vitals; never dispatch fake visibility events.
    await page.goto("about:blank");
    const scoped = records.filter(
      (r) =>
        (config.mode === "soft"
          ? r.navigationType === "soft-navigation"
          : r.navigationType === "navigate") &&
        new URL(r.navigationURL).pathname === route.path,
    );
    const navigationIds = new Set(scoped.map((r) => r.navigationId));
    if (navigationIds.size !== 1)
      throw new Error("Require exactly one measured navigation to the target");
    const metrics = Object.fromEntries(
      ["LCP", "CLS", "INP", "TTFB"].map((name) => [
        name,
        scoped.filter((r) => r.name === name).at(-1)?.value ?? null,
      ]),
    );
    if (config.mode === "soft") metrics.TTFB = null;
    if (metrics[config.primary] === null)
      throw new Error(
        `No route-scoped ${config.primary}; do not substitute a proxy`,
      );
    return { metrics, errors, records: scoped };
  } finally {
    await context.close();
  }
}

export async function measure(config, output) {
  validateConfig(config);
  // The profiler is optional; importing validation helpers must not load it.
  const { launchTest } = await import("@cloudflare/telescope");
  output = resolve(output);
  // Resolve operator-supplied fixture files before switching the working directory.
  const cookies = process.env.FREEBIN_PERF_COOKIES
    ? JSON.parse(readFileSync(resolve(process.env.FREEBIN_PERF_COOKIES), "utf8"))
    : [];
  if (existsSync(output))
    throw new Error("Output directory already exists; keep each run immutable");
  mkdirSync(output, { recursive: true });
  const original = process.cwd();
  // Telescope has no output-directory option in 1.2.1; it writes cwd/results.
  process.chdir(output);
  const report = {
    source: "lab",
    primary: config.primary,
    mode: config.mode,
    alpha: config.alpha ?? 0.05 / 6,
    ...(config.primaryStrata ? { primaryStrata: config.primaryStrata } : {}),
    allowUnavailableINP: config.allowUnavailableINP === true,
    startedAt: new Date().toISOString(),
    config,
    telescopeVersion: "1.2.1",
    vitalsVersion: "6.2.3",
    control: [],
    candidate: [],
    diagnostics: [],
  };
  let browser;
  try {
    const journey = config.mode === "soft" || config.primary === "INP";
    const channel =
      { edge: "msedge", canary: "chrome-canary" }[config.browser] ||
      config.browser ||
      "chrome";
    browser = await chromium.launch({ channel });
    report.browserVersion = browser.version();
    if (!journey) {
      await browser.close();
      browser = undefined;
    }
    for (const route of config.routes) {
      for (let i = 0; i < config.runs; i++) {
        const order = randomInt(2)
          ? ["candidate", "control"]
          : ["control", "candidate"];
        for (const arm of order) {
          const url = new URL(route.path, config[arm]).href;
          const row = {
            mode: config.mode,
            stratum: route.stratum,
            route: route.path,
            replicate: i,
            arm,
            measuredAt: new Date().toISOString(),
          };
          if (!journey || i === 0) {
            const result = await launchTest({
              url,
              browser: config.browser || "chrome",
              ...config.profile,
              cookies,
              timeout: config.timeoutMs || 30000,
            });
            if (!result.success)
              throw new Error(`Telescope failed: ${result.error}`);
            const { metrics: raw, artifact } = readMeasurementMetrics(result.resultsPath, output);
            const status = raw.navigationTiming?.responseStatus;
            if (status !== undefined && (status < 200 || status >= 300))
              throw new Error(
                `Telescope loaded HTTP ${status}; invalid route sample`,
              );
            if (!journey) {
              row.metrics = telescopeMetrics(raw);
              row.artifact = artifact;
              if (row.metrics[config.primary] === null)
                throw new Error("Telescope did not report the primary metric");
            } else
              report.diagnostics.push({
                arm,
                route: route.path,
                artifact,
                purpose:
                  "Hard-load diagnostic; excluded from journey comparison",
              });
          }
          if (journey)
            Object.assign(
              row,
              await journeySample(
                browser,
                config[arm],
                route,
                config,
                cookies,
                resolve(output, `${arm}-${report[arm].length}`),
              ),
            );
          report[arm].push(row);
          writeFileSync(
            resolve(output, "samples.json"),
            JSON.stringify(report, null, 2) + "\n",
          );
          console.log(`${arm} ${route.path} ${i + 1}/${config.runs}`);
        }
      }
    }
    report.completedAt = new Date().toISOString();
    writeFileSync(
      resolve(output, "samples.json"),
      JSON.stringify(report, null, 2) + "\n",
    );
    return report;
  } catch (error) {
    report.failure = error.message;
    writeFileSync(
      resolve(output, "samples.json"),
      JSON.stringify(report, null, 2) + "\n",
    );
    throw error;
  } finally {
    await browser?.close();
    process.chdir(original);
  }
}

if (process.argv[1] === import.meta.filename) {
  if (!process.argv[2] || !process.argv[3])
    throw new Error(
      "Usage: npm run perf:measure -- config.json output-directory",
    );
  await measure(
    JSON.parse(readFileSync(process.argv[2], "utf8")),
    resolve(process.argv[3]),
  );
}
