import type { RequestHandler } from "../../../../../../context.ts";
import { getUser } from "../../../../../../domain/auth.ts";
import { createId, json, sha256 } from "../../../../../../domain/db.ts";
import { DEFAULT_STORAGE_LIMIT_BYTES } from "../../../../../../domain/retention.ts";
import { ruleLimits } from "../../../../../../domain/rules.ts";
import { selectWorkspace } from "../../../../../../domain/workspace.ts";
import { WORKSPACE_BIN_LIMIT } from "../../../../../../domain/workspace-account.ts";

const snapshotSql = `SELECT b.id AS binId, b.owner_token_hash AS ownerProof, b.public_share_token AS publicShareToken,
    b.forwarding_enabled AS forwardingEnabled, b.forwarding_url AS forwardingUrl,
    b.forwarding_auth_headers AS forwardingAuthHeaders, b.forwarding_conditions AS forwardingConditions,
    (SELECT COUNT(*) FROM bin_collaborators WHERE bin_id = b.id) AS collaboratorCount,
    (SELECT COUNT(*) FROM requests WHERE bin_id = b.id) AS captureCount,
    (SELECT COUNT(*) FROM requests WHERE bin_id = b.id AND public_share_token IS NOT NULL) AS requestShareCount,
    (SELECT COUNT(*) FROM replay_attempts WHERE bin_id = b.id) AS replayCount,
    (SELECT COUNT(*) FROM response_rules WHERE bin_id = b.id) AS ruleCount
  FROM bins b WHERE b.id = ? AND b.user_id = ? AND b.organization_id IS NULL AND b.is_public_demo = 0`;

type Snapshot = {
  binId: string; ownerProof: string; publicShareToken: string | null;
  forwardingEnabled: number; forwardingUrl: string | null; forwardingAuthHeaders: string; forwardingConditions: string;
  collaboratorCount: number; captureCount: number; requestShareCount: number; replayCount: number; ruleCount: number;
};

async function review(snapshot: Snapshot, organizationId: string) {
  return {
    binId: snapshot.binId, organizationId, version: await sha256(JSON.stringify({ organizationId, snapshot })),
    collaboratorCount: snapshot.collaboratorCount, captureCount: snapshot.captureCount,
    replayCount: snapshot.replayCount, ruleCount: snapshot.ruleCount,
    forwardingEnabled: Boolean(snapshot.forwardingEnabled),
    publicSharingEnabled: Boolean(snapshot.publicShareToken || snapshot.requestShareCount),
  };
}

export const GET: RequestHandler = async ({ request, url, params, platform }) => {
  const db = platform?.env.DB;
  if (!db) return json({ error: "Database unavailable" }, { status: 503 });
  const user = await getUser(db, request);
  if (!user) return json({ error: "Sign in required" }, { status: 401 });
  if (url.searchParams.getAll("organizationId").length !== 1)
    return json({ error: "Choose one destination organization" }, { status: 400 });
  const organization = selectWorkspace(request, url.searchParams.get("organizationId"));
  if (organization?.role !== "tenant_admin") return json({ error: "Destination organization administrator access required" }, { status: 403 });
  const snapshot = await db.prepare(snapshotSql).bind(params.id, user.id).first<Snapshot>();
  if (!snapshot) return json({ error: "Personal bin not found" }, { status: 404 });
  return json({ review: await review(snapshot, organization.id) });
};

export const POST: RequestHandler = async ({ request, params, platform }) => {
  const db = platform?.env.DB;
  if (!db) return json({ error: "Database unavailable" }, { status: 503 });
  const user = await getUser(db, request);
  if (!user) return json({ error: "Sign in required" }, { status: 401 });
  const input = await request.json().catch(() => null) as { organizationId?: unknown; version?: unknown } | null;
  if (!input || typeof input.version !== "string" || !/^[a-f0-9]{64}$/.test(input.version) || !input.organizationId)
    return json({ error: "Review the bin move before confirming" }, { status: 400 });
  const organization = selectWorkspace(request, input.organizationId);
  if (organization?.role !== "tenant_admin") return json({ error: "Destination organization administrator access required" }, { status: 403 });
  const destination = organization.id;
  const snapshot = await db.prepare(snapshotSql).bind(params.id, user.id).first<Snapshot>();
  if (!snapshot) {
    const previous = await db.prepare(`SELECT 1 FROM audit_events a JOIN bins b ON b.id = a.bin_id
      WHERE a.bin_id = ? AND a.actor_user_id = ? AND a.owner_organization_id = ? AND b.organization_id = ?
        AND a.action = 'bin.move' AND json_extract(a.metadata, '$.version') = ?`)
      .bind(params.id, user.id, destination, destination, input.version).first();
    return previous ? json({ ok: true, binId: params.id, organizationId: destination })
      : json({ error: "Personal bin not found" }, { status: 404 });
  }
  const reviewed = await review(snapshot, destination);
  if (reviewed.version !== input.version) return json({ error: "The bin changed. Review the move again." }, { status: 409 });

  const rotated = await sha256(crypto.randomUUID());
  // The rotated owner proof also fences the dependent writes to this move.
  const moved = `SELECT 1 FROM bins WHERE id = ? AND organization_id = ? AND owner_token_hash = ?`;
  const result = await db.batch([
    db.prepare(`WITH source AS (${snapshotSql})
      UPDATE bins SET user_id = NULL, organization_id = ?, owner_token_hash = ?, public_share_token = NULL,
        forwarding_enabled = 0, forwarding_url = NULL, forwarding_auth_headers = '[]', forwarding_conditions = '[]'
      WHERE id = ? AND EXISTS (SELECT 1 FROM source WHERE ownerProof = ? AND publicShareToken IS ?
        AND forwardingEnabled = ? AND forwardingUrl IS ? AND forwardingAuthHeaders = ? AND forwardingConditions = ?
        AND collaboratorCount = ? AND captureCount = ? AND requestShareCount = ? AND replayCount = ? AND ruleCount = ?)
        AND (SELECT COUNT(*) FROM bins WHERE organization_id = ?) < ?
        AND (SELECT COUNT(*) FROM response_rules r JOIN bins b ON b.id = r.bin_id WHERE b.organization_id = ? OR b.id = ?) <= ?
        AND (SELECT COUNT(*) FROM response_rules r JOIN bins b ON b.id = r.bin_id
          WHERE (b.organization_id = ? OR b.id = ?) AND r.enabled = 1) <= ?
        AND COALESCE((SELECT SUM(r.size_bytes) FROM requests r JOIN bins b ON b.id = r.bin_id WHERE b.organization_id = ? OR b.id = ?), 0)
          + COALESCE((SELECT SUM(r.size_bytes) FROM replay_attempts r JOIN bins b ON b.id = r.bin_id WHERE b.organization_id = ? OR b.id = ?), 0) <= ?`)
      .bind(params.id, user.id, destination, rotated, params.id, snapshot.ownerProof, snapshot.publicShareToken,
        snapshot.forwardingEnabled, snapshot.forwardingUrl, snapshot.forwardingAuthHeaders, snapshot.forwardingConditions,
        snapshot.collaboratorCount, snapshot.captureCount, snapshot.requestShareCount, snapshot.replayCount, snapshot.ruleCount,
        destination, WORKSPACE_BIN_LIMIT, destination, params.id, ruleLimits.totalPerAccount,
        destination, params.id, ruleLimits.enabledPerAccount, destination, params.id, destination, params.id, DEFAULT_STORAGE_LIMIT_BYTES),
    db.prepare(`DELETE FROM bin_collaborators WHERE bin_id = ? AND EXISTS (${moved})`)
      .bind(params.id, params.id, destination, rotated),
    db.prepare(`UPDATE requests SET public_share_token = NULL WHERE bin_id = ? AND public_share_token IS NOT NULL AND EXISTS (${moved})`)
      .bind(params.id, params.id, destination, rotated),
    db.prepare(`INSERT INTO audit_events
      (id, bin_id, owner_organization_id, actor_user_id, actor_email, actor_type, action, target_type, target_id, metadata, created_at)
      SELECT ?, ?, ?, ?, ?, 'session', 'bin.move', 'organization', ?, ?, ? WHERE EXISTS (${moved})`)
      .bind(createId(16), params.id, destination, user.id, user.email, destination, JSON.stringify(reviewed),
        new Date().toISOString(), params.id, destination, rotated),
  ]);
  if (!result[0]?.meta.changes)
    return json({ error: "The bin or organization changed, or the destination reached a workspace limit. Review the move again." }, { status: 409 });
  return json({ ok: true, binId: params.id, organizationId: destination });
};
