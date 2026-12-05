export const METRICS = ["LCP", "TTFB", "CLS", "INP"];
export const POLICY = {
  LCP: { target: 2500, absolute: 100, relative: 0.05 },
  TTFB: { target: 800, absolute: 50, relative: 0.05 },
  CLS: { target: 0.1, absolute: 0.01, relative: 0.05 },
  INP: { target: 200, absolute: 20, relative: 0.05 },
};

export function quantile(values, p) {
  if (!values.length || values.some((v) => !Number.isFinite(v)))
    throw new Error("Invalid sample");
  const sorted = [...values].sort((a, b) => a - b);
  const index = (sorted.length - 1) * p;
  const low = Math.floor(index),
    high = Math.ceil(index);
  return sorted[low] + (sorted[high] - sorted[low]) * (index - low);
}

function random(seed) {
  let state = seed >>> 0;
  return () => {
    state = (1664525 * state + 1013904223) >>> 0;
    return state / 2 ** 32;
  };
}

function clusters(rows, metric, field) {
  const grouped = new Map();
  for (const row of rows) {
    const value = row.metrics[metric];
    if (value === null || value === undefined) continue;
    if (!Number.isFinite(value) || value < 0)
      throw new Error(`Invalid ${metric}`);
    if (field && !row.unit)
      throw new Error("Field samples require experiment.unit");
    const unit = field ? row.unit : grouped.size;
    if (!grouped.has(unit)) grouped.set(unit, []);
    grouped.get(unit).push(value);
  }
  return [...grouped.values()];
}

function resample(groups, rng) {
  return Array.from(
    { length: groups.length },
    () => groups[Math.floor(rng() * groups.length)],
  ).flat();
}

// Delta is control - candidate: positive means improvement.
export function compareMetric(control, candidate, metric, options = {}) {
  const {
    field = false,
    minUnits = field ? 200 : 15,
    alpha = 0.01,
    seed = 42,
    noiseFloor = 0,
    policy = POLICY[metric],
  } = options;
  // Keep >=10 draws in each corrected-alpha tail, including multi-route runs.
  const draws = options.draws ?? Math.max(5000, Math.ceil(20 / alpha));
  if (
    !(alpha > 0 && alpha < 0.5) ||
    !Number.isInteger(draws) ||
    draws < 1000 ||
    !Number.isInteger(minUnits) ||
    minUnits < 2 ||
    !(noiseFloor >= 0)
  )
    throw new Error("Invalid comparison policy");
  const a = clusters(control, metric, field),
    b = clusters(candidate, metric, field);
  if (a.length < minUnits || b.length < minUnits)
    return {
      status: "insufficient",
      controlUnits: a.length,
      candidateUnits: b.length,
    };
  const ap75 = quantile(a.flat(), 0.75),
    bp75 = quantile(b.flat(), 0.75);
  const rng = random(seed),
    diffs = [],
    nullDiffs = [];
  for (let i = 0; i < draws; i++) {
    diffs.push(
      quantile(resample(a, rng), 0.75) - quantile(resample(b, rng), 0.75),
    );
    // Empirical within-control variation is part of the noise floor, not just a CI.
    nullDiffs.push(
      Math.abs(
        quantile(resample(a, rng), 0.75) - quantile(resample(a, rng), 0.75),
      ),
    );
  }
  const floor = Math.max(
    noiseFloor,
    policy.absolute,
    ap75 * policy.relative,
    quantile(nullDiffs, 1 - alpha),
  );
  const regressionMargin = Math.max(policy.absolute, ap75 * policy.relative);
  const low = quantile(diffs, alpha / 2),
    high = quantile(diffs, 1 - alpha / 2);
  const status =
    low > floor ? "improved" : high < -floor ? "regressed" : "inconclusive";
  return {
    status,
    controlP75: ap75,
    candidateP75: bp75,
    delta: ap75 - bp75,
    interval: [low, high],
    floor,
    controlUnits: a.length,
    candidateUnits: b.length,
    regressionMargin,
    nonInferior: low > -regressionMargin,
    targetMet: bp75 <= policy.target,
  };
}

export function analyze(input) {
  if (input.failure)
    throw new Error(
      "Measurement run failed; partial data cannot qualify a candidate",
    );
  if (input.startedAt && !input.completedAt)
    throw new Error("Measurement run has not completed");
  const {
    source,
    primary,
    mode,
    control,
    candidate,
    alpha = 0.01,
    minUnits,
    noiseFloors = {},
    policies = POLICY,
  } = input;
  if (
    !["lab", "field"].includes(source) ||
    !METRICS.includes(primary) ||
    !["hard", "soft"].includes(mode)
  )
    throw new Error(
      "Require source=lab|field, primary metric, and mode=hard|soft",
    );
  if (mode === "soft" && primary === "TTFB")
    throw new Error("Soft navigations have no document TTFB");
  for (const rows of [control, candidate]) {
    if (!Array.isArray(rows) || !rows.length) throw new Error("Empty arm");
    for (const row of rows)
      if (!row.stratum || row.mode !== mode || !row.metrics)
        throw new Error("Each row needs stratum, matching mode, and metrics");
  }
  if (source === "field") {
    const arms = new Map();
    for (const [arm, rows] of [
      ["control", control],
      ["candidate", candidate],
    ])
      for (const row of rows) {
        if (!row.unit) throw new Error("Missing randomization unit");
        if (arms.has(row.unit) && arms.get(row.unit) !== arm)
          throw new Error("Mixed-arm unit: invalid experiment");
        arms.set(row.unit, arm);
      }
    const share = input.candidateShare;
    if (!(share > 0 && share < 1))
      throw new Error("Field analysis requires registered candidateShare=0..1");
    const n = arms.size,
      actual = [...arms.values()].filter((a) => a === "candidate").length;
    const expected = n * share;
    const chiSquare = (actual - expected) ** 2 / (n * share * (1 - share));
    if (n * Math.min(share, 1 - share) < 5)
      throw new Error("Too few units for sample-ratio validation");
    if (chiSquare > 10.828)
      throw new Error("Sample-ratio mismatch at p<0.001: experiment invalid");
  }
  const strata = [...new Set([...control, ...candidate].map((r) => r.stratum))];
  const primaryStrata = input.primaryStrata ?? strata;
  if (
    !Array.isArray(primaryStrata) ||
    !primaryStrata.length ||
    primaryStrata.some((s) => !strata.includes(s))
  )
    throw new Error("primaryStrata must identify registered affected strata");
  // Family-wise error across all metric/stratum comparisons within this fixed look.
  const perComparisonAlpha = alpha / (strata.length * METRICS.length);
  const results = strata.map((stratum) => {
    const a = control.filter((r) => r.stratum === stratum),
      b = candidate.filter((r) => r.stratum === stratum);
    const metrics = Object.fromEntries(
      METRICS.map((metric) => [
        metric,
        mode === "soft" && metric === "TTFB"
          ? { status: "unavailable" }
          : compareMetric(a, b, metric, {
              field: source === "field",
              minUnits,
              alpha: perComparisonAlpha,
              noiseFloor: noiseFloors[metric] || 0,
              policy: policies[metric],
            }),
      ]),
    );
    return { stratum, metrics };
  });
  const primaryPass = results
    .filter((r) => primaryStrata.includes(r.stratum))
    .every((r) => r.metrics[primary].status === "improved");
  const guardrailsPass = results.every((r) =>
    METRICS.filter(
      (m) =>
        !(m === primary && primaryStrata.includes(r.stratum)) &&
        !(mode === "soft" && m === "TTFB"),
    ).every(
      (m) =>
        r.metrics[m].nonInferior === true ||
        (m === "INP" &&
          input.allowUnavailableINP === true &&
          [...control, ...candidate].every((row) => row.metrics.INP == null)),
    ),
  );
  return {
    source,
    primary,
    primaryStrata,
    mode,
    perComparisonAlpha,
    decision: primaryPass && guardrailsPass ? "eligible" : "hold",
    results,
  };
}
