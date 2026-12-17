# Freebin web application

SvelteKit renders the application on Cloudflare Workers. The Worker dispatch
owns request capture, REST, OAuth and MCP, with D1 for data and KV for OAuth
state. The source layouts live in `src/design-system/(app)/` and consume
`@corridora/design-system`. SvelteKit route adapters reuse the existing server
loaders through a request-scoped context created after session validation.

Anonymous homepage and pricing documents use one-minute browser and five-minute
shared caching. Their rendered inline scripts use CSP hashes, and the adapter's
content-addressed JavaScript and CSS use immutable caching. Requests carrying
cookies, authorization, or experiment identities and responses that set cookies
remain private. A first anonymous homepage request renders directly, then the
browser completes the existing passive Corridora sign-in handoff. Visitors with
browser state retain the server-side handoff and personalized navigation.

The Cloudflare adapter builds the renderer. `npm run build` wraps that output
with Freebin's Worker entry so capture and API traffic reach their existing
handlers before SvelteKit renders pages. Launch the compiled Worker locally with
`npm start`. Set `FREEBIN_BASE_PATH=/freebin` at build time for mounted hosting.

## Shared presentation

The site loads `@corridora/design-system/styles.css` for foundations, controls,
semantic colors, and themes. Header and footer adapters use the package's
`MarketingHeader` and `MarketingFooter`; Freebin supplies its brand, mounted
links, bin actions, and account controls. Product pages use shared typography
and layout tokens. The landing page composes the shared marketing hero, sections,
cards, workflow list, actions, and closing banner. Header links follow Home,
product actions, Demo, Pricing, and Docs; signed-out users get Log in and Create account.
A Pricing link opens `/pricing`, with a centered Free plan showing the shared retained-data cap and capture rate limit. The route and header link also work under `/freebin`.
A keyboard skip link focuses the page content before its first interactive item. Account panel headers use the shared panel header background
and ink tokens. The small `styles/themes.css` adapter retains Freebin's theme
mapping and system font stacks. Do not reintroduce separate font downloads or
copied frame styles.

## Product presentation ownership

`src/design-system/(app)/FreebinProduct.svelte` is the source of truth for public
Freebin product details. The Freebin home route and corporate product adapter
reuse it. Its section/card components, copy, styles, and screenshot stay in
Freebin. `Home.svelte` supplies authenticated navigation and mounted local URLs;
the shared product component accepts links without reading app session data.
Corporate must reference these components rather than authoring its own Freebin
feature descriptions or product screenshots.

## Local development

From the repository root:

```bash
cd src/site
npm ci
npm run db:migrate:local
npm run demo:create
npm run dev -- --port 8788
```

Open [http://localhost:8788](http://localhost:8788). Sign-in and registration use Corridora. D1 and KV are simulated with persistent data in `.wrangler/state`; deployment credentials are not required.

By default, local Freebin uses `https://app.corridora.ai` for browser sign-in and `https://api.corridora.ai` for session exchange and validation. A local Freebin origin must be explicitly allowed by the Corridora API's `FREEBIN_AUTH_ORIGINS`; production allows `https://freebin.org` by default. For local auth integration tests, allow exactly `http://localhost:8788` and configure both Freebin `CORRIDORA_DASHBOARD_URL` and `CORRIDORA_API_URL` to the fake central service at `http://127.0.0.1:8790`. Keep those loopback overrides in test configuration rather than production settings.

For a compiled Worker preview, stop the development server on that port and run:

```bash
npm run build
npm run start -- --port 8788
```

Development, local migrations, demo seeding, and preview use the same persistence directory. The Docker environment uses `/data` inside its named volume instead. See the [repository README](../../README.md) for Docker and root command shortcuts.

## Architecture

Page adapters are in `src/routes/`. Product layouts, data displays, and styles
are in `src/design-system/(app)/`. The Worker under `worker.js` dispatches APIs,
OAuth/MCP, and captures through `server/`; routes and handlers preserve their
existing cookies and server authorization. CLI, API schemas, and browser assets
are in `static/`. D1 migrations remain in `migrations/`.

Profile links open the central `/freebin/profile` page with Freebin branding,
navigation, and footer. Corridora continues to own profile data and account changes.

The corporate site owns the shared Terms and Conditions for Corridora, Freebin,
and CBT at `https://corridora.ai/terms`. All product links use that URL. Legacy
Freebin `/terms` URLs (including mounted `/freebin/terms`) redirect there with 308.
The shared Privacy Policy is at `https://corridora.ai/privacy`. It is linked from
the footer and account acceptance notice. Paid and preview data reuse requires
a separate explicit opt-in; website analytics consent does not grant it.

The `/docs` page serves Freebin-specific help. Set `FREEBIN_DOCS_URL` to an
HTTPS URL ending in `/docs/freebin/` to link to the public documentation site.

## Routes and contracts

| Route                                          | Purpose                                                                                                  |
| ---------------------------------------------- | -------------------------------------------------------------------------------------------------------- |
| `/`, `/pricing`, `/docs`                       | Homepage, Free plan pricing, and developer documentation.                                         |
| `/terms`                                      | Permanent redirect to the shared corporate policy at `https://corridora.ai/terms`.                         |
| `/account`                                     | Corridora sign-in, Freebin bins, API keys, collaboration, and workspace management.                       |
| `/manage`                                      | Bin and key management with workspace selection, search, bin deletion, and key revocation. Requires sign-in. |
| `/api/auth/login?termsAccepted=true`            | Starts Corridora browser sign-in after accepting Freebin's terms.                                       |
| `/api/auth/callback`                            | Completes the state-checked sign-in and PKCE exchange.                                                   |
| `/bin/:id`                                     | Live request inspection, filters, exports, replay, forwarding, rules, configuration, sharing, and audit. |
| `/demo`                                        | The bin inspector with redacted public demo data and disabled actions and mutations.                     |
| `/shared/bin/:token`, `/shared/request/:token` | Revocable read-only views.                                                                               |
| `/admin`                                       | Admin-only service totals, recent users, and deployment details.                                         |
| `/b/:id/*`                                     | Request capture with an owner API key.                                                                   |
| `/api/v1/*`                                    | REST management API; see the [OpenAPI contract ](static/openapi.yaml).                                    |
| `/api/ui/layout`, `/api/ui/page`               | Session-aware frontend bootstrap data.                                                                   |
| `/mcp`, `/oauth/*`, `/.well-known/*`           | MCP tools, OAuth discovery, consent, token management, and revocation.                                   |
| `/freebin.mjs`, `/openapi.yaml`, `/schemas/*`  | Downloadable CLI and API/configuration contracts.                                                        |

Backend operations enforce ownership and collaboration permissions. User, share, API, and consent responses use `private, no-store`. Public share responses omit source addresses. Inspector capability links exchange their token for an HttpOnly, Secure, SameSite cookie and remove the token from the URL.

Replay and forwarding use a public HTTPS destination policy and strip sensitive and propagation headers. Configure `REPLAY_ALLOWED_ORIGINS` for your deployment. The public demo credential cannot authorize account operations. `DEMO_API_KEY` is
an intentionally public, capture-only identifier (locally `freebin-public-demo`);
never configure an account or organization key as its value. Without an explicit
value, public demo credential authentication fails closed.

### Local CLI and profiler files

The downloadable CLI reads a body file only when the operator explicitly passes
`--body-file`; captured requests cannot select a local path. Body inputs must be
regular files, not symlinks or devices, and are limited to 1 MiB. Absolute paths
remain supported for deliberately selected files. The performance harness accepts
operator-selected configuration/cookie files, but Telescope-generated artifact
paths and their metrics files must resolve inside the current measurement run,
including after resolving symlinks. These tools run locally, outside the Worker.

## Browser analytics preferences

Every page offers **Essential only** and **Allow analytics**, with a persistent
**Privacy preferences** control on the Account page. Analytics stays off until the
visitor allows it. The choice is stored on the current origin in
`localStorage["freebin.analytics-consent.v1"]` and mirrored to the host-only
`freebin-analytics-consent` preference cookie, includes policy version 1, and
expires after 180 days. Missing, invalid, expired, or inaccessible choices fail
closed. Other tabs, visibility changes, and expiry update the active controller.

`Rum.svelte` loads configuration from `/api/config`, then defers downloading the
external RUM script until analytics is granted. The adapter initializes the
agent with `pending` plus all deployment and experiment metadata before passing
the current guarded grant. Both the RUM agent and the extra DOM-count metric
stop on withdrawal; queued animation-frame work and metric requests are canceled.
The adapter requires `window.CorridoraRum.consentVersion >= 2`, whose live consent
check and deadline prevent collection after expiry even when browser timers are
throttled. Release the updated RUM bundle and Freebin together; older bundles
remain inactive. Essential session/security behavior and MCP OAuth consent are
separate from analytics preferences.

The preference cookie contains only the choice, policy version and timestamps.
It uses `Path=/`, `SameSite=Lax` and `Secure` on HTTPS, without a `Domain`
attribute. The experiment router requires a current analytics grant before
assigning or using its optional HttpOnly cohort cookie. Rejection, expiry or
invalid storage clears the mirror and immediately requests `/api/config` without
caching so the router can delete any existing cohort. An already authorized
document response may still finish and set a cohort cookie after that cleanup;
the denied preference prevents its use, and hydration refreshes cleanup again.
Cohort cookies last no
longer than seven days or the remaining consent lifetime, whichever is shorter.

## Corridora identity and Freebin workspaces

Corridora owns login, registration, passwords, and user management. Freebin keeps bins, API keys, collaboration permissions, and workspace data in its own D1 database. Existing Freebin-local passwords are rejected; users must sign in through Corridora. The legacy `SIGNUPS_ENABLED` setting does not enable local registration.

Opening the home, Account, or Bins & keys page automatically checks the existing Corridora browser session through a browser-bound PKCE handoff with `prompt=none`. An active Corridora login opens Freebin without another sign-in or terms screen. Anonymous visitors return to Freebin; a one-use, host-only cookie prevents redirect loops and grants no authorization. Creating a bin still requires accepting the shared terms.

For interactive login, the browser begins at `GET /api/auth/login?termsAccepted=true` and continues through Corridora's `/freebin/auth/continue` page. The callback verifies the login state and exchanges the authorization code with PKCE at `POST /web/api/v1/auth/freebin/exchange`. Corridora returns a bearer scoped to the Freebin session. Freebin stores that token server-side, validates it through `GET /web/api/v1/auth/freebin/session`, and revokes it through `DELETE /web/api/v1/auth/freebin/session` when signing out.

D1 migration 0012 links local users with the unique `users.corridora_user_id` and stores the session bearer in `sessions.corridora_token`. Corridora must provide a verified email. Linking an existing Freebin account also requires signing in from a browser that still holds its old Freebin session; the migration retains a hashed ownership proof in `legacy_account_claims` while retiring that session's authorization. Email matching alone cannot transfer an account or preserve its credentials. Users without the original session need an operator-assisted ownership migration.

Apply the migration before running this version of Freebin. Browser sessions are revalidated against Corridora on each authenticated request, so central logout, account disablement, and deletion end browser access. Freebin sign-out revokes the underlying Corridora browser session and all product grants linked to it, then clears the local session. If central sign-out is unavailable, the operation returns an error and can be retried. Bins, API keys, existing MCP grants, and workspace permissions remain Freebin-owned; this change does not add account-lifecycle synchronization for those independent credentials.

**Create account** on Freebin starts verified Corridora registration and returns through the same browser handoff. The Account page opens Personal by default. Choose an active Corridora organization to see its bins. Organization members can inspect and export captures. Organization administrators can also create and manage bins and issue organization capture keys. Use those keys as bearer credentials on that organization's capture URLs.

Open **Bins & keys** in the navigation to manage resources at `/manage`. Search bins by name, endpoint ID, or owner, and keys by name or prefix. Create bins and keys from their panel headers; a newly created key is shown in full only once and can be copied or dismissed. Deleting a bin requires typing its name and permanently removes its captures. Revoking a key requires confirmation and immediately stops requests using it. Workspace members can inspect bins; deletion and key management require ownership or organization administrator access. The Account page retains its existing resource controls and account preferences.

D1 migration 0013 adds organization-owned bins and capture credentials. To move a Personal bin, a bin owner who administers the destination reviews it and confirms the move. The bin URL, captured requests, replay history, and response rules move to the organization. The move revokes personal collaborators and public sharing links and clears automatic forwarding. Use an organization capture key for future traffic.

## Response security and vulnerability reporting

The Worker redirects public HTTP requests to HTTPS with a method-preserving
308 before initializing OAuth or application dependencies. Loopback development
can use HTTP. HTTPS responses handled by the Worker receive host-only 180-day
HSTS, without subdomain or preload enrollment, and framing is denied.

Application responses enforce CSP. SvelteKit generates a nonce for its inline startup script. The Worker combines that nonce with Freebin’s response policy. Webhook responses keep a separate sandbox policy.

Application CSP leaves `form-action` unspecified because OAuth consent POSTs
redirect to registered external client URLs, including when reached through
client navigation. Existing server-side consent, redirect, and mutation checks
continue to apply. Custom `/b/` webhook responses receive a separate deny-content
CSP and sandbox rather than the application's nonce; they keep their response
body and status but cannot run as active application documents.

`/.well-known/security.txt` serves the monitored `security@corridora.com` contact
for GET and HEAD before OAuth, database, or frontend work. Review the contact and
renew the document by 2027-10-01 before its 2027-11-01 expiry. See the repository's
[security reporting guide](../../SECURITY.md) for reporting guidance.

## Testing

Run these from this directory:

```bash
npm run types
npm run check
npm test
npm run build
npm run db:migrate:local
npm run demo:create
npx playwright install chromium
npm run test:e2e
npm run deploy:dry-run
```

`npm run check` validates the Svelte components and application TypeScript. `npm run build` packages the SvelteKit renderer with the Cloudflare Worker.

Browser tests use synthetic Corridora identities and captures in isolated local D1 under `.wrangler/e2e-state`. Playwright starts Freebin at `http://localhost:8788` and a fake central service at `http://127.0.0.1:8790`. `FREEBIN_TEST_URL` selects an externally managed instance; its matching provider fixture must also be running. Use a test database.

Browser reports are written to `playwright-report/`, traces to `test-results/`, and screenshots to `artifacts/`. [GitHub CI](../../.github/workflows/pr-ci.yml) runs these checks and retains browser evidence. Run `npm audit` when reviewing dependency changes.

## Deploy to Cloudflare

Standalone installations default to a domain root. Set `FREEBIN_BASE_PATH` at
build time to mount an installation under a path prefix. Pages, assets, APIs,
capture URLs, and MCP endpoints use that prefix. The schema `$id` remains its
published versioned identifier even when the schema is served on another host.

Run the following from `src/site`. Create `.env` from the [example](.env.example) if it does not already exist:

```bash
cp -n .env.example .env
```

For initial resource creation, authenticate Wrangler and create a D1 database and OAuth KV namespace, or use resource IDs from your Cloudflare dashboard:

```bash
npx wrangler login
npx wrangler d1 create freebin-db
npx wrangler kv namespace create OAUTH_KV
```

Set the returned IDs and application settings in `.env`:

| Setting                                          | Purpose                                                                                                         |
| ------------------------------------------------ | --------------------------------------------------------------------------------------------------------------- |
| `CLOUDFLARE_ACCOUNT_ID`, `CLOUDFLARE_API_TOKEN`  | Authenticate deployment and remote management scripts; optional with Wrangler login or shell/CI authentication. |
| `D1_DATABASE_ID`                                 | D1 database bound as `DB`. Required for a real deployment.                                                      |
| `OAUTH_KV_ID`                                    | KV namespace bound as `OAUTH_KV`. Required for a real deployment.                                               |
| `WORKER_NAME`                                    | Worker name; defaults to `freebin-svelte`.                                                                        |
| `WORKER_DOMAINS`                                 | Optional comma-separated custom hostnames. Leave empty to use `workers.dev`.                                    |
| `FREEBIN_BASE_PATH`                              | Build-time frontend and backend prefix: empty for standalone hosting, `/freebin` for Corridora. |
| `WORKER_ROUTES`, `WORKER_ROUTE_ZONE`              | Optional comma-separated hostname/path Worker routes and their Cloudflare zone name. |
| `CORRIDORA_DASHBOARD_URL`                        | Public browser sign-in and user management origin; defaults to `https://app.corridora.ai`.                     |
| `CORRIDORA_API_URL`                              | Central code exchange and session API origin; defaults to `https://api.corridora.ai`.                          |
| `RATE_LIMIT_SALT`                                | Required server secret with at least 32 characters. Use a unique random value.                                  |
| `SIGNUPS_ENABLED`                                | Legacy compatibility setting; registration policy is managed by Corridora.                                     |
| `ADMIN_EMAILS`                                   | Comma-separated admin email allowlist.                                                                          |
| `DEPLOYMENT_ENVIRONMENT`                         | Telemetry environment label; deployment defaults to `production`.                                               |
| `REPLAY_ALLOWED_ORIGINS`                         | Outbound replay and forwarding allowlist.                                                                       |
| `DEMO_BIN_ID`, `DEMO_API_KEY`, `DEMO_*_LIMIT_*`  | Public demo identity and capture quotas; see `.env.example` for exact names.                                    |
| `RUM_SCRIPT_TAG`                                | Corridora browser script configuration, including its public browser key, endpoint, and service name.          |
| `RUM_SCRIPT_URL`, `RUM_APP_NAME`                 | Legacy browser telemetry settings, used when `RUM_SCRIPT_TAG` is empty.                                         |
| `OTEL_EXPORTER_OTLP_ENDPOINT`                    | Server OTLP/HTTP base URL; trace exports use `/v1/traces` and deployment events use `/v1/logs`.                   |
| `OTEL_EXPORTER_OTLP_HEADERS`                     | Secret comma-separated OTLP request headers, such as `X-CORRIDORA-KEY=your-server-key`.                          |
| `OTEL_SERVICE_NAME`                              | Server trace, correlated log, and deployment-event service name; defaults to `freebin`.                         |
| `OTEL_SERVER_KEY`                                | Legacy secret ingest-key fallback when no `x-corridora-key` is supplied by OTLP headers.                        |

Deployment scripts resolve `.env` from this directory regardless of the caller's working directory. File values override shell/CI values, including explicit empty values; absent keys fall back to the environment. Cloudflare credentials are passed to Wrangler and excluded from Worker variables and application secrets. Keep `.env` out of version control.

The telemetry configuration in `.env.example` supports separate server and browser services:

```ini
OTEL_EXPORTER_OTLP_ENDPOINT=https://ingest.corridora.ai
OTEL_EXPORTER_OTLP_HEADERS=X-CORRIDORA-KEY=CORRIDORA_API_KEY
OTEL_SERVICE_NAME=freebin.org - otel
RUM_SCRIPT_TAG=<script src="https://rum.corridora.ai/corridora-rum.js?ckid=CORRIDORA_RUM_KEY" data-endpoint="https://ingest.corridora.ai" data-service="Freebin" data-consent="pending" defer></script>
```

Replace both placeholder keys. `OTEL_EXPORTER_OTLP_HEADERS` and the legacy `OTEL_SERVER_KEY` are uploaded as Worker secrets, never public variables or browser configuration. The RUM key belongs in the browser. Freebin reads supported attributes from `RUM_SCRIPT_TAG` instead of injecting raw HTML; its service and endpoint take precedence over the legacy RUM settings.

After analytics consent, Freebin inserts the configured script into `document.head`
with `async`, then initializes it with deployment metadata and the guarded consent
decision. `defer` is appropriate when placing a script directly in the initial HTML
head; it has no effect on this dynamically inserted script. The configured
`data-service` sets the emitted `service.name` used to group the app in analysis.
Multiple services in the same Corridora workspace can share one browser RUM key.

Freebin handles visitor consent through **Privacy preferences**, with **Essential only** and **Allow analytics** choices. It loads no RUM script and sends no browser DOM metric until the visitor's analytics grant is saved. Choices last 180 days and can be changed or withdrawn using **Privacy preferences** on the Account page. **Revoke analytics consent** immediately turns analytics off; withdrawal stops collection. If browser storage is unavailable or the choice cannot be saved, analytics stays off. Keep the supplied script tag unchanged: Freebin initializes the SDK in the pending state and grants consent only after the saved visitor choice allows it.

The deployed RUM bundle must expose `CorridoraRum.setConsent` and return a consent-capable controller from `init`. Freebin leaves analytics off when an older bundle lacks these controls. Publish the consent-capable Corridora agent before expecting live browser telemetry from this integration.

Roll out the Corridora API and dashboard, including their new PostgreSQL auth migration, before deploying Freebin. Configure `FREEBIN_AUTH_ORIGINS` on both central services with the exact Freebin origins permitted to receive auth callbacks; the default is `https://freebin.org`. This setting belongs to Corridora, not the Freebin Worker.

After the central services are ready, apply the Freebin D1 migration (including 0012), check packaging, and deploy:

```bash
npm run db:migrate:remote
npm run deploy:dry-run
npm run deploy
```

`npm run deploy` builds the Worker, generates production configuration, and uploads the supported secrets using a temporary file removed after the command. Dry runs use placeholder resource IDs when needed and do not upload code. Remote migrations are a separate operation; deployment does not seed or reset the database. Preserve D1 migration records and back up existing data before applying changes to a production instance.

To initialize synthetic public demo samples, run `npm run demo:create:remote` separately. `npm run config:push` updates the supported secrets on an existing Worker. These commands target the resource IDs in `.env`.

Platform references: [Cloudflare SvelteKit guide](https://developers.cloudflare.com/workers/framework-guides/web-apps/sveltekit/), [Wrangler configuration](https://developers.cloudflare.com/workers/wrangler/configuration/), and [Worker secrets](https://developers.cloudflare.com/workers/configuration/secrets/).

## Admin access

The service overview includes the Cloudflare Worker version ID, optional version tag, and upload time. Production builds configure a link to the Worker's Deployments dashboard from `CLOUDFLARE_ACCOUNT_ID` and `WORKER_NAME`. Local previews display a local-development status instead of a deployment version.

Sign in with an email listed in the Worker's `ADMIN_EMAILS` and open `/admin`. To enable a local admin on the compiled preview:

```bash
npm run start -- --port 8788 --var ADMIN_EMAILS:developer@example.com
```

For Cloudflare deployments, set `ADMIN_EMAILS` in `.env`. The admin page exposes service totals, recent accounts, and deployment details. The backend checks the session and allowlist before returning admin data.

## Performance profiling

Use local synthetic fixtures for repeatable profiling. Production experiment
configuration and operational procedures are maintained separately by operators.

Start a compiled local preview, then run:

```bash
npm run baseline
```

The recorder creates 100 synthetic captures with 8 KiB padding, takes three navigation samples at 4× CPU throttling, and records search timings, DOM counts, list payload bytes, and asset gzip sizes. Results go to `artifacts/baseline/manifest.json` and screenshots in the same directory. The recorder accepts only local hosts.

Compare runs using the same workload, browser, CPU throttling, and cache conditions. The search measurement includes automation and animation frames; it is not INP. Local synthetic navigation results do not replace production Core Web Vitals or RUM. Inspector work affects full-list downloads, React payload filtering, and list refreshes after SSE events, so record both network and interaction behavior when changing those paths.

For changes to API contracts, authorization, or capture behavior, follow the [contribution checklist](../../CONTRIBUTING.md#before-opening-a-pull-request).
