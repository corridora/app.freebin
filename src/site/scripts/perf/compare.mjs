import { readFileSync } from "node:fs";
import { analyze } from "./statistics.mjs";
if (!process.argv[2])
  throw new Error("Usage: npm run perf:compare -- comparison.json");
const report = analyze(JSON.parse(readFileSync(process.argv[2], "utf8")));
console.log(JSON.stringify(report, null, 2));
if (report.decision !== "eligible") process.exitCode = 2;
