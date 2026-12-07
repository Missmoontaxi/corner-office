// A dry run of the Tuesday weekly-sync precompute (issue #30). Runs the Growth agent and then the chief of staff on
// the fixed seed, through their must-pass code checks, exactly as the cron does, prints each agent's model, cost and
// gate, and publishes nothing. The room keeps serving the committed recordings until a real cron run publishes.
// Usage: pnpm sync:precompute
import { syncPrecompute } from "../lib/team/sync-precompute";

const usd = (micro: number) => `$${(micro / 1e6).toFixed(4)}`;

function gate(checks: Record<string, { passed: boolean; detail: string }>) {
  for (const [id, c] of Object.entries(checks)) console.log(`  ${c.passed ? "pass" : "FAIL"}  ${id}  ${c.detail}`);
}

syncPrecompute()
  .then((r) => {
    const growthCost = r.growth.note.receipt.costMicroUsd + r.growth.actions.receipt.costMicroUsd;
    console.log(`Growth agent on ${r.growth.note.receipt.route.model}, ${usd(growthCost)}`);
    gate(r.growth.checks);
    if (r.cos) {
      console.log(`Chief of staff on ${r.cos.receipt.route.model}, ${usd(r.cos.receipt.costMicroUsd)}`);
      gate(r.cos.checks);
    } else {
      console.log("Chief of staff did not run, since the Growth agent failed a must-pass check.");
    }
    console.log(`Total ${usd(r.costMicroUsd)}.`);
    console.log(r.snapshot ? "Both agents passed. A real cron run would publish this sync." : "A must-pass check failed. The cron would keep the committed recordings up.");
  })
  .catch((e) => {
    console.error(e);
    process.exit(1);
  });
