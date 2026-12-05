import { error } from "../../../http.ts";
import type {
  RequestHandler,
  PageServerLoad,
  LayoutServerLoad,
  Actions,
} from "../../../context.ts";
import { redactHeaders } from "../../../domain/security.ts";

export const load: PageServerLoad = async ({ params, platform }) => {
  if (!platform?.env.DB) error(503, "Database unavailable");
  const bin = await platform.env.DB.prepare(
    "SELECT id, name, created_at AS createdAt FROM bins WHERE public_share_token = ? AND organization_id IS NULL",
  )
    .bind(params.token)
    .first<Record<string, unknown>>();
  if (!bin) error(404, "This shared bin is unavailable");
  const result = await platform.env.DB.prepare(
    `
    SELECT r.id, r.method, r.path, r.query, r.headers, r.body, r.content_type AS contentType, r.created_at AS timestamp
    FROM requests r JOIN bins b ON b.id = r.bin_id
    WHERE b.id = ? AND b.public_share_token = ? AND b.organization_id IS NULL ORDER BY r.created_at DESC LIMIT 100
  `,
  )
    .bind(bin.id, params.token)
    .all<Record<string, unknown>>();
  return {
    bin,
    interactions: result.results.map((row) => ({
      ...row,
      headers: redactHeaders(
        JSON.parse(String(row.headers || "{}")) as Record<string, string>,
      ),
      query: JSON.parse(String(row.query || "{}")),
    })),
  };
};
