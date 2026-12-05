# Freebin performance experiments

In Claude Code, from the repository root:

```text
/cwv-loop mode=hard routes=/,/demo max-iterations=6
/cwv-loop mode=soft routes=rum rum=/absolute/path/navigation-export.json
/cwv-loop resume=/absolute/path/artifacts/perf/run-id/run.json
```

The project skill runs the bounded loop; it does not require an unattended shell
process with unrestricted Claude permissions. It fixes one demonstrated bottleneck
per branch, reviews every attempt and waits for one randomized field experiment
before advancing the accepted baseline. Invocation details and measurement rules
are in [SKILL.md](../../../.claude/skills/cwv-loop/SKILL.md) and
[measurement.md](../../../.claude/skills/cwv-loop/measurement.md).

## Measurement setup

```bash
npm ci --prefix src/site
cd src/site
npx @cloudflare/telescope@1.2.1 --help
npm run perf:routes -- /absolute/path/rum-export.json hard
npm run perf:measure -- perf.hard.example.json artifacts/perf/run-id/lab
npm run perf:compare -- artifacts/perf/run-id/lab/samples.json
```

Chrome and ffmpeg must be available for the selected channel and filmstrip
processing. Telescope and Playwright WebKit share the `playwright` binary name;
Freebin's test scripts call the test CLI explicitly to avoid that collision.
For missing bundled browsers use `node node_modules/@playwright/test/cli.js install
chromium firefox webkit` from `src/site`; use that CLI's `install chrome` if Chrome
is absent. This setup pinned dependencies with install scripts skipped. The
example points at two local **compiled** Workers; run the baseline and candidate
builds on those ports with identical fixtures. It deliberately does not target
production. Customize paths, selectors and profiles before measuring. Root commands
`npm run perf:measure`, `perf:compare`, and `perf:routes` forward to the site scripts.

Every run has a new artifact directory. HAR, console and screenshots are sensitive
local files; they are ignored by git. `FREEBIN_PERF_COOKIES=/absolute/path/cookies.json`
can provide Playwright-format fixture cookies; never commit them or put them on the
CLI. Use local seeded accounts/bins for synthetic writes. The existing `baseline`
recorder's search timer is not INP.

## A/B architecture

`src/experiment-router/worker.mjs` routes the entire application through private
`CONTROL` and `CANDIDATE` service bindings. On the first HTTPS document request
after a current analytics grant, it randomly assigns an anonymous visitor before
fetching HTML, then persists an HMAC-signed HttpOnly `__Host-freebin-experiment`
cookie for at most seven days, bounded by the remaining consent lifetime. Assets,
RSC/page data, API calls, SSE and subsequent hard/soft navigations remain in that
arm. The cookie is stripped before forwarding so it does not become an auth or
origin cache key. Requests without enrollment (including capture webhooks) use
control. The host-only `freebin-analytics-consent` preference cookie supplies the
versioned, expiring choice; it contains no visitor identifier. Missing, denied,
invalid or expired preferences select control without experiment labels and
delete an existing cohort cookie. The UI immediately refreshes `/api/config`
after withdrawal or expiry to request deletion of the HttpOnly cookie.
Previously authorized document responses may finish after cleanup and set a
cohort cookie again; a denied preference prevents its use, and document hydration
requests cleanup again. This stateless router has no server-side revocation ledger.
Duplicate/tampered/old-experiment cookies are rejected.

The router strips client-supplied experiment/version-override headers and forwards
trusted `x-freebin-experiment-*` labels. The site reads them only when
`EXPERIMENT_ROUTER_TRUSTED=true`. Server request spans/logs and browser RUM carry
`experiment.id`, `experiment.arm`, `experiment.unit`, plus the actual backend's
`service.version`. Experiment RUM explicitly initializes the Corridora bundle
with resource attributes before granting capture. Verify the deployed CDN bundle
exposes `window.CorridoraRum.consentVersion >= 2`; missing live consent support
keeps telemetry inactive. Ordinary and experiment installs both use the consent
adapter; current capture omits document-wide Web Vitals to avoid pregrant backfill.

Randomization is visitor-cookie based, not per request or per tab. Cookies are not
authorization. Private backends are a requirement: public workers.dev/custom-domain
access would let clients forge labels. Deployment config disables workers.dev and
preview URLs and rejects backend custom domains when trust is enabled. Remove any
pre-existing routes/public access before using a backend. Keep control/candidate
D1, OAuth KV, salts, identity and API contracts compatible. Do not run migrations
or destructive fixtures as an experiment. Keep OAuth resource URLs canonical.

Both arms use identical private/no-store document and API responses through the
router; this is measurable overhead and changes anonymous HTML caching. Quantify
it with A/A and compare with the normal production path before beginning A/B.
Immutable hashed assets retain their own cache policy. Cookie-disabled visitors
cannot remain assigned: exclude them from the primary cohort and report their
coverage separately. The first enrolled page must be verified end-to-end, including
that browsers receive the cookie before fetching its assets.

## Prepare and activate

Use a registered experiment manifest containing: id, control/candidate git SHAs and
Cloudflare version IDs, route/stratum eligibility, primary metric, randomization
unit, split, UTC start/end, minimum meaningful gain, empirical A/A floors, power/
sample targets, total alpha allocation, guardrails, owner and rollback commands.
Measure both builds before live activation. Keep a single experiment per site.

1. Deploy identical accepted builds as `freebin-control` and `freebin-candidate`
   using the normal site deployment script with **separate settings files**.
   Set `EXPERIMENT_ROUTER_TRUSTED=true`, `WORKER_NAME` appropriately,
   `WORKER_DOMAINS=` and the same approved production bindings/secrets. The normal
   script reads the site's `.env` authoritatively; in isolated worktrees provide
   the intended arm's `.env`, never assume a shell variable overrides it.
2. Configure the router's bindings, `EXPERIMENT_ID`, `EXPERIMENT_END` (ISO UTC)
   and `CANDIDATE_PERCENT` (normally 50 for a powered comparison). Supply an
   `ASSIGNMENT_SECRET` of at least 32 random characters through Wrangler secrets,
   never vars/source. Add the intended canonical domain to router configuration
   only when ready to switch routing. The checked-in configuration is disabled,
   has no routes and does not change production traffic.
3. Run a local/package dry run first. Use the site's installed Wrangler from root:

   ```bash
   src/site/node_modules/.bin/wrangler deploy --config src/experiment-router/wrangler.jsonc --dry-run
   src/site/node_modules/.bin/wrangler secret put ASSIGNMENT_SECRET --config src/experiment-router/wrangler.jsonc
   src/site/node_modules/.bin/wrangler deploy --config src/experiment-router/wrangler.jsonc
   ```

   Secret/deploy commands are activation actions: execute with existing session
   authorization. This task's setup does not authorize activating a live experiment.
   These commands still require configured backends, domain, end time and bindings.

4. Complete A/A: sticky first/subsequent HTML, hashed assets, page data/API/SSE,
   auth/history/OAuth/capture/replay, telemetry labels on real vital events, actual
   backend version, uniform collection/missingness, and sample-ratio balance.
   Inspect browser OTLP payloads and query the stored events, not just `/api/config`.
5. Deploy **only the candidate bottleneck fix** to the candidate backend. Freeze
   builds and split for the registered A/B window. Query RUM by experiment, arm,
   version, navigation mode and stratum, deduplicating final metric revisions.
   Include error/task/success rates for exposures without vitals. Analyze with
   visitor clustering. Keep normal/soft/bfcache/prerender navigations separate.

## End, rollback and cleanup

`EXPERIMENT_END` prevents further candidate routing, and `CANDIDATE_PERCENT=0` is
the kill switch (it overrides existing cookies). Invalid/missing settings also
route control. Do not rotate experiment IDs, secrets or splits during an analysis
window. Emergency rollback stops analysis as harmed/invalid, never a win.

For promotion deploy the accepted candidate SHA to control and set the split to
zero. For rollback keep the accepted control build and set the split to zero.
Remove router routing only after normal production is ready and retained assets
remain available. Record exact Worker/version/config commands in each iteration
review before activation, including restoration of the canonical domain.

At expiry/promotion, an old tab can still request candidate content-hashed assets.
The router retries **only** GET/HEAD `/_next/static/*` 404s against the other binding.
Keep the retired build/assets available until old tabs have drained. API mutations
are never retried. Open tabs may still run old JS against new APIs, so backward
compatibility is mandatory. Remove candidate bindings, test credentials and cookies
after the retention window. Keep experiment/unit fields as anonymous identifiers
only as long as the telemetry retention policy permits.

This is infrastructure and a measurement protocol, not an already-running
experiment or evidence that Freebin's vitals have improved.

Sources: [Cloudflare HTTP service bindings](https://developers.cloudflare.com/workers/runtime-apis/bindings/service-bindings/http/),
[Workers best practices](https://developers.cloudflare.com/workers/best-practices/workers-best-practices/),
[Telescope](https://github.com/cloudflare/telescope),
[web-vitals soft navigations](https://github.com/GoogleChrome/web-vitals#report-metrics-for-soft-navigations),
[Claude Code skills](https://code.claude.com/docs/en/skills).
