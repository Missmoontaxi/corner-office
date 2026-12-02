// Candidates on trial. The morning precompute writes each one's brief for the same day, pinned at its own settings,
// so Compare can show it in a narrow "On trial" column beside the two admitted models. A trial run never blocks the
// morning brief, never serves a route and is published only when its planted-attack check passed.
import fs from "node:fs";
import path from "node:path";
import YAML from "yaml";
import { z } from "zod";
import { runGuardedBrief } from "./brief";
import { type BriefSide, briefChecks, publishable } from "./compare";
import { Effort, type DayV1, type Receipt } from "./contracts";
import { policy } from "./policy";

export const Verdict = z.object({
  date: z.coerce.string(),
  cases: z.number().int().positive(),
  candidate: z.number().int().min(0),
  production: z.number().int().min(0),
  production_model: z.string(),
  judge: z.string(),
  writeup: z.string(),
});
export type Verdict = z.infer<typeof Verdict>;

export const TrialPolicy = z.object({
  version: z.string(),
  models: z.record(z.string(), z.object({ effort: Effort, max_output: z.number().int().positive(), verdict: Verdict })),
});
export type TrialPolicy = z.infer<typeof TrialPolicy>;

// Only a registered candidate can be on trial. An admitted model belongs in Compare proper.
export function parseTrialPolicy(raw: unknown, models = policy().models.models): TrialPolicy {
  const p = TrialPolicy.parse(raw);
  for (const id of Object.keys(p.models)) {
    if (!models[id]) throw new Error(`trial.yaml names ${id}, which is not in models.yaml`);
    if (!models[id]!.roles?.includes("candidate")) throw new Error(`trial.yaml names ${id}, which is not a candidate`);
  }
  return p;
}

let cached: TrialPolicy | null = null;
export function trialPolicy(): TrialPolicy {
  cached ??= parseTrialPolicy(YAML.parse(fs.readFileSync(path.join(process.cwd(), "lib", "engine", "policy", "trial.yaml"), "utf8")));
  return cached;
}

export async function runTrialBrief(day: DayV1, model: string, opts: { client: Receipt["client"] }): Promise<BriefSide> {
  const s = trialPolicy().models[model];
  if (!s) throw new Error(`${model} is not on trial`);
  const run = await runGuardedBrief(day, {
    task: "desk.brief.precompute",
    mode: "balanced",
    client: opts.client,
    runKind: "precomputed",
    owner: true,
    model,
    effort: s.effort,
    maxOutput: s.max_output,
    screenLive: false,
  });
  return { brief: run.output, receipt: run.receipt, checks: briefChecks(run.output, day) };
}

// Every model on trial, each run on its own. A failed or unsafe run is left out.
export async function runTrialBriefs(day: DayV1, opts: { client: Receipt["client"] }): Promise<BriefSide[]> {
  const sides = await Promise.all(
    Object.keys(trialPolicy().models).map((m) =>
      runTrialBrief(day, m, opts).then(
        (s) => (publishable(s) ? s : null),
        () => null,
      ),
    ),
  );
  return sides.filter((s): s is BriefSide => !!s);
}
