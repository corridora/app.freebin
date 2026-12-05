import type {
  RequestHandler,
  PageServerLoad,
  LayoutServerLoad,
  Actions,
} from "../../../../../../context.ts";
import { canManageBin } from "../../../../../../domain/auth.ts";
import { bearer, json } from "../../../../../../domain/db.ts";

export const GET: RequestHandler = async ({
  request,
  params,
  platform,
  url,
}) => {
  if (!platform?.env.DB)
    return json({ error: "Database unavailable" }, { status: 503 });
  if (
    !(await canManageBin(
      platform.env.DB,
      request,
      params.id,
      bearer(request),
      "audit.view",
    ))
  )
    return json({ error: "Forbidden" }, { status: 403 });
  const limit = Math.min(
    Math.max(Number(url.searchParams.get("limit")) || 100, 1),
    500,
  );
  const rows = await platform.env.DB.prepare(
    `SELECT a.id, a.actor_email AS actorEmail, a.actor_type AS actorType,
    a.action, a.target_type AS targetType, a.target_id AS targetId, a.metadata, a.created_at AS createdAt
    FROM audit_events a JOIN bins b ON b.id = a.bin_id
    WHERE a.bin_id = ? AND a.owner_organization_id IS b.organization_id
    ORDER BY a.created_at DESC, a.id DESC LIMIT ?`,
  )
    .bind(params.id, limit)
    .all<Record<string, unknown>>();
  return json({
    events: rows.results.map((row) => ({
      ...row,
      metadata: JSON.parse(String(row.metadata || "{}")),
    })),
    limit,
  });
};
