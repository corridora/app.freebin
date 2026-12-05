import { z } from "zod";

const timestamp = z.iso
  .datetime({ offset: true })
  .transform((value) => new Date(value).toISOString());
const bodyPath = z
  .string()
  .min(1)
  .max(200)
  .regex(/^[A-Za-z0-9_-]+(?:\.[A-Za-z0-9_-]+)*$/);
export const requestFilters = z
  .object({
    binId: z.string().min(1).max(200).optional(),
    binName: z
      .string()
      .min(1)
      .max(200)
      .describe("Exact bin name. Duplicate names require binId instead.")
      .optional(),
    method: z
      .string()
      .min(1)
      .max(32)
      .transform((value) => value.toUpperCase())
      .optional(),
    path: z.string().max(2000).describe("Exact captured path").optional(),
    since: timestamp
      .describe(
        "Inclusive capture time, ISO 8601 with timezone. Resolve today in the user's timezone.",
      )
      .optional(),
    until: timestamp
      .describe("Exclusive capture time, ISO 8601 with timezone")
      .optional(),
    remoteAddress: z
      .string()
      .min(1)
      .max(200)
      .describe(
        "Exact recorded source address; a public NAT address does not identify a local process.",
      )
      .optional(),
    header: z
      .object({ name: z.string().min(1).max(200), value: z.string().max(2000) })
      .describe(
        "Exact header value; header name is case insensitive. Use an explicit environment header to identify development traffic.",
      )
      .optional(),
    bodyContains: z
      .string()
      .min(1)
      .max(2000)
      .describe(
        "Case-sensitive literal substring in stored, uncompressed text bodies",
      )
      .optional(),
    bodyJson: z
      .object({
        path: bodyPath,
        equals: z.union([
          z.string().max(2000),
          z.number().finite(),
          z.boolean(),
          z.null(),
        ]),
      })
      .describe(
        "Typed equality at a JSON dot path, e.g. data.status = success. Invalid JSON, missing fields and encoded bodies do not match.",
      )
      .optional(),
    forwardStatus: z
      .enum(["not_attempted", "pending", "delivered", "failed"])
      .describe(
        "Latest automatic forwarding result; delivered means HTTP 2xx. Does not include CLI local-forward or replays.",
      )
      .optional(),
  })
  .strict()
  .superRefine((value, ctx) => {
    if (value.binId && value.binName)
      ctx.addIssue({
        code: "custom",
        message: "Use binId or binName, not both",
      });
    if (value.since && value.until && value.since >= value.until)
      ctx.addIssue({ code: "custom", message: "since must be before until" });
  });

export const searchRequestsInput = z.strictObject({
  filters: requestFilters.default({}),
  limit: z.number().int().min(1).max(50).default(20),
  offset: z.number().int().min(0).max(100_000).default(0),
});
export const summarizeRequestsInput = z.strictObject({
  filters: requestFilters.default({}),
  groupBy: z
    .array(z.enum(["bin", "method", "remoteAddress", "forwardStatus"]))
    .min(1)
    .max(4)
    .refine(
      (values) => new Set(values).size === values.length,
      "Grouping dimensions must be unique",
    )
    .default(["bin", "method"]),
  limit: z.number().int().min(1).max(100).default(100),
  offset: z.number().int().min(0).max(100_000).default(0),
});

type Filters = z.infer<typeof requestFilters>;
type BindValue = string | number | null;
const from = "FROM requests r JOIN bins b ON b.id = r.bin_id";
// Gzip captures are stored as base64. Never mistake the encoded representation for body content.
const encoded = "substr(COALESCE(r.body, ''), 1, 15) = 'freebin:base64:'";
const plainBody = `CASE WHEN NOT (${encoded}) THEN r.body END`;
const jsonBody = `CASE WHEN json_valid(${plainBody}) THEN ${plainBody} ELSE 'null' END`;
const forwardStatus = "COALESCE(r.forward_status, 'not_attempted')";
const scopeNote =
  "Counts cover currently retained captures in owned bins, not lifetime traffic. Source addresses may identify a NAT/proxy, not a local process. Forwarding status is the latest automatic attempt; delivered means HTTP 2xx. CLI local-forward outcomes are not recorded by this server.";

async function where(
  db: D1Database,
  userId: string,
  filters: Filters,
  includeBody = true,
) {
  const clauses = ["b.user_id = ?"];
  const values: BindValue[] = [userId];
  function add(sql: string, value: BindValue) {
    clauses.push(sql);
    values.push(value);
  }
  if (filters.binName) {
    const bins = await db
      .prepare("SELECT id FROM bins WHERE user_id = ? AND name = ? LIMIT 2")
      .bind(userId, filters.binName)
      .all();
    if (!bins.results.length)
      throw new Error("Bin not found or not owned by this account");
    if (bins.results.length > 1)
      throw new Error(
        "Multiple owned bins have this name; use list_bins and specify binId",
      );
    add("b.name = ?", filters.binName);
  }
  if (filters.binId) {
    if (
      !(await db
        .prepare("SELECT id FROM bins WHERE user_id = ? AND id = ?")
        .bind(userId, filters.binId)
        .first())
    )
      throw new Error("Bin not found or not owned by this account");
    add("b.id = ?", filters.binId);
  }
  if (filters.method) add("r.method = ?", filters.method);
  if (filters.path !== undefined) add("r.path = ?", filters.path);
  if (filters.since) add("r.created_at >= ?", filters.since);
  if (filters.until) add("r.created_at < ?", filters.until);
  if (filters.remoteAddress) add("r.remote_address = ?", filters.remoteAddress);
  if (filters.forwardStatus) add(`${forwardStatus} = ?`, filters.forwardStatus);
  if (filters.header) {
    clauses.push(
      "EXISTS (SELECT 1 FROM json_each(CASE WHEN json_valid(r.headers) THEN r.headers ELSE '{}' END) h WHERE lower(h.key) = lower(?) AND h.value = ?)",
    );
    values.push(filters.header.name, filters.header.value);
  }
  if (includeBody && filters.bodyContains)
    add(`instr(${plainBody}, ?) > 0`, filters.bodyContains);
  if (includeBody && filters.bodyJson) {
    const { path, equals } = filters.bodyJson;
    const sqlPath =
      "$" +
      path
        .split(".")
        .map((part) => (/^\d+$/.test(part) ? `[${Number(part)}]` : `.${part}`))
        .join("");
    const type =
      equals === null
        ? "null"
        : typeof equals === "boolean"
          ? equals
            ? "true"
            : "false"
          : typeof equals === "number"
            ? "number"
            : "text";
    clauses.push(
      `json_type(${jsonBody}, ?) ${type === "number" ? "IN ('integer', 'real')" : "= ?"}`,
    );
    values.push(sqlPath);
    if (type !== "number") values.push(type);
    if (equals !== null) {
      clauses.push(`json_extract(${jsonBody}, ?) = ?`);
      values.push(
        sqlPath,
        typeof equals === "boolean" ? Number(equals) : equals,
      );
    }
  }
  return { sql: `WHERE ${clauses.join(" AND ")}`, values };
}

async function coverage(db: D1Database, userId: string, filters: Filters) {
  if (!filters.bodyContains && !filters.bodyJson) return undefined;
  const query = await where(db, userId, filters, false);
  const result = await db
    .prepare(
      `SELECT COUNT(*) AS candidateRequests, COALESCE(SUM(CASE WHEN ${encoded} THEN 1 ELSE 0 END), 0) AS excludedEncodedRequests ${from} ${query.sql}`,
    )
    .bind(...query.values)
    .first();
  return {
    ...result,
    note: "Body filters inspect complete stored plain text, not truncated previews. Encoded (gzip) bodies are excluded; do not interpret their contents as non-matches.",
  };
}

export async function searchRequests(
  db: D1Database,
  userId: string,
  input: z.infer<typeof searchRequestsInput>,
) {
  const { filters, limit, offset } = input;
  const query = await where(db, userId, filters);
  const count = await db
    .prepare(`SELECT COUNT(*) AS total ${from} ${query.sql}`)
    .bind(...query.values)
    .first<{ total: number }>();
  const rows = await db
    .prepare(
      `SELECT r.id AS requestId, b.id AS binId, b.name AS binName, r.method, r.path,
    r.remote_address AS remoteAddress, r.created_at AS timestamp, r.content_type AS contentType,
    r.size_bytes AS sizeBytes, ${encoded} AS bodyEncoded, ${forwardStatus} AS forwardStatus,
    r.forward_status_code AS forwardStatusCode, r.forward_error AS forwardError,
    r.forwarded_at AS forwardedAt, r.forward_duration_ms AS forwardDurationMs
    ${from} ${query.sql} ORDER BY r.created_at DESC, r.id DESC LIMIT ? OFFSET ?`,
    )
    .bind(...query.values, limit, offset)
    .all();
  const total = Number(count?.total || 0);
  return {
    filters,
    total,
    limit,
    offset,
    hasMore: offset + rows.results.length < total,
    requests: rows.results,
    bodyFilterCoverage: await coverage(db, userId, filters),
    scopeNote,
  };
}

export async function summarizeRequests(
  db: D1Database,
  userId: string,
  input: z.infer<typeof summarizeRequestsInput>,
) {
  const { filters, groupBy, limit, offset } = input;
  const query = await where(db, userId, filters);
  const dimensions = {
    bin: { select: "b.id AS binId, b.name AS binName", group: "b.id, b.name" },
    method: { select: "r.method", group: "r.method" },
    remoteAddress: {
      select: "r.remote_address AS remoteAddress",
      group: "r.remote_address",
    },
    forwardStatus: {
      select: `${forwardStatus} AS forwardStatus`,
      group: forwardStatus,
    },
  };
  const select = groupBy.map((key) => dimensions[key].select).join(", ");
  const group = groupBy.map((key) => dimensions[key].group).join(", ");
  const metrics = `COUNT(*) AS requestCount, COALESCE(SUM(r.size_bytes), 0) AS sizeBytes,
    MIN(r.created_at) AS firstRequestAt, MAX(r.created_at) AS lastRequestAt,
    COALESCE(SUM(CASE WHEN ${encoded} THEN 1 ELSE 0 END), 0) AS encodedBodyCount,
    COALESCE(SUM(CASE WHEN json_valid(${plainBody}) THEN 1 ELSE 0 END), 0) AS jsonBodyCount,
    COALESCE(SUM(CASE WHEN r.forward_status = 'delivered' THEN 1 ELSE 0 END), 0) AS forwardingDelivered,
    COALESCE(SUM(CASE WHEN r.forward_status = 'failed' THEN 1 ELSE 0 END), 0) AS forwardingFailed,
    COALESCE(SUM(CASE WHEN r.forward_status = 'pending' THEN 1 ELSE 0 END), 0) AS forwardingPending,
    COALESCE(SUM(CASE WHEN r.forward_status IS NULL THEN 1 ELSE 0 END), 0) AS forwardingNotAttempted`;
  const totals = await db
    .prepare(`SELECT ${metrics} ${from} ${query.sql}`)
    .bind(...query.values)
    .first();
  const count = await db
    .prepare(
      `SELECT COUNT(*) AS total FROM (SELECT 1 ${from} ${query.sql} GROUP BY ${group})`,
    )
    .bind(...query.values)
    .first<{ total: number }>();
  const rows = await db
    .prepare(
      `SELECT ${select}, ${metrics} ${from} ${query.sql} GROUP BY ${group} ORDER BY requestCount DESC, ${group} LIMIT ? OFFSET ?`,
    )
    .bind(...query.values, limit, offset)
    .all();
  const totalGroups = Number(count?.total || 0);
  return {
    filters,
    groupBy,
    totals,
    totalGroups,
    limit,
    offset,
    hasMore: offset + rows.results.length < totalGroups,
    groups: rows.results,
    bodyFilterCoverage: await coverage(db, userId, filters),
    scopeNote,
  };
}
