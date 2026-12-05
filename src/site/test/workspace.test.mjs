import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { registerHooks } from "node:module";
import { DatabaseSync } from "node:sqlite";
import { test } from "node:test";

registerHooks({ resolve(specifier, context, nextResolve) {
  if (specifier.startsWith("@/server/"))
    return nextResolve(new URL(`../server/${specifier.slice(9)}.ts`, import.meta.url).href, context);
  if (specifier.startsWith(".") && context.parentURL?.includes("/server/") && !/\.[a-z]+$/i.test(specifier))
    return nextResolve(`${specifier}.ts`, context);
  return nextResolve(specifier, context);
} });

const { canManageBin, createSession } = await import("../server/domain/auth.ts");
const { validateCorridoraSession } = await import("../server/domain/corridora-auth.ts");
const { sha256 } = await import("../server/domain/db.ts");
const { getOrganizations, setOrganizations } = await import("../server/domain/workspace.ts");
const { GET: account } = await import("../server/routes/api/me/handler.ts");
const { POST: createBin, GET: listBins } = await import("../server/routes/api/v1/bins/handler.ts");
const { GET: previewMove, POST: confirmMove } = await import("../server/routes/api/v1/bins/[id]/move/handler.ts");

const ORG = "44572ee7-1bea-44cf-a939-233aaf36beca";
const OTHER_ORG = "47f3bc85-bd6f-4d7f-b78f-c2cc9d78dddb";
const ACCOUNT = "87d97580-7404-4ae0-89bc-bb9ae360bd3a";
const ORG_ADMIN = { id: ORG, name: "Example organization", role: "tenant_admin" };
const ORG_MEMBER = { ...ORG_ADMIN, role: "member" };
const NOW = "2026-12-01T00:00:00Z";

function fixture(t) {
  const sql = new DatabaseSync(":memory:");
  t.after(() => sql.close());
  sql.exec("PRAGMA foreign_keys = ON");
  const migrations = new URL("../migrations/", import.meta.url);
  for (const file of readdirSync(migrations).filter((name) => name.endsWith(".sql")).sort())
    sql.exec(readFileSync(new URL(file, migrations), "utf8"));
  sql.prepare(`INSERT INTO users (id, email, password_hash, password_salt, created_at, corridora_user_id)
    VALUES ('owner', 'owner@example.test', '', '', ?, ?)`).run(NOW, ACCOUNT);
  const db = {
    prepare(statement) {
      let values = [];
      return {
        bind(...input) { values = input; return this; },
        async first() { return sql.prepare(statement).get(...values) ?? null; },
        async all() { return { results: sql.prepare(statement).all(...values) }; },
        async run() { return { meta: { changes: Number(sql.prepare(statement).run(...values).changes) } }; },
      };
    },
    beforeBatch: undefined,
    async batch(statements) {
      db.beforeBatch?.();
      sql.exec("BEGIN");
      try {
        const results = [];
        for (const statement of statements) results.push(await statement.run());
        sql.exec("COMMIT");
        return results;
      } catch (error) {
        sql.exec("ROLLBACK");
        throw error;
      }
    },
  };
  function event(path, { session, organizations, method = "GET", input, headers = {} } = {}) {
    const url = new URL(path, "https://freebin.example.test");
    const request = new Request(url, {
      method,
      headers: { ...(session ? { cookie: `freebin_session=${session.token}` } : {}), ...headers,
        ...(input ? { "content-type": "application/json" } : {}) },
      ...(input ? { body: JSON.stringify(input) } : {}),
    });
    if (organizations) setOrganizations(request, organizations);
    return { url, request, params: { id: "personal" }, platform: { env: { DB: db } } };
  }
  return { sql, db, event };
}

test("fresh Corridora grants isolate organization bins and allow administration only for admins", async (t) => {
  const { sql, db, event } = fixture(t);
  const central = { token: Buffer.alloc(32, 7).toString("base64url"), expiresAt: new Date(Date.now() + 60_000).toISOString() };
  const session = await createSession(db, "owner", central);
  let grants = [ORG_ADMIN];
  t.mock.method(globalThis, "fetch", async () => Response.json({ expiresAt: central.expiresAt,
    user: { id: ACCOUNT, email: "owner@example.test", emailVerified: true }, organizations: grants }));
  async function admitted(path, options) {
    const current = event(path, { session, ...options });
    await validateCorridoraSession(db, current.request, {});
    return current;
  }
  const payload = { name: "Organization webhook", organizationId: ORG, termsAccepted: true };
  const creation = await createBin(await admitted("/api/v1/bins", { method: "POST", input: payload }));
  assert.equal(creation.status, 201);
  const { bin: { binId } } = await creation.json();
  const row = sql.prepare("SELECT organization_id, user_id, is_public_demo FROM bins WHERE id = ?").get(binId);
  assert.equal(row.organization_id, ORG);
  assert.equal(row.user_id, null);
  assert.equal(row.is_public_demo, 0);
  const orgUrl = `/api/me?organizationId=${ORG}`;
  const data = await (await account(await admitted(orgUrl))).json();
  assert.deepEqual(data.organizations, [ORG_ADMIN]);
  assert.deepEqual(data.bins.map((bin) => bin.binId), [binId]);
  assert.equal(data.canManage, true);
  assert.deepEqual((await (await account(await admitted("/api/me"))).json()).bins, []);
  assert.deepEqual(getOrganizations(event(orgUrl, { session }).request), []);

  grants = [ORG_MEMBER];
  const member = await admitted(orgUrl);
  assert.equal((await (await account(member)).json()).canManage, false);
  assert.equal(await canManageBin(db, member.request, binId, "", "requests.view"), true);
  assert.equal(await canManageBin(db, member.request, binId, "", "forwarding.edit"), false);
  assert.equal((await createBin(await admitted("/api/v1/bins", { method: "POST", input: payload }))).status, 403);
  assert.equal((await (await listBins(await admitted(`/api/v1/bins?organizationId=${ORG}`))).json()).bins[0].binId, binId);
  const unrelated = await admitted(`/api/v1/bins?organizationId=${OTHER_ORG}`);
  await assert.rejects(() => listBins(unrelated), { status: 403 });

  grants = [];
  const removed = await admitted(orgUrl);
  await assert.rejects(() => account(removed), { status: 403 });
  assert.equal(await canManageBin(db, removed.request, binId, "", "requests.view"), false);
});

test("confirmed move is atomic, revokes prior pathways, and preserves explicit data under the organization", async (t) => {
  const { sql, db, event } = fixture(t);
  const ownerProof = "old-inspector-token";
  const ownerHash = await sha256(ownerProof);
  sql.prepare(`INSERT INTO bins (id, name, owner_token_hash, created_at, expires_at, user_id, public_share_token,
    forwarding_enabled, forwarding_url, forwarding_auth_headers, forwarding_conditions)
    VALUES ('personal', 'Personal bin', ?, ?, '9999-12-31', 'owner', 'public-bin', 1, 'https://forward.invalid/path', '["X-Token"]', '[]')`)
    .run(ownerHash, NOW);
  sql.prepare(`INSERT INTO users (id,email,password_hash,password_salt,created_at)
    VALUES ('collaborator','previous@example.test','','',?)`).run(NOW);
  sql.prepare(`INSERT INTO bin_collaborators (id,bin_id,user_id,invited_by_user_id,permissions,created_at,updated_at)
    VALUES ('grant','personal','collaborator','owner','{"requests.view":true}',?,?)`).run(NOW, NOW);
  const capture = (id, publicToken) => sql.prepare(`INSERT INTO requests
    (id, bin_id, method, path, query, headers, body, created_at, size_bytes, public_share_token)
    VALUES (?, 'personal', 'POST', '/path', '{}', '{}', 'fixture body', ?, 20, ?)`).run(id, NOW, publicToken);
  capture("original", "public-request");
  const session = await createSession(db, "owner");
  const opts = { session, organizations: [ORG_ADMIN] };
  const path = "/api/v1/bins/personal/move";
  const inspect = event("/bin/personal", { headers: { authorization: `Bearer ${ownerProof}` } });
  assert.equal(await canManageBin(db, inspect.request, "personal", "", "requests.view"), true);
  const getReview = async () => (await (await previewMove(event(`${path}?organizationId=${ORG}`, opts))).json()).review;
  const confirm = (version) => confirmMove(event(path, { ...opts, method: "POST", input: { organizationId: ORG, version } }));
  const before = await getReview();
  assert.equal(before.captureCount, 1);
  assert.equal(before.collaboratorCount, 1);
  assert.equal(before.forwardingEnabled, true);
  assert.equal(before.publicSharingEnabled, true);
  assert.doesNotMatch(JSON.stringify(before), /forward\.invalid|X-Token|old-inspector-token/);

  db.beforeBatch = () => capture("arrived-during-move", null);
  assert.equal((await confirm(before.version)).status, 409);
  db.beforeBatch = undefined;
  assert.equal(sql.prepare("SELECT user_id FROM bins WHERE id = 'personal'").get().user_id, "owner");
  assert.equal(sql.prepare("SELECT COUNT(*) AS count FROM bin_collaborators").get().count, 1);
  assert.equal(sql.prepare("SELECT COUNT(*) AS count FROM audit_events").get().count, 0);

  const after = await getReview();
  assert.equal(after.captureCount, 2);
  assert.equal((await confirm(after.version)).status, 200);
  assert.equal((await confirm(after.version)).status, 200);
  const row = sql.prepare("SELECT * FROM bins WHERE id = 'personal'").get();
  assert.equal(row.organization_id, ORG);
  assert.equal(row.user_id, null);
  assert.notEqual(row.owner_token_hash, ownerHash);
  assert.equal(row.public_share_token, null);
  assert.equal(row.forwarding_enabled, 0);
  assert.equal(row.forwarding_url, null);
  assert.equal(row.forwarding_auth_headers, "[]");
  assert.equal(row.forwarding_conditions, "[]");
  assert.equal(sql.prepare("SELECT COUNT(*) AS count FROM bin_collaborators").get().count, 0);
  assert.equal(sql.prepare("SELECT COUNT(*) AS count FROM requests WHERE bin_id = 'personal' AND public_share_token IS NULL").get().count, 2);
  assert.equal(sql.prepare("SELECT COUNT(*) AS count FROM audit_events WHERE action = 'bin.move' AND owner_organization_id = ?").get(ORG).count, 1);
  assert.equal(await canManageBin(db, inspect.request, "personal", "", "requests.view"), false);
  assert.equal(await canManageBin(db, event(path, { session }).request, "personal", "", "requests.view"), false);
  assert.equal(await canManageBin(db, event(path, opts).request, "personal", "", "requests.view"), true);
  assert.equal(await canManageBin(db, event(path, opts).request, "personal", "", "sharing.edit"), false);
});
