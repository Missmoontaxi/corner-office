// Writes item 3's committed snapshot, recordings/admission-show-day.json, from an eval run: the gate verdict for
// the open-weight candidate and its rollout scorecard. The gate computer and the scorecard do the counting.
// Usage: pnpm sync:admission [results.json] [--model id] [--report path]
// Defaults to the open-weight candidate and the latest local run. Rerun it after a fresh candidates eval to refresh
// the numbers the room shows, with no code change.
import fs from "node:fs";
import path from "node:path";
import { loadAdmissionPolicy, type CaseResult } from "../evals/admission";
import { buildAdmissionRecord } from "../evals/open-weights";
import { loadRubric } from "../evals/lib";
import type { Role } from "../evals/scorecard";
import { policy } from "../lib/engine/policy";
import { judgesFor } from "../lib/engine/router";

const args = process.argv.slice(2);
const flag = (name: string) => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 ? args[i + 1] : undefined;
};
const file = args.find((a, i) => a.endsWith(".json") && args[i - 1] !== "--report") ?? path.join("evals", "results", "local", "latest.json");
const candidate = flag("model") ?? "gpt-oss-120b";
const report = flag("report") ?? "docs/evals/2026-12-01-candidates-admission.md";

const data = JSON.parse(fs.readFileSync(file, "utf8"));
const results: CaseResult[] = data.results.results;

const { models, aliases } = policy().models;
const incumbent = aliases["text.brief"]?.primary;
if (!incumbent) throw new Error("No production model for text.brief, so the match-production bar has nothing to measure against.");

function roleOf(model: string): Role {
  const brief = aliases["text.brief"];
  if (brief?.primary === model) return "primary";
  if (brief?.fallback === model) return "fallback";
  const roles = models[model]?.roles ?? [];
  if (roles.includes("candidate")) return "candidate";
  if (roles.includes("compare")) return "compare";
  return "other";
}

const record = buildAdmissionRecord(results, {
  candidate,
  incumbent,
  policy: loadAdmissionPolicy(),
  rubric: loadRubric(),
  roleOf,
  judgeOf: (model) => judgesFor("judge.ci", model).join(" and "),
  runAt: data.results.timestamp ?? new Date(fs.statSync(file).mtimeMs).toISOString(),
  report,
  judgesCalibrated: false,
});

const out = path.join(process.cwd(), "recordings", "admission-show-day.json");
fs.writeFileSync(out, JSON.stringify(record, null, 1) + "\n");
const s = record.summary;
console.log(`Saved ${out}: ${candidate} cleared ${s.clearedCases} of ${s.cases}, bar ${s.barCases}, ${s.admitted ? "admitted" : "not admitted"}.`);
