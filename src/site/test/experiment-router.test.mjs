import assert from "node:assert/strict";
import { test } from "node:test";
import {
  experimentSettings,
  hasAnalyticsConsent,
  handleExperiment,
  signedAssignment,
} from "../../experiment-router/worker.mjs";
import {
  requestExperiment,
  experimentAttributes,
} from "../server/domain/experiment.ts";
import { productionConfig } from "../scripts/cloudflare-config.mjs";

const unit = "00000000-0000-4000-8000-000000000000";
const secret = "a-test-only-assignment-secret-that-is-long-enough";
const now = Date.parse("2026-10-07T12:00:00Z");
function consentCookie(analytics = "granted", overrides = {}) {
  return `freebin-analytics-consent=${encodeURIComponent(
    JSON.stringify({
      policyVersion: 1,
      analytics,
      savedAt: now,
      expiresAt: now + 180 * 86400000,
      ...overrides,
    }),
  )}`;
}
function fixture(percent = "100") {
  const calls = [];
  const env = {
    EXPERIMENT_ID: "lcp-one",
    CANDIDATE_PERCENT: percent,
    EXPERIMENT_END: "2026-10-14T12:00:00Z",
    ASSIGNMENT_SECRET: secret,
  };
  for (const arm of ["CONTROL", "CANDIDATE"])
    env[arm] = {
      async fetch(request) {
        calls.push({ arm, request });
        return new Response(arm, {
          headers: {
            "set-cookie": "auth=preserved; Secure",
            "x-freebin-version": arm,
          },
        });
      },
    };
  return { env, calls };
}
function req(path = "/demo", headers = {}) {
  return new Request(`https://freebin.org${path}`, { headers });
}

test("a current analytics grant allows signed cohorts while preference/auth cookies stay separate", async () => {
  const { env, calls } = fixture();
  const response = await handleExperiment(
    req("/demo", {
      accept: "text/html",
      cookie: `${consentCookie()}; auth=user-session`,
    }),
    env,
    now,
  );
  const cookie = response.headers
    .getSetCookie()
    .find((c) => c.startsWith("__Host-freebin-experiment="));
  assert.match(cookie, /HttpOnly; Secure; SameSite=Lax/);
  assert.equal(calls[0].arm, "CANDIDATE");
  assert.equal(calls[0].request.headers.get("cookie"), "auth=user-session");
  for (const path of [
    "/_next/static/a.js",
    "/api/config",
    "/api/ui/page?path=/demo",
  ]) {
    await handleExperiment(
      req(path, {
        cookie: `${cookie.split(";")[0]}; ${consentCookie()}; auth=user-session`,
      }),
      env,
      now,
    );
    const call = calls.at(-1);
    assert.equal(call.arm, "CANDIDATE");
    assert.equal(
      call.request.headers.get("x-freebin-experiment-arm"),
      "candidate",
    );
    assert.equal(call.request.headers.get("cookie"), "auth=user-session");
  }
});

test("missing, rejected, expired, invalid and ambiguous preferences never enroll or retain a cohort", async () => {
  const token = await signedAssignment("lcp-one", "candidate", unit, secret);
  for (const preference of [
    "",
    consentCookie("denied"),
    consentCookie("granted", { expiresAt: now }),
    consentCookie("granted", { policyVersion: 0 }),
    consentCookie("granted", { savedAt: now + 1 }),
    consentCookie("granted", { expiresAt: now + 181 * 86400000 }),
    `${consentCookie()}; ${consentCookie()}`,
    "freebin-analytics-consent=malformed",
  ]) {
    for (const existing of ["", `__Host-freebin-experiment=${token}`]) {
      const { env, calls } = fixture();
      const response = await handleExperiment(
        req("/demo", {
          accept: "text/html",
          cookie: [preference, existing].filter(Boolean).join("; "),
        }),
        env,
        now,
      );
      assert.equal(calls[0].arm, "CONTROL");
      assert.equal(
        calls[0].request.headers.get("x-freebin-experiment-unit"),
        null,
      );
      const cohort = response.headers
        .getSetCookie()
        .filter((cookie) => cookie.startsWith("__Host-freebin-experiment="));
      assert.equal(cohort.length, existing ? 1 : 0);
      if (existing) assert.match(cohort[0], /Max-Age=0/);
    }
  }
  assert.equal(
    hasAnalyticsConsent(req("/", { cookie: consentCookie() }), now),
    true,
  );
});

test("cohort lifetime cannot exceed the current consent deadline", async () => {
  const { env } = fixture();
  const response = await handleExperiment(
    req("/demo", {
      accept: "text/html",
      cookie: consentCookie("granted", { expiresAt: now + 2000 }),
    }),
    env,
    now,
  );
  const cohort = response.headers
    .getSetCookie()
    .find((cookie) => cookie.startsWith("__Host-freebin-experiment="));
  const seconds = Number(/Max-Age=(\d+)/.exec(cohort)[1]);
  assert.ok(seconds > 0 && seconds <= 2);
});

test("tampering, duplicate cookies and header spoofing cannot select a candidate", async () => {
  for (const cookie of [
    "__Host-freebin-experiment=lcp-one.candidate.fake.bad",
    "__Host-freebin-experiment=x; __Host-freebin-experiment=y",
  ]) {
    const { env, calls } = fixture();
    await handleExperiment(
      req("/api/config", {
        cookie: `${cookie}; ${consentCookie()}`,
        "x-freebin-experiment-arm": "candidate",
        "cloudflare-workers-version-overrides": "candidate-version",
      }),
      env,
      now,
    );
    assert.equal(calls[0].arm, "CONTROL");
    assert.equal(
      calls[0].request.headers.get("x-freebin-experiment-arm"),
      null,
    );
    assert.equal(
      calls[0].request.headers.get("cloudflare-workers-version-overrides"),
      null,
    );
  }
  const { env, calls } = fixture();
  const token = await signedAssignment("lcp-one", "candidate", unit, secret);
  await handleExperiment(
    req("/api/config", {
      cookie: `__Host-freebin-experiment=${token.slice(0, -1)}0; ${consentCookie()}`,
    }),
    env,
    now,
  );
  assert.equal(calls[0].arm, "CONTROL");
});

test("expired experiment and kill switch override a valid candidate cookie", async () => {
  const token = await signedAssignment("lcp-one", "candidate", unit, secret);
  for (const end of ["expired", "disabled", "invalid"]) {
    const { env, calls } = fixture();
    if (end === "expired") env.EXPERIMENT_END = "2026-10-01T00:00:00Z";
    if (end === "disabled") env.CANDIDATE_PERCENT = "0";
    if (end === "invalid") env.ASSIGNMENT_SECRET = "";
    await handleExperiment(
      req("/api/config", {
        cookie: `__Host-freebin-experiment=${token}; ${consentCookie()}`,
      }),
      env,
      now,
    );
    assert.equal(calls[0].arm, "CONTROL");
  }
  assert.equal(experimentSettings({}).active, false);
});

test("old hashed assets can fall back, while API failures and mutations never retry", async () => {
  for (const path of [
    "/_next/static/old-hash.js",
    "/api/config",
    "/private.txt",
  ]) {
    const { env, calls } = fixture("0");
    env.CONTROL.fetch = async (request) => {
      calls.push({ arm: "CONTROL", request });
      return new Response("missing", { status: 404 });
    };
    const response = await handleExperiment(req(path), env, now);
    assert.equal(calls.length, path.startsWith("/_next/static/") ? 2 : 1);
    assert.equal(
      response.status,
      path.startsWith("/_next/static/") ? 200 : 404,
    );
  }
});

test("site experiment labels require private-backend trust, deployment rejects public domains", () => {
  const request = req("/api/config", {
    "x-freebin-experiment-id": "lcp-one",
    "x-freebin-experiment-arm": "candidate",
    "x-freebin-experiment-unit": unit,
  });
  assert.equal(requestExperiment(request, false), null);
  assert.deepEqual(experimentAttributes(requestExperiment(request, true)), {
    "experiment.id": "lcp-one",
    "experiment.arm": "candidate",
    "experiment.unit": unit,
  });
  const base = { vars: {}, d1_databases: [{ migrations_dir: "migrations" }] };
  const result = productionConfig(
    base,
    { EXPERIMENT_ROUTER_TRUSTED: "true" },
    { dryRun: true },
  );
  assert.equal(result.workers_dev, false);
  assert.equal(result.preview_urls, false);
  assert.throws(
    () =>
      productionConfig(
        base,
        { EXPERIMENT_ROUTER_TRUSTED: "true", WORKER_DOMAINS: "freebin.org" },
        { dryRun: true },
      ),
    /private/,
  );
});
