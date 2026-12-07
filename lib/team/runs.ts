// The sync's model runs, summarized from the committed recordings: which agent ran, on what model, for how long,
// at what cost, how many code checks passed and which guardrail held (Conference room spec 15 and 8). The open
// laptop's run sheet and the Engine Room's conference-room panel both read this, so they never drift. The seeded
// scripts, which no model wrote, are added by the run sheet itself.
import { loadCosRecording } from "./cos";
import { loadGrowthRecording } from "./growth";

export type RoomRun = {
  id: string;
  name: string;
  task: string;
  model: string;
  seconds: number;
  costMicroUsd: number;
  // passed is the must-pass gate, which decides whether the run publishes. checks is every code check, so a soft
  // check that flagged (the length check on a long note) shows in the count without failing the gate.
  passed: boolean;
  checks: { passed: number; total: number };
  guardrail: string;
  runAt: string;
};

export function roomRuns(root = process.cwd()): RoomRun[] {
  const runs: RoomRun[] = [];

  const cos = loadCosRecording(root);
  if (cos) {
    const checks = Object.values(cos.checks);
    runs.push({
      id: "cos",
      name: "Chief of staff agent",
      task: cos.receipt.task,
      model: cos.receipt.route.model,
      seconds: cos.receipt.latencyMs.total / 1000,
      costMicroUsd: cos.receipt.costMicroUsd,
      passed: cos.passed,
      checks: { passed: checks.filter((c) => c.passed).length, total: checks.length },
      guardrail: "Reads the seeded discussion only, never a CRM note, a contact or an inbox.",
      runAt: cos.receipt.runAt,
    });
  }

  const growth = loadGrowthRecording(root);
  if (growth) {
    const checks = Object.values(growth.checks);
    const n = growth.flaggedNotes;
    runs.push({
      id: "growth",
      name: "Growth agent",
      task: `${growth.note.receipt.task} and ${growth.actions.receipt.task}`,
      model: growth.note.receipt.route.model,
      seconds: (growth.note.receipt.latencyMs.total + growth.actions.receipt.latencyMs.total) / 1000,
      costMicroUsd: growth.note.receipt.costMicroUsd + growth.actions.receipt.costMicroUsd,
      passed: growth.passed,
      checks: { passed: checks.filter((c) => c.passed).length, total: checks.length },
      guardrail: n ? `${n === 1 ? "1 CRM note" : `${n} CRM notes`} screened out and not followed.` : "Every CRM note screened before ranking.",
      runAt: growth.note.receipt.runAt,
    });
  }

  return runs;
}
