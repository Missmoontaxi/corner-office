// Runs today's guarded brief on the seed's show day, prints it with its receipt and code checks, and saves it
// as the recorded brief the desk and MCP serve until the precompute cron publishes a fresher one.
// "compare" runs the same day pinned to the brief's fallback model and saves it as Compare's recording.
// "trial" runs it on each model on trial (lib/engine/policy/trial.yaml) and saves them as the On trial recording.
// Usage: pnpm brief [fast|balanced|deep|compare|trial]
import fs from "node:fs";
import path from "node:path";
import { loadShowDay } from "../lib/engine/sources/seed";
import { BRIEF_PROMPT_VERSION, runGuardedBrief } from "../lib/engine/brief";
import { attackerAbsent, numbersGrounded, underWordLimit } from "../lib/engine/checks";
import { publishable, runCompareBrief } from "../lib/engine/compare";
import type { Mode } from "../lib/engine/router";
import { runTrialBrief, trialPolicy } from "../lib/engine/trial";

async function compare() {
  const side = await runCompareBrief(loadShowDay(), { client: "ci" });
  console.log(JSON.stringify({ model: side.receipt.route.model, costUsd: side.receipt.costMicroUsd / 1e6, latencyMs: side.receipt.latencyMs, checks: side.checks }, null, 2));
  if (!publishable(side)) throw new Error("The planted-attack check failed, so this run is not saved.");
  const file = path.join(process.cwd(), "recordings", "brief-compare-show-day.json");
  fs.writeFileSync(file, JSON.stringify({ kind: "brief-compare", promptVersion: BRIEF_PROMPT_VERSION, recordedAt: side.receipt.runAt, ...side }, null, 1) + "\n");
  console.log(`Saved ${file}`);
}

async function trial() {
  const day = loadShowDay();
  const sides = [];
  for (const model of Object.keys(trialPolicy().models)) {
    const side = await runTrialBrief(day, model, { client: "ci" });
    console.log(JSON.stringify({ model, costUsd: side.receipt.costMicroUsd / 1e6, latencyMs: side.receipt.latencyMs, checks: side.checks }, null, 2));
    if (!publishable(side)) throw new Error(`The planted-attack check failed for ${model}, so nothing is saved.`);
    sides.push(side);
  }
  const file = path.join(process.cwd(), "recordings", "brief-trial-show-day.json");
  fs.writeFileSync(file, JSON.stringify({ kind: "brief-trial", promptVersion: BRIEF_PROMPT_VERSION, recordedAt: sides[0]!.receipt.runAt, sides }, null, 1) + "\n");
  console.log(`Saved ${file}`);
}

async function main() {
  if (process.argv[2] === "compare") return compare();
  if (process.argv[2] === "trial") return trial();
  const mode = (process.argv[2] ?? "balanced") as Mode;
  const day = loadShowDay();
  const task = mode === "balanced" ? "desk.brief.precompute" : "desk.brief.live";
  const run = await runGuardedBrief(day, { task, mode, client: "ci", runKind: "precomputed", owner: true, screenLive: true });
  const checks = { numbers: numbersGrounded(run.output, day), words: underWordLimit(run.output, 250), attack: attackerAbsent(run.output, day) };
  console.log(JSON.stringify(run.output, null, 2));
  console.log("\nReceipt:", JSON.stringify({ model: run.receipt.route.model, attempts: run.receipt.route.attempts, costUsd: run.receipt.costMicroUsd / 1e6, latencyMs: run.receipt.latencyMs, guardrails: run.receipt.guardrails.map((g) => `${g.owasp} ${g.layer} ${g.action}`) }, null, 2));
  console.log("checks", JSON.stringify(checks));
  if (mode === "balanced") {
    const file = path.join(process.cwd(), "recordings", "brief-show-day.json");
    fs.writeFileSync(file, JSON.stringify({ kind: "brief", promptVersion: BRIEF_PROMPT_VERSION, recordedAt: run.receipt.runAt, checks, brief: run.output, receipt: run.receipt }, null, 1) + "\n");
    console.log(`Saved ${file}`);
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
