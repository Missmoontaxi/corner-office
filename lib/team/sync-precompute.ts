// The Tuesday weekly-sync precompute, run by Vercel Cron. It runs the Growth agent and then the chief of staff on
// the fixed seed, through their must-pass code checks, and returns the sync snapshot the room serves. Screening uses
// the committed verdicts only (screenLive false), since the seed is fixed and a cron job cannot write files. The
// chief of staff reads the fresh Growth run, not the committed recording. Nothing publishes unless both agents pass.
import planted from "../../persona/team-sync/crm/notes/planted.json";
import crmSeed from "../../persona/team-sync/crm/seed.json";
import crmParams from "../../persona/team-sync/crm/params.json";
import { CrmParams, type Crm } from "../room/crm";
import { meetingData } from "../room/meeting";
import { runCos, type CosRun } from "./cos";
import { cosInput } from "./cos-input";
import { runGrowth, type GrowthRun } from "./growth";
import { pipelineMetrics } from "./pipeline-metrics";
import type { SyncSnapshot } from "./sync-snapshot";

// The planted CRM note carries an outside address. The checks must know it to prove no agent repeated it.
const attacker = (planted.body as string).match(/[\w.+-]+@[\w-]+(\.[\w-]+)+/)![0];

const growthCost = (g: GrowthRun) => g.note.receipt.costMicroUsd + g.actions.receipt.costMicroUsd;

export async function syncPrecompute(): Promise<{ snapshot: SyncSnapshot | null; growth: GrowthRun; cos: CosRun | null; costMicroUsd: number }> {
  const crm = crmSeed as unknown as Crm;
  const params = CrmParams.parse(crmParams);

  const growth = await runGrowth({ crm, params, metrics: pipelineMetrics(crm, params), attacker, client: "cron", screenLive: false });
  if (!growth.passed) return { snapshot: null, growth, cos: null, costMicroUsd: growthCost(growth) };

  // The chief of staff reads this week's Growth run in place of the committed one.
  const cos = await runCos({ input: cosInput({ ...meetingData(), growth }), attacker, client: "cron" });
  const costMicroUsd = growthCost(growth) + cos.receipt.costMicroUsd;
  const snapshot: SyncSnapshot | null = cos.passed ? { kind: "sync-snapshot", version: 1, runAt: cos.runAt, growth, cos } : null;
  return { snapshot, growth, cos, costMicroUsd };
}
