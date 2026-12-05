import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import { test } from "node:test";
import {
  otelConfig,
  otelHeaders,
  rumConfig,
} from "../server/telemetry-config.js";
import { prepareSecurityRequest } from "../server/response-security.js";

registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier.startsWith("@/server/")) {
      const path = specifier.slice(9);
      return nextResolve(
        new URL(
          `../server/${path}${/\.[jt]s$/.test(path) ? "" : ".ts"}`,
          import.meta.url,
        ).href,
        context,
      );
    }
    if (
      specifier.startsWith(".") &&
      context.parentURL?.includes("/server/") &&
      !/\.[a-z]+$/i.test(specifier)
    )
      return nextResolve(`${specifier}.ts`, context);
    return nextResolve(specifier, context);
  },
});
const { GET } = await import("../server/routes/api/config/handler.ts");

const tag =
  '<script src="https://rum.corridora.ai/corridora-rum.js?ckid=fixture-browser-key" data-endpoint="https://ingest.corridora.ai" data-service="freebin-dash" defer></script>';
const settings = {
  OTEL_EXPORTER_OTLP_ENDPOINT: "https://ingest.corridora.ai",
  OTEL_EXPORTER_OTLP_HEADERS: "X-CORRIDORA-KEY=fixture-server-secret",
  OTEL_SERVICE_NAME: "freebin.org - otel",
  RUM_SCRIPT_TAG: tag,
};

test("the supplied variables produce separate server and browser telemetry configurations", async () => {
  const server = otelConfig(settings);
  assert.equal(server.serviceName, "freebin.org - otel");
  assert.equal(server.headers["x-corridora-key"], "fixture-server-secret");
  assert.deepEqual(rumConfig(settings), {
    rumScriptUrl:
      "https://rum.corridora.ai/corridora-rum.js?ckid=fixture-browser-key",
    rumAppName: "freebin-dash",
    rumEndpoint: "https://ingest.corridora.ai",
    rumConsent: "pending",
  });
  const response = await GET({
    platform: { env: settings },
    request: new Request("https://freebin.org/api/config"),
  });
  const text = await response.text();
  const config = JSON.parse(text);
  assert.equal(config.rumAppName, "freebin-dash");
  assert.equal(config.rumConsent, "pending");
  assert.ok(!text.includes("fixture-server-secret"));
  assert.ok(!text.includes("OTEL_EXPORTER_OTLP_HEADERS"));
  assert.ok(!text.includes("<script"));
});

test("standard OTLP headers decode values, preserve equals signs, and reject malformed pairs without disclosing them", () => {
  assert.deepEqual(
    otelHeaders(
      "X-CORRIDORA-KEY=encoded%3Dkey%2Bvalue,authorization=Bearer%20fixture",
    ),
    {
      "x-corridora-key": "encoded=key+value",
      authorization: "Bearer fixture",
    },
  );
  for (const value of [
    "secret-without-equals",
    "key=%",
    "key=value%0D%0Ainjected",
    "key=one,KEY=two",
    "bad name=value",
  ]) {
    assert.throws(() => otelHeaders(value), {
      message: "Invalid OTEL_EXPORTER_OTLP_HEADERS",
    });
  }
  assert.equal(
    otelConfig({
      OTEL_EXPORTER_OTLP_ENDPOINT: settings.OTEL_EXPORTER_OTLP_ENDPOINT,
    }),
    null,
  );
});

test("RUM tag parsing never injects HTML and fails closed for invalid or duplicate sources", () => {
  for (const value of [
    '<script src="javascript:alert(1)"></script>',
    '<script src="https://rum.example.test/a.js"></script><script>alert(1)</script>',
    '<script src="https://rum.example.test/a.js" src="https://evil.example/b.js"></script>',
    '<img src="https://rum.example.test/a.js">',
    '<script src="https://rum.example.test/a.js" data-endpoint="javascript:alert(1)"></script>',
  ])
    assert.equal(rumConfig({ RUM_SCRIPT_TAG: value }).rumScriptUrl, null);
  assert.equal(
    rumConfig({
      RUM_SCRIPT_TAG: tag,
      RUM_SCRIPT_URL: "https://ignored.test/a.js",
      RUM_APP_NAME: "ignored",
    }).rumAppName,
    "freebin-dash",
  );
  assert.equal(
    rumConfig({ RUM_SCRIPT_URL: "/rum.js", RUM_APP_NAME: "legacy" }).rumAppName,
    "legacy",
  );
});

test("CSP uses the same configured RUM script and collector origins while captured HTML remains sandboxed", () => {
  const customTag = tag.replace(
    "https://ingest.corridora.ai",
    "https://collector.example.test/prefix",
  );
  const env = { ...settings, RUM_SCRIPT_TAG: customTag };
  const { policy } = prepareSecurityRequest(
    new Request("https://freebin.org/account"),
    env,
  );
  assert.match(policy, /script-src [^;]*https:\/\/rum\.corridora\.ai/);
  assert.match(policy, /connect-src [^;]*https:\/\/rum\.corridora\.ai/);
  assert.match(policy, /connect-src [^;]*https:\/\/collector\.example\.test/);
  assert.ok(!policy.includes("fixture-server-secret"));
  assert.ok(!policy.includes("fixture-browser-key"));
  const captured = prepareSecurityRequest(
    new Request("https://freebin.org/b/demo-public"),
    env,
  );
  assert.match(captured.policy, /script-src 'none'/);
  assert.match(captured.policy, /sandbox/);
  assert.ok(!captured.policy.includes("rum.corridora.ai"));
});
