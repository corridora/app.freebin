import { getUser } from "./auth.ts";
import { DEFAULT_STORAGE_LIMIT_BYTES } from "./retention.ts";
import { getOrganizations, selectWorkspace } from "./workspace.ts";
import { HttpError } from "../http.ts";

export const WORKSPACE_BIN_LIMIT = 5;

export async function loadWorkspaceAccount(db: D1Database | undefined, request: Request, url: URL) {
  const empty = { user: null, bins: [], apiKeys: [], organizations: [], organizationId: null, canManage: false };
  const sessionUser = db && await getUser(db, request);
  if (!db || !sessionUser) return empty;
  if (url.searchParams.getAll("organizationId").length > 1) throw new HttpError(400, "Select one workspace.");
  const organization = selectWorkspace(request, url.searchParams.get("organizationId"));
  const canManage = !organization || organization.role === "tenant_admin";
  const organizations = getOrganizations(request);
  const ownerColumn = organization ? "organization_id" : "user_id";
  const ownerId = organization?.id ?? sessionUser.id;
  const [usage, bins, apiKeys] = await Promise.all([
    db.prepare(`SELECT
      COALESCE((SELECT SUM(r.size_bytes) FROM requests r JOIN bins b ON b.id = r.bin_id WHERE b.${ownerColumn} = ?), 0) +
      COALESCE((SELECT SUM(ra.size_bytes) FROM replay_attempts ra JOIN bins b ON b.id = ra.bin_id WHERE b.${ownerColumn} = ?), 0) AS storageUsedBytes,
      (SELECT storage_limit_bytes FROM users WHERE id = ?) AS personalStorageLimit
    `).bind(ownerId, ownerId, sessionUser.id).first<{ storageUsedBytes: number; personalStorageLimit: number }>(),
    organization
      ? db.prepare(`SELECT b.id AS binId, b.name, b.created_at AS createdAt, b.organization_id AS organizationId,
          NULL AS ownerEmail, NULL AS publicShareToken, NULL AS permissions, ? AS isOwner, COUNT(r.id) AS interactionCount
        FROM bins b LEFT JOIN requests r ON r.bin_id = b.id
        WHERE b.organization_id = ? GROUP BY b.id ORDER BY lower(b.name), b.id
      `).bind(Number(canManage), ownerId).all()
      : db.prepare(`SELECT b.id AS binId, b.name, b.created_at AS createdAt,
          b.public_share_token AS publicShareToken, owner.email AS ownerEmail,
          CASE WHEN b.user_id = ? THEN 1 ELSE 0 END AS isOwner,
          bc.permissions, COUNT(r.id) AS interactionCount
        FROM bins b JOIN users owner ON owner.id = b.user_id
        LEFT JOIN bin_collaborators bc ON bc.bin_id = b.id AND bc.user_id = ?
        LEFT JOIN requests r ON r.bin_id = b.id
        WHERE b.organization_id IS NULL AND (b.user_id = ? OR bc.user_id = ?)
        GROUP BY b.id ORDER BY isOwner DESC, lower(owner.email), lower(b.name), b.id
      `).bind(ownerId, ownerId, ownerId, ownerId).all(),
    canManage ? db.prepare(`SELECT id, name, token_prefix AS prefix, created_at AS createdAt, last_used_at AS lastUsedAt
      FROM ${organization ? "organization_api_keys" : "api_keys"} WHERE ${ownerColumn} = ? ORDER BY created_at DESC
    `).bind(ownerId).all() : Promise.resolve({ results: [] }),
  ]);
  const storageUsedBytes = usage?.storageUsedBytes ?? 0;
  const storageLimitBytes = (!organization && usage?.personalStorageLimit) || DEFAULT_STORAGE_LIMIT_BYTES;
  return {
    user: { ...sessionUser, storageLimitBytes, storageUsedBytes }, bins: bins.results, apiKeys: apiKeys.results,
    organizations, organizationId: organization?.id ?? null, canManage,
    binLimit: WORKSPACE_BIN_LIMIT, keyLimit: 5, storageUsedBytes, storageLimitBytes,
  };
}
