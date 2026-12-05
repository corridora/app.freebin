# Public domain redirect

The `freebin.org` Cloudflare zone uses [domain-redirect.json](domain-redirect.json)
as the first rule in its `http_request_dynamic_redirect` entrypoint ruleset.
Both `freebin.org` and `www.freebin.org`, over HTTP or HTTPS, redirect permanently
with HTTP 301 to `https://corridora.ai/freebin`. Every source path uses that exact
destination, and source query strings are discarded.

This zone rule runs before the Freebin application, including its capture, API,
and authentication routes. The application's deployed Worker, D1 data, and KV
are retained. Other subdomains and mail DNS records are unchanged.

## Corridora path hosting

[corridora-routes.json](corridora-routes.json) records the routes owned by Worker
`freebin-org`. `/freebin` and its pages, APIs, assets, capture, sharing, and MCP
endpoints are served by that Worker on both apex and www. The more specific
Freebin route takes precedence over the corporate coming-soon Worker. Standard
OAuth discovery URLs under `/.well-known/oauth*` also reach Freebin.

Set these deployment-only values in `src/site/.env` before building and deploying:

```ini
WORKER_NAME=freebin-org
FREEBIN_BASE_PATH=/freebin
WORKER_ROUTE_ZONE=corridora.ai
WORKER_ROUTES=corridora.ai/freebin*,www.corridora.ai/freebin*,corridora.ai/.well-known/oauth*,www.corridora.ai/.well-known/oauth*
```

Keep the existing D1, KV, secrets, and custom-domain settings. `FREEBIN_BASE_PATH`
is a build-time setting; changing only the remote routes is insufficient.
Corridora API and dashboard must allow the exact origins `https://corridora.ai`
and `https://www.corridora.ai` in `FREEBIN_AUTH_ORIGINS`. Dashboard handoff returns
to `/freebin/api/auth/callback` on these hosts. Other installations retain their
root callback. No wildcard origins or shared session cookies are introduced.

Run `npm run deploy:dry-run` and `npm run deploy` from `src/site`. The generated
configuration includes these routes alongside the existing custom domains.
Validate the mounted build locally with
`FREEBIN_TEST_MOUNT=/freebin npm run test:e2e -- e2e/mounted.spec.ts`.
Set `FREEBIN_URL=https://corridora.ai/freebin` for API clients and integrations.
Analytics on Corridora hosts reuses the shared domain consent cookie; old
Freebin-origin localStorage choices do not override it.

Manage this rule using Cloudflare Single Redirects or the
[Rulesets API](https://developers.cloudflare.com/rules/url-forwarding/single-redirects/create-api/).
Use the active `freebin.org` zone, retain unrelated rules, and upsert by the stable
`freebin_to_corridora` reference. Website DNS must remain proxied. Disable only
this rule to restore the deployed Freebin application.

Verify without following the redirect:

```sh
curl -I https://freebin.org/
curl -I 'https://www.freebin.org/docs?ref=old'
```

Both should return `301` with `Location: https://corridora.ai/freebin`.
