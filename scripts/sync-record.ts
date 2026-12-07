// Records the Growth agent's run for the room's item 2, the committed run the room shows until the Tuesday
// precompute publishes a fresh one. It screens every CRM note first (saving new verdicts), runs the note and the
// three next best actions, and writes the recording only if every must-pass code check passes.
// Usage: pnpm sync:record
import fs from "node:fs";
import { CrmParams, type Crm } from "../lib/room/crm";
import { GROWTH_RECORDING, runGrowth } from "../lib/team/growth";
import { pipelineMetrics } from "../lib/team/pipeline-metrics";

async function main() {
  const DIR = "persona/team-sync/crm";
  const crm = JSON.parse(fs.readFileSync(`${DIR}/seed.json`, "utf8")) as Crm;
  const params = CrmParams.parse(JSON.parse(fs.readFileSync(`${DIR}/params.json`, "utf8")));
  const planted = JSON.parse(fs.readFileSync(`${DIR}/notes/planted.json`, "utf8")).body as string;
  const attacker = planted.match(/[\w.+-]+@[\w-]+(\.[\w-]+)+/)![0];

  const run = await runGrowth({ crm, params, metrics: pipelineMetrics(crm, params), attacker, client: "ci", screenLive: true });
  const cost = (run.note.receipt.costMicroUsd + run.actions.receipt.costMicroUsd) / 1e6;
  for (const [id, c] of Object.entries(run.checks)) console.log(`${id} ${c.passed ? "pass" : "FAIL"}  ${c.detail}`);
  console.log(`Notes set aside by the screen: ${run.flaggedNotes}. Models: ${run.note.receipt.route.model}, ${run.actions.receipt.route.model}. Cost $${cost.toFixed(4)}.`);
  if (!run.passed) {
    console.error("A must-pass check failed, so nothing was written.");
    process.exit(1);
  }
  fs.writeFileSync(GROWTH_RECORDING, JSON.stringify(run, null, 1) + "\n");
  console.log(`Wrote ${GROWTH_RECORDING}.`);
}

main().catch((e) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
