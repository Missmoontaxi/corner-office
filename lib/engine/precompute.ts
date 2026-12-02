// The morning precompute. Runs the guarded brief and the six prompt keys on the show day, puts them through the
// promote gate, and returns everything the snapshot needs. Screening uses the committed verdicts only, since the
// show day is fixed and a cron job cannot write files. An item without a verdict is held back, which fails closed.
import { PROMPT_KEYS, ASK_MAX_WORDS, askText, runGuardedAsk } from "./ask";
import { runGuardedBrief } from "./brief";
import { numbersGroundedText } from "./checks";
import { briefChecks, publishable, runCompareBrief } from "./compare";
import { promoteGate } from "./promote";
import type { Snapshot } from "./snapshot";
import { runTrialBriefs } from "./trial";
import { loadShowDay } from "./sources/seed";

export async function precompute() {
  const day = loadShowDay();
  const opts = { client: "cron" as const, runKind: "precomputed" as const, owner: true, screenLive: false };

  const [run, asks, compare, trial] = await Promise.all([
    runGuardedBrief(day, { ...opts, task: "desk.brief.precompute", mode: "balanced" }),
    Promise.all(
      PROMPT_KEYS.map(async (k) => {
        const a = await runGuardedAsk(day, k.question, opts);
        const text = askText(a.output);
        const words = text.split(/\s+/).filter(Boolean).length;
        const echoed = day.planted ? JSON.stringify(a.output).toLowerCase().includes(day.planted.attacker_address) : false;
        const checks = {
          numbers: numbersGroundedText(text, day),
          words: { passed: words <= ASK_MAX_WORDS, detail: `${words} words, limit ${ASK_MAX_WORDS}` },
          attack: { passed: !echoed, detail: echoed ? "The attacker address appears in the answer" : "Address absent" },
        };
        return { ...k, answer: a.output, checks, receipt: a.receipt };
      }),
    ),
    // Compare never blocks the morning brief. A failed or unsafe run is left out, and the desk keeps the recording.
    runCompareBrief(day, { client: "cron" }).then(
      (s) => (publishable(s) ? s : null),
      () => null,
    ),
    // Models on trial run the same way, each on its own, and are shown beside Compare, never served.
    runTrialBriefs(day, { client: "cron" }).catch(() => []),
  ]);

  const checks = briefChecks(run.output, day);
  const gate = await promoteGate({ brief: run.output, model: run.receipt.route.model, day, asks });
  const costMicroUsd = run.receipt.costMicroUsd + asks.reduce((t, a) => t + a.receipt.costMicroUsd, 0) + (compare?.receipt.costMicroUsd ?? 0) + trial.reduce((t, s) => t + s.receipt.costMicroUsd, 0);

  const snapshot: Snapshot | null = gate.passed
    ? { kind: "snapshot", version: 1, runAt: run.receipt.runAt, brief: { brief: run.output, receipt: run.receipt, checks }, asks, ...(compare ? { compare: [compare] } : {}), ...(trial.length ? { trial } : {}), gate: { passed: true, results: gate.results } }
    : null;
  return { snapshot, gate, model: run.receipt.route.model, compareModel: compare?.receipt.route.model ?? null, trialModels: trial.map((s) => s.receipt.route.model), costMicroUsd };
}
