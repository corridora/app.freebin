import { readFileSync } from "node:fs";

export function trafficRoutes(
  input,
  { mode, coverage = 0.8, limit = 10 } = {},
) {
  if (
    !["hard", "soft"].includes(mode) ||
    !(coverage > 0 && coverage <= 1) ||
    !Number.isInteger(limit) ||
    limit < 1
  )
    throw new Error("Invalid route-selection policy");
  if (
    !input.source ||
    !input.start ||
    !input.end ||
    !Array.isArray(input.routes)
  )
    throw new Error("RUM export requires source, start, end, routes");
  const start = Date.parse(input.start),
    end = Date.parse(input.end);
  if (!Number.isFinite(start) || !Number.isFinite(end) || start >= end)
    throw new Error("Invalid RUM time window");
  const grouped = new Map();
  for (const row of input.routes.filter((r) => r.mode === mode)) {
    if (
      !row.route?.startsWith("/") ||
      /[?#]/.test(row.route) ||
      !Number.isSafeInteger(row.views) ||
      row.views < 0
    )
      throw new Error("Invalid RUM route count");
    grouped.set(row.route, (grouped.get(row.route) || 0) + row.views);
  }
  const ranked = [...grouped]
    .map(([route, views]) => ({ route, views }))
    .sort((a, b) => b.views - a.views || a.route.localeCompare(b.route));
  const total = ranked.reduce((sum, r) => sum + r.views, 0);
  if (!total)
    throw new Error("No measured traffic for selected navigation mode");
  let count = 0;
  const selected = [];
  for (const row of ranked) {
    selected.push(row);
    count += row.views;
    if (count / total >= coverage || selected.length === limit) break;
  }
  return {
    source: input.source,
    start: input.start,
    end: input.end,
    mode,
    selected,
    coverage: count / total,
    coverageMet: count / total >= coverage,
    note: "Templates require a safe concrete fixture URL; view counts are not vital-event counts.",
  };
}

if (process.argv[1] === import.meta.filename) {
  if (!process.argv[2])
    throw new Error("Usage: npm run perf:routes -- rum-export.json hard|soft");
  console.log(
    JSON.stringify(
      trafficRoutes(JSON.parse(readFileSync(process.argv[2], "utf8")), {
        mode: process.argv[3],
      }),
      null,
      2,
    ),
  );
}
