import type { RequestHandler } from "../../../../context.ts";
import { getUser } from "../../../../domain/auth.ts";
import { createId, json, sha256 } from "../../../../domain/db.ts";
import { selectWorkspace } from "../../../../domain/workspace.ts";
import { HttpError } from "../../../../http.ts";

function keyWorkspace(request: Request, organizationId: unknown) {
  const organization = selectWorkspace(request, organizationId);
  if (organization && organization.role !== "tenant_admin") {
    throw new HttpError(403, "Only organization admins can manage API keys.");
  }
  return organization;
}

export const POST: RequestHandler = async ({ request, platform }) => {
  if (!platform?.env.DB)
    return json({ error: "Database unavailable" }, { status: 503 });
  const user = await getUser(platform.env.DB, request);
  if (!user) return json({ error: "Sign in required" }, { status: 401 });
  const input = (await request.json().catch(() => ({}))) as {
    name?: string;
    organizationId?: string | null;
  } | null;
  const organization = keyWorkspace(request, input?.organizationId);
  const token = organization ? `fb_org_${crypto.randomUUID()}` : `fb_${crypto.randomUUID()}`;
  const id = createId(16);
  const name =
    String(input?.name || "API key")
      .trim()
      .slice(0, 60) || "API key";
  const createdAt = new Date().toISOString();
  const prefix = token.slice(0, organization ? 12 : 8);
  const tokenHash = await sha256(token);
  const statement = organization
    ? platform.env.DB.prepare(`
        INSERT INTO organization_api_keys
          (id, organization_id, created_by_user_id, name, token_hash, token_prefix, created_at)
        SELECT ?, ?, ?, ?, ?, ?, ?
        WHERE (SELECT COUNT(*) FROM organization_api_keys WHERE organization_id = ?) < 5
      `).bind(id, organization.id, user.id, name, tokenHash, prefix, createdAt, organization.id)
    : platform.env.DB.prepare(`
        INSERT INTO api_keys (id, user_id, name, token_hash, token_prefix, created_at)
        SELECT ?, ?, ?, ?, ?, ?
        WHERE (SELECT COUNT(*) FROM api_keys WHERE user_id = ?) < 5
      `).bind(id, user.id, name, tokenHash, prefix, createdAt, user.id);
  const result = await statement.run();
  if (!result.meta.changes)
    return json(
      { error: "Each workspace can have at most 5 API keys" },
      { status: 409 },
    );
  return json(
    { key: { id, name, prefix, createdAt }, token },
    { status: 201 },
  );
};

export const GET: RequestHandler = async ({ request, platform, url }) => {
  if (!platform?.env.DB)
    return json({ error: "Database unavailable" }, { status: 503 });
  const user = await getUser(platform.env.DB, request);
  if (!user) return json({ error: "Sign in required" }, { status: 401 });
  if (url.searchParams.getAll("organizationId").length > 1) {
    return json({ error: "Select one workspace." }, { status: 400 });
  }
  const organization = keyWorkspace(request, url.searchParams.get("organizationId"));
  const keys = await platform.env.DB.prepare(organization
    ? `SELECT id, name, token_prefix AS prefix, created_at AS createdAt, last_used_at AS lastUsedAt
       FROM organization_api_keys WHERE organization_id = ? ORDER BY created_at DESC`
    : `SELECT id, name, token_prefix AS prefix, created_at AS createdAt, last_used_at AS lastUsedAt
       FROM api_keys WHERE user_id = ? ORDER BY created_at DESC`)
    .bind(organization?.id ?? user.id).all();
  return json({ keys: keys.results });
};

export const DELETE: RequestHandler = async ({ request, platform }) => {
  if (!platform?.env.DB)
    return json({ error: "Database unavailable" }, { status: 503 });
  const user = await getUser(platform.env.DB, request);
  if (!user) return json({ error: "Sign in required" }, { status: 401 });
  const input = (await request.json().catch(() => ({}))) as {
    id?: string;
    organizationId?: string | null;
  } | null;
  if (typeof input?.id !== "string" || !input.id) {
    return json({ error: "API key id required" }, { status: 400 });
  }
  const organization = keyWorkspace(request, input.organizationId);
  const result = await platform.env.DB.prepare(organization
    ? "DELETE FROM organization_api_keys WHERE id = ? AND organization_id = ?"
    : "DELETE FROM api_keys WHERE id = ? AND user_id = ?")
    .bind(input.id, organization?.id ?? user.id)
    .run();
  if (!result.meta.changes)
    return json({ error: "API key not found" }, { status: 404 });
  return json({ ok: true });
};
