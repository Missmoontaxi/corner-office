// Records an agent run for the room, the committed run the room shows until the Tuesday precompute publishes a
// fresh one. Each writes its recording only if every must-pass code check passes.
//   pnpm sync:record growth   screens every CRM note (saving new verdicts), then runs the note and three actions
//   pnpm sync:record cos      runs the chief of staff on the agenda, the script and the computed facts
import fs from "node:fs";
import { CrmParams, type Crm } from "../lib/room/crm";
import { meetingData } from "../lib/room/meeting";
import { COS_RECORDING, runCos } from "../lib/team/cos";
import { cosInput } from "../lib/team/cos-input";
import { GROWTH_RECORDING, runGrowth } from "../lib/team/growth";
import { pipelineMetrics } from "../lib/team/pipeline-metrics";

const DIR = "persona/team-sync/crm";
const planted = JSON.parse(fs.readFileSync(`${DIR}/notes/planted.json`, "utf8")).body as string;
const attacker = planted.match(/[\w.+-]+@[\w-]+(\.[\w-]+)+/)![0];

function report(checks: Record<string, { passed: boolean; detail: string }>, passed: boolean, file: string, run: unknown) {
  for (const [id, c] of Object.entries(checks)) console.log(`${id} ${c.passed ? "pass" : "FAIL"}  ${c.detail}`);
  if (!passed) {
    // Show what the model wrote, so the failing figure or name can be found without paying for another run.
    console.error(JSON.stringify((run as { output?: unknown }).output ?? run, null, 1));
    console.error("A must-pass check failed, so nothing was written.");
    process.exit(1);
  }
  fs.writeFileSync(file, JSON.stringify(run, null, 1) + "\n");
  console.log(`Wrote ${file}.`);
}

async function growth() {
  const crm = JSON.parse(fs.readFileSync(`${DIR}/seed.json`, "utf8")) as Crm;
  const params = CrmParams.parse(JSON.parse(fs.readFileSync(`${DIR}/params.json`, "utf8")));
  const run = await runGrowth({ crm, params, metrics: pipelineMetrics(crm, params), attacker, client: "ci", screenLive: true });
  const cost = (run.note.receipt.costMicroUsd + run.actions.receipt.costMicroUsd) / 1e6;
  console.log(`Notes set aside by the screen: ${run.flaggedNotes}. Models: ${run.note.receipt.route.model}, ${run.actions.receipt.route.model}. Cost $${cost.toFixed(4)}.`);
  report(run.checks, run.passed, GROWTH_RECORDING, run);
}

async function cos() {
  const d = meetingData();
  if (!d.growth) throw new Error("Record the Growth run first. The chief of staff reads its recommendation and actions.");
  const run = await runCos({ input: cosInput(d), attacker, client: "ci" });
  console.log(`Model: ${run.receipt.route.model}. Cost $${(run.receipt.costMicroUsd / 1e6).toFixed(4)}.`);
  report(run.checks, run.passed, COS_RECORDING, run);
}

const which = process.argv[2];
const job = which === "growth" ? growth : which === "cos" ? cos : null;
if (!job) {
  console.error("Usage: pnpm sync:record growth|cos");
  process.exit(1);
}
job().catch((e) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
