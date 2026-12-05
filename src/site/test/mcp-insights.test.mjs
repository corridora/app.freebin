import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { test } from "node:test";
import {
  searchRequestsInput,
  summarizeRequestsInput,
  searchRequests,
  summarizeRequests,
} from "../server/domain/mcp-insights.ts";

function fixture(t) {
  const sqlite = new DatabaseSync(":memory:");
  t.after(() => sqlite.close());
  const migrations = new URL("../migrations/", import.meta.url);
  for (const name of readdirSync(migrations)
    .filter((name) => name.endsWith(".sql"))
    .sort()) {
    sqlite.exec(readFileSync(new URL(name, migrations), "utf8"));
  }
  for (const id of ["owner", "other"]) {
    sqlite
      .prepare(
        "INSERT INTO users (id, email, password_hash, password_salt, created_at) VALUES (?, ?, 'unused', 'unused', '2026-10-11T00:00:00.000Z')",
      )
      .run(id, `${id}@example.test`);
  }
  const bin = (id, name, user = "owner") =>
    sqlite
      .prepare(
        "INSERT INTO bins (id, name, user_id, owner_token_hash, created_at, expires_at) VALUES (?, ?, ?, 'unused', '2026-10-11T00:00:00.000Z', '9999-12-31')",
      )
      .run(id, name, user);
  bin("dev", "Development");
  bin("prod", "Production");
  bin("private", "Private", "other");
  function capture(id, overrides = {}) {
    const row = {
      bin: "dev",
      method: "POST",
      path: "/webhook",
      headers: '{"X-Environment":"development"}',
      body: '{"data":{"status":"success"}}',
      address: "203.0.113.10",
      time: "2026-10-11T12:00:00.000Z",
      status: null,
      ...overrides,
    };
    sqlite
      .prepare(
        `INSERT INTO requests (id, bin_id, method, path, query, headers, body, content_type, remote_address, created_at, size_bytes, forward_status)
      VALUES (?, ?, ?, ?, '{}', ?, ?, 'application/json', ?, ?, 100, ?)`,
      )
      .run(
        id,
        row.bin,
        row.method,
        row.path,
        row.headers,
        row.body,
        row.address,
        row.time,
        row.status,
      );
  }
  const db = {
    prepare(sql) {
      let values = [];
      return {
        bind(...args) {
          values = args;
          return this;
        },
        async first() {
          return sqlite.prepare(sql).get(...values) || null;
        },
        async all() {
          return { results: sqlite.prepare(sql).all(...values) };
        },
      };
    },
  };
  return {
    sqlite,
    db,
    capture,
    bin,
    search: (input = {}, user = "owner") =>
      searchRequests(db, user, searchRequestsInput.parse(input)),
    summary: (input = {}, user = "owner") =>
      summarizeRequests(db, user, summarizeRequestsInput.parse(input)),
  };
}

test("development POST and body status filters combine across all retained captures", async (t) => {
  const f = fixture(t);
  for (let i = 0; i < 75; i++)
    f.capture(`success-${String(i).padStart(3, "0")}`);
  f.capture("get", { method: "GET", body: null });
  f.capture("failure", { body: '{"data":{"status":"failure"}}' });
  f.capture("wrong-server", { address: "203.0.113.11" });
  f.capture("wrong-environment", { headers: '{"x-environment":"production"}' });
  f.capture("wrong-bin", { bin: "prod" });
  f.capture("private-success", { bin: "private" });
  const filters = {
    binName: "Development",
    method: "post",
    remoteAddress: "203.0.113.10",
    header: { name: "x-environment", value: "development" },
    bodyJson: { path: "data.status", equals: "success" },
  };
  const summary = await f.summary({ filters });
  assert.equal(summary.totals.requestCount, 75);
  assert.equal(summary.totals.jsonBodyCount, 75);
  assert.equal(summary.groups[0].method, "POST");
  const search = await f.search({ filters, limit: 50 });
  assert.equal(search.total, 75);
  assert.equal(search.requests.length, 50);
  assert.equal(search.hasMore, true);
  const next = await f.search({ filters, limit: 50, offset: 50 });
  assert.equal(next.requests.length, 25);
  assert.equal(next.hasMore, false);
  assert.equal(
    new Set([...search.requests, ...next.requests].map((r) => r.requestId))
      .size,
    75,
  );
  assert.equal(search.requests[0].remoteAddress, "203.0.113.10");
  assert.ok(!("body" in search.requests[0]));
});

test("today uses explicit timezone boundaries and groups by bin and method", async (t) => {
  const f = fixture(t);
  f.capture("before", { time: "2026-10-11T04:59:59.999Z" });
  f.capture("start", { time: "2026-10-11T05:00:00.000Z" });
  f.capture("middle", { bin: "prod", method: "GET" });
  f.capture("end", { time: "2026-10-12T04:59:59.999Z" });
  f.capture("next-day", { time: "2026-10-12T05:00:00.000Z" });
  f.capture("private", { bin: "private" });
  const result = await f.summary({
    filters: {
      since: "2026-10-11T00:00:00-05:00",
      until: "2026-10-12T00:00:00-05:00",
    },
  });
  assert.equal(result.totals.requestCount, 3);
  assert.equal(result.totalGroups, 2);
  assert.deepEqual(
    result.groups.map((r) => [r.binId, r.method, r.requestCount]),
    [
      ["dev", "POST", 2],
      ["prod", "GET", 1],
    ],
  );
});

test("forwarding summary counts requests once even with multiple attempts", async (t) => {
  const f = fixture(t);
  for (const status of ["delivered", "failed", "pending", null])
    f.capture(`status-${status}`, { status });
  f.sqlite
    .exec(`INSERT INTO forward_attempts (id, bin_id, request_id, attempt_number, target_url, status, response_status, started_at)
    VALUES ('first', 'dev', 'status-delivered', 1, 'https://receiver.example.test', 'failed', 500, '2026-10-11T12:00:00.000Z'),
      ('retry', 'dev', 'status-delivered', 2, 'https://receiver.example.test', 'delivered', 204, '2026-10-11T12:01:00.000Z');`);
  const result = await f.summary({ groupBy: ["forwardStatus"] });
  assert.equal(result.totals.requestCount, 4);
  for (const key of [
    "forwardingDelivered",
    "forwardingFailed",
    "forwardingPending",
    "forwardingNotAttempted",
  ])
    assert.equal(result.totals[key], 1);
  assert.equal(
    (await f.search({ filters: { forwardStatus: "failed" } })).requests[0]
      .requestId,
    "status-failed",
  );
  assert.equal(
    (await f.search({ filters: { forwardStatus: "not_attempted" } })).total,
    1,
  );
});

test("body matching is literal, typed, handles malformed JSON, and reports gzip exclusions", async (t) => {
  const f = fixture(t);
  for (const [id, body] of Object.entries({
    invalid: "not json success_%' OR 1=1 --",
    success: '{"status":"success"}',
    uppercase: '{"status":"SUCCESS"}',
    missing: "{}",
    nil: '{"status":null}',
    bool: '{"status":true}',
    number: '{"status":1}',
    string: '{"status":"1"}',
    array: '{"events":[{"status":"success"}]}',
    compressed: "freebin:base64:c3VjY2Vzcw==",
    deep: JSON.stringify({ padding: "x".repeat(100_001), status: "success" }),
  }))
    f.capture(id, { body });
  const json = (path, equals) =>
    f.search({ filters: { bodyJson: { path, equals } } });
  assert.equal((await json("status", "success")).total, 2);
  for (const [value, id] of [
    [true, "bool"],
    [1, "number"],
    ["1", "string"],
    [null, "nil"],
  ]) {
    const result = await json("status", value);
    assert.equal(result.total, 1);
    assert.equal(result.requests[0].requestId, id);
  }
  assert.equal((await json("events.0.status", "success")).total, 1);
  const text = await f.search({
    filters: { bodyContains: "success_%' OR 1=1 --" },
  });
  assert.equal(text.total, 1);
  assert.equal(text.bodyFilterCoverage.excludedEncodedRequests, 1);
  assert.equal(text.bodyFilterCoverage.candidateRequests, 11);
  assert.equal((await f.summary()).totals.encodedBodyCount, 1);
  assert.equal(
    (
      await f.summary({
        filters: { bodyJson: { path: "status", equals: "success" } },
      })
    ).totals.requestCount,
    2,
  );
});

test("scope isolation, ambiguous names, SQL metacharacters and empty summaries", async (t) => {
  const f = fixture(t);
  f.capture("private", { bin: "private" });
  assert.equal((await f.summary()).totals.requestCount, 0);
  assert.equal((await f.summary()).totalGroups, 0);
  assert.equal((await f.summary({}, "other")).totals.requestCount, 1);
  for (const filters of [
    { binId: "private" },
    { binName: "Private" },
    { binId: "' OR 1=1 --" },
  ]) {
    await assert.rejects(f.search({ filters }), /Bin not found/);
    await assert.rejects(f.summary({ filters }), /Bin not found/);
  }
  f.bin("duplicate", "Development");
  await assert.rejects(
    f.summary({ filters: { binName: "Development" } }),
    /Multiple owned bins/,
  );
  assert.equal((await f.search({ filters: { binId: "dev" } })).total, 0);
  f.bin("quoted", "' OR 1=1 --");
  f.capture("quoted", { bin: "quoted" });
  assert.equal(
    (await f.summary({ filters: { binName: "' OR 1=1 --" } })).totals
      .requestCount,
    1,
  );
});

test("group pagination preserves complete totals and supports source grouping", async (t) => {
  const f = fixture(t);
  for (let i = 0; i < 105; i++)
    f.capture(`source-${i}`, { address: `192.0.2.${i}` });
  const page = await f.summary({ groupBy: ["remoteAddress"], limit: 100 });
  assert.equal(page.totals.requestCount, 105);
  assert.equal(page.totalGroups, 105);
  assert.equal(page.groups.length, 100);
  assert.equal(page.hasMore, true);
  const next = await f.summary({ groupBy: ["remoteAddress"], offset: 100 });
  assert.equal(next.groups.length, 5);
  assert.equal(next.hasMore, false);
});

test("reject invalid dates, ranges, ambiguous selectors, paths and excessive output", () => {
  for (const input of [
    { filters: { since: "2026-10-11" } },
    { filters: { since: "2026-10-11T00:00:00" } },
    {
      filters: { since: "2026-10-12T00:00:00Z", until: "2026-10-11T00:00:00Z" },
    },
    { filters: { binId: "dev", binName: "Development" } },
    { filters: { environment: "development" } },
    { binName: "Development" },
    { filters: { bodyJson: { path: "$['arbitrary']", equals: "success" } } },
    { groupBy: ["bin", "bin"] },
    { limit: 101 },
    { offset: -1 },
  ])
    assert.equal(summarizeRequestsInput.safeParse(input).success, false);
  assert.equal(searchRequestsInput.safeParse({ limit: 51 }).success, false);
});
