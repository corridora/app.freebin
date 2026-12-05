# Measurement contract

Read this before a run. Helpers live in `src/site/scripts/perf`; commands below run
from `src/site`. Pinned packages: `@cloudflare/telescope` 1.2.1, `web-vitals` 6.2.3.
Use production builds, immutable build SHAs and the same test machine. Record the
actual browser binary/version, ffmpeg version, CPU/network profile and cache policy.
Telescope/browser artifacts can contain auth headers, request bodies and private
page content: keep ignored artifacts local, restrict access, and redact before sharing.
Never upload via Telescope `uploadUrl` by default.

## Hard and journey measurements

`npm run perf:measure -- config.json artifacts/perf/<run>/lab` writes `samples.json`
and raw Telescope artifacts. Hard LCP/TTFB/CLS use Telescope directly; CLS uses the
largest session window (gap <1 s, total <5 s), excludes recent-input shifts, and
missing observers are unavailable, not a measured zero. Verify an empty CLS result
against a known shifting fixture because the published tool's observer can race.
An idle page has no INP. Ordinary hard-load samples leave INP null.
Telescope's hard-load window ends after its network-idle/screenshot collection;
`settleMs` governs the companion journey harness only. Late-page CLS/interaction
effects must also be checked through representative journeys and field guardrails.

For `primary=INP` or `mode=soft`, the companion Playwright harness loads pinned
web-vitals before document scripts, executes real clicks/fills, captures HAR,
screenshots/errors and finalizes on real document exit. Telescope runs the same
destination as a **hard-load diagnostic only**, kept outside journey samples.
Hard INP requires a meaningful ready selector and representative interactions.
Soft mode requires an entry route, real clicked link, destination ready selector,
unchanged `performance.timeOrigin`, supported native Soft Navigation API and a
single route-scoped navigation ID. Missing target metrics fail the run.
Do not compare the initial document's LCP/CLS/INP with a destination soft navigation.
No document TTFB exists for soft mode; a library's reported zero is not an optimization.

The companion harness supports Chrome-channel browsers, viewport and CPU settings
only. It refuses device/network profiles it cannot reproduce. Telescope network
shaping needs native Linux support; Docker Desktop on macOS cannot supply that
kernel facility. Do not claim throttling worked without verifying it. Keep cold
and warm browser cache, edge cache, origin cache and authentication cohorts separate.
The built-in hard harness uses fresh browser contexts; it is not a warm-cache harness.
If a task needs another profile, implement/validate a narrow adapter and record it.
Do not enable unsupported CLI options based on guesses.

## Comparison input and gates

`npm run perf:compare -- comparison.json` returns JSON and exit 0 only for
`eligible`; exit 2 means hold. This is a measurement gate, not deployment approval.
Lab `samples.json` is directly readable. Add frozen empirical A/A floors as
`noiseFloors: { LCP: ..., TTFB: ..., CLS: ..., INP: ... }` in a separate comparison
file, leaving raw samples immutable. Use the largest relevant A/A floor across
same-profile calibrations. Field exports use:

```json
{
  "source": "field",
  "mode": "hard",
  "primary": "LCP",
  "alpha": 0.008333333333333333,
  "minUnits": 200,
  "candidateShare": 0.5,
  "control": [
    {
      "mode": "hard",
      "stratum": "/demo|mobile|chrome|US",
      "unit": "anonymous-randomization-id",
      "metrics": { "LCP": 3100, "TTFB": 820, "CLS": 0.03, "INP": 170 }
    }
  ],
  "candidate": [
    {
      "mode": "hard",
      "stratum": "/demo|mobile|chrome|US",
      "unit": "another-id",
      "metrics": { "LCP": 2600, "TTFB": 810, "CLS": 0.03, "INP": 160 }
    }
  ]
}
```

One finalized value per metric/navigation. Deduplicate by metric ID/navigation ID
and choose the final revision; do not sum `reportAllChanges` values or count them
as page views. Export correct units: LCP/TTFB/INP **milliseconds**, CLS unitless.
Filter by exact experiment, build version, arm, analysis window and supported
navigation type. Preserve unavailable values as null; never invent zero. For
field rows `unit` is `experiment.unit`, **not** Corridora's tab session or auth ID.
The helper rejects the same unit in both arms, mismatched modes and missing strata.
It also checks overall distinct-visitor sample-ratio mismatch at p<0.001 against
the registered `candidateShare` (not raw vital event counts).
Check missingness/collection rates by arm outside the helper; response errors and
failed navigations must remain in task/error guardrails even if no vital exists.

It bootstraps independent runs in the lab and complete visitor clusters in the
field, reporting **control p75 − candidate p75**. A primary gain requires its
confidence interval lower bound to exceed the greatest of:

- registered empirical A/A floor;
- within-control bootstrap p75 variation;
- 5% of baseline p75;
- absolute MDE: LCP 100 ms, TTFB 50 ms, CLS 0.01, INP 20 ms.

For guardrails require evidence of non-inferiority (lower bound > −margin), not
just lack of significance. Missing required guardrails hold the candidate.
Here the regression margin uses only the registered absolute/relative MDE;
control noise never widens the allowed regression.
`allowUnavailableINP=true` applies only when INP is unavailable in **both entire
arms** and is not primary. Do not opt out if interaction data could be collected.
Route/device/browser strata are evaluated separately; no aggregate can hide a
registered high-traffic regression. Bonferroni adjusts the fixed-look alpha across
metrics and strata. Allocate the **run-level** family error budget over the
registered maximum iterations too (e.g. 0.05 / 6), writing that per-iteration
alpha to input; do not treat every candidate as a fresh 5% chance.
For a bottleneck affecting only some routes, freeze `primaryStrata` before the
candidate test: those strata must improve, and the same metric in every other
registered route remains a non-inferiority guardrail. The default requires gains
in all strata. Never narrow this scope after observing the result.

The percentile bootstrap is a screening tool. At small samples, discrete/zero
distributions or sparse tails, inspect the distributions and use a validated
power/quantile analysis. Never claim 200 units universally provides adequate power.
Do not extend a fixed experiment based on an observed p-value. Use a new registered
experiment if more data is justified. A/A validates instrumentation and routing,
then pilot variance sets sample targets and window before A/B.

For field validity, check sample-ratio mismatch with the **configured split**,
visitor balance/stratum composition, returning visitors, route eligibility,
assignment persistence, bot/synthetic exclusion, metric coverage and unrelated
deployments. Serious imbalance or missing labels invalidates the window. For unequal
traffic weights, retain the same registered weights across arms; do not use each
arm's observed mix to compute a win. Exit `inconclusive` when precision or coverage
cannot resolve the effect by the deadline.

## Traffic input

Read navigation/view counts from Corridora RUM using the available read-only
connector/API/export and record query/schema/window in the run manifest. This
repository does not hard-code Corridora credentials or undocumented query APIs.
Normalize the result to:

```json
{
  "source": "Corridora RUM, query/export reference",
  "start": "2026-09-23T00:00:00Z",
  "end": "2026-10-07T00:00:00Z",
  "routes": [
    { "route": "/demo", "mode": "hard", "views": 5000 },
    { "route": "/bin/[id]", "mode": "soft", "views": 3000 }
  ]
}
```

`npm run perf:routes -- export.json hard` ranks the selected mode by navigation
volume and reports 80% coverage with a ten-route cap. Explicit route lists bypass
RUM ranking and must be described as user-selected, not high-traffic evidence.
Data sources must expose hard/soft attribution to support mode-specific ranking.

## Primary references

- [Telescope package documentation](https://github.com/cloudflare/telescope/tree/main/packages/telescope)
- [web-vitals soft navigation reporting and availability](https://github.com/GoogleChrome/web-vitals#report-metrics-for-soft-navigations)
- [Chrome Soft Navigation API](https://developer.chrome.com/docs/web-platform/soft-navigations)
- [Core Web Vitals](https://web.dev/articles/vitals)
- [TTFB guidance](https://web.dev/articles/ttfb)
- [Claude Code skill discovery](https://code.claude.com/docs/en/skills)

Recheck upstream APIs and availability before upgrading packages; do not silently
change a harness or browser during an experiment.
