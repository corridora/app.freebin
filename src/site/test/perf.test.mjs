import assert from "node:assert/strict";
import { test } from "node:test";
import { analyze, compareMetric } from "../scripts/perf/statistics.mjs";
import { trafficRoutes } from "../scripts/perf/routes.mjs";
import { telescopeMetrics, validateConfig } from "../scripts/perf/measure.mjs";

function rows(lcp, count = 30, prefix = "a", overrides = {}) {
  return Array.from({ length: count }, (_, i) => ({
    mode: "hard",
    stratum: "/demo|mobile",
    unit: `${prefix}${i}`,
    metrics: {
      LCP: lcp + (i % 3),
      TTFB: 600,
      CLS: 0.03,
      INP: 100,
      ...overrides,
    },
  }));
}

test("a reproducible material improvement passes, tiny gains and noisy overlap do not", () => {
  assert.equal(compareMetric(rows(3000), rows(2400), "LCP").status, "improved");
  assert.equal(
    compareMetric(rows(3000), rows(2990), "LCP").status,
    "inconclusive",
  );
  const noisy = rows(3000).map((r, i) => ({
    ...r,
    metrics: { ...r.metrics, LCP: i % 2 ? 1000 : 6000 },
  }));
  assert.equal(compareMetric(noisy, noisy, "LCP").status, "inconclusive");
  assert.equal(
    compareMetric(rows(3000), rows(2400), "LCP", { noiseFloor: 700 }).status,
    "inconclusive",
  );
});

test("field analysis counts visitors rather than repeated navigations", () => {
  const repeated = rows(3000).map((r) => ({ ...r, unit: "one-visitor" }));
  const report = compareMetric(repeated, rows(2400, 30, "b"), "LCP", {
    field: true,
    minUnits: 15,
  });
  assert.equal(report.status, "insufficient");
  assert.equal(report.controlUnits, 1);
  assert.throws(
    () =>
      analyze({
        source: "field",
        mode: "hard",
        primary: "LCP",
        control: rows(3000),
        candidate: rows(2400),
      }),
    /Mixed-arm/,
  );
});

test("a faster LCP cannot hide a CLS regression or a harmed route", () => {
  const base = {
    source: "lab",
    mode: "hard",
    primary: "LCP",
    control: rows(3000),
    candidate: rows(2400),
  };
  assert.equal(analyze(base).decision, "eligible");
  assert.equal(
    analyze({ ...base, candidate: rows(2400, 30, "b", { CLS: 0.2 }) }).decision,
    "hold",
  );
  const other = (samples) =>
    samples.map((r) => ({ ...r, stratum: "/docs|mobile" }));
  assert.equal(
    analyze({
      ...base,
      control: [...base.control, ...other(rows(2000))],
      candidate: [...base.candidate, ...other(rows(3000))],
    }).decision,
    "hold",
  );
});

test("missing guardrails hold, and unavailable INP must be absent in both entire arms", () => {
  const base = {
    source: "lab",
    mode: "hard",
    primary: "LCP",
    control: rows(3000, 30, "a", { INP: null }),
    candidate: rows(2400, 30, "b", { INP: null }),
  };
  assert.equal(analyze(base).decision, "hold");
  assert.equal(
    analyze({ ...base, allowUnavailableINP: true }).decision,
    "eligible",
  );
  const partial = [...base.candidate];
  partial[0] = { ...partial[0], metrics: { ...partial[0].metrics, INP: 100 } };
  assert.equal(
    analyze({ ...base, candidate: partial, allowUnavailableINP: true })
      .decision,
    "hold",
  );
  assert.throws(
    () => analyze({ ...base, failure: "collector crashed" }),
    /partial data/,
  );
  assert.throws(
    () => analyze({ ...base, mode: "soft", primary: "TTFB" }),
    /no document TTFB/,
  );
});

test("Telescope extraction uses CLS session windows, excludes input shifts and preserves unavailable metrics", () => {
  const raw = {
    navigationTiming: { responseStart: 900, activationStart: 100 },
    largestContentfulPaint: [{ startTime: 2000 }, { startTime: 2500 }],
    layoutShifts: [
      { startTime: 0, value: 0.05 },
      { startTime: 900, value: 0.04 },
      { startTime: 2000, value: 0.07 },
      { startTime: 2100, value: 1, hadRecentInput: true },
    ],
  };
  assert.deepEqual(telescopeMetrics(raw), {
    LCP: 2500,
    TTFB: 800,
    CLS: 0.09,
    INP: null,
  });
  assert.deepEqual(telescopeMetrics({}), {
    LCP: null,
    TTFB: null,
    CLS: null,
    INP: null,
  });
});

test("a scoped fix can improve one route while protecting unchanged adjacent routes", () => {
  const adjacent = (samples) =>
    samples.map((r) => ({ ...r, stratum: "/docs|mobile" }));
  const input = {
    source: "lab",
    mode: "hard",
    primary: "LCP",
    primaryStrata: ["/demo|mobile"],
    control: [...rows(3000), ...adjacent(rows(2000))],
    candidate: [...rows(2400), ...adjacent(rows(2000))],
  };
  assert.equal(analyze(input).decision, "eligible");
  assert.equal(
    analyze({ ...input, candidate: [...rows(2400), ...adjacent(rows(2400))] })
      .decision,
    "hold",
  );
});

test("field sample ratio is based on unique assigned visitors and the registered split", () => {
  const input = {
    source: "field",
    mode: "hard",
    primary: "LCP",
    candidateShare: 0.5,
    control: rows(3000, 100, "a"),
    candidate: rows(2400, 10, "b"),
    minUnits: 10,
  };
  assert.throws(() => analyze(input), /Sample-ratio/);
  assert.throws(
    () => analyze({ ...input, candidateShare: undefined }),
    /registered candidateShare/,
  );
});

test("route ranking selects measured mode and reports uncovered traffic", () => {
  const input = {
    source: "RUM export",
    start: "2026-09-01",
    end: "2026-10-01",
    routes: [
      { route: "/", mode: "hard", views: 600 },
      { route: "/demo", mode: "hard", views: 300 },
      { route: "/docs", mode: "hard", views: 100 },
      { route: "/docs", mode: "soft", views: 9000 },
    ],
  };
  assert.deepEqual(
    trafficRoutes(input, { mode: "hard" }).selected.map((r) => r.route),
    ["/", "/demo"],
  );
  assert.equal(
    trafficRoutes(input, { mode: "hard", limit: 1 }).coverageMet,
    false,
  );
  assert.throws(
    () => trafficRoutes({ ...input, routes: [] }, { mode: "hard" }),
    /No measured traffic/,
  );
});

test("journey config rejects unsupported measurement profiles and secret-bearing URLs", () => {
  const config = {
    mode: "soft",
    primary: "LCP",
    control: "http://localhost:8788",
    candidate: "http://localhost:8789",
    runs: 15,
    settleMs: 5000,
    profile: { width: 390, height: 844, cpuThrottle: 4 },
    routes: [
      {
        path: "/demo",
        from: "/",
        stratum: "demo",
        trigger: "a",
        ready: "main",
      },
    ],
  };
  assert.doesNotThrow(() => validateConfig(config));
  assert.throws(
    () =>
      validateConfig({
        ...config,
        profile: { ...config.profile, connectionType: "3g" },
      }),
    /viewport/,
  );
  assert.throws(
    () =>
      validateConfig({
        ...config,
        routes: [{ ...config.routes[0], path: "/bin/x?token=secret" }],
      }),
    /secrets/,
  );
  assert.throws(
    () => validateConfig({ ...config, primary: "INP" }),
    /interactions/,
  );
});

test('Telescope artifacts cannot escape the run directory through traversal or symlinks', async t => {
  const { mkdtemp, mkdir, writeFile, symlink, rm } = await import('node:fs/promises');
  const { tmpdir } = await import('node:os');
  const { join } = await import('node:path');
  const { readMeasurementMetrics } = await import('../scripts/perf/measure.mjs');
  const directory = await mkdtemp(join(tmpdir(), 'freebin-measure-path-'));
  t.after(() => rm(directory, { recursive: true, force: true }));
  const output = join(directory, 'run');
  const artifact = join(output, 'results');
  await mkdir(artifact, { recursive: true });
  await writeFile(join(artifact, 'metrics.json'), '{"safe":true}');
  assert.deepEqual(readMeasurementMetrics('results', output).metrics, { safe: true });
  assert.deepEqual(readMeasurementMetrics(artifact, output).metrics, { safe: true });
  const outside = join(directory, 'outside');
  await mkdir(outside);
  await writeFile(join(outside, 'metrics.json'), '{"private":true}');
  await symlink(outside, join(output, 'escaped'));
  for (const path of ['../outside', outside, 'escaped']) {
    assert.throws(() => readMeasurementMetrics(path, output), /must stay inside/);
  }
  await rm(join(artifact, 'metrics.json'));
  await symlink(join(outside, 'metrics.json'), join(artifact, 'metrics.json'));
  assert.throws(() => readMeasurementMetrics(artifact, output), /must stay inside/);
});
