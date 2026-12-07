// Builds item 3's committed snapshot from one eval run: the gate verdict for the open-weight candidate and its
// rollout scorecard, side by side with production on the same run. Pure, so the script and the tests share it. The
// gate computer and the scorecard do the counting; this only packages their output for the room.
import { admitToCompare, type AdmissionPolicy, type CaseResult } from "./admission";
import { buildScorecard, type EvalResult, type Role } from "./scorecard";
import type { Criterion } from "./lib";
import type { OpenWeightsRecord } from "../lib/team/open-weights";

export function buildAdmissionRecord(
  results: CaseResult[],
  opts: {
    candidate: string;
    incumbent: string;
    policy: AdmissionPolicy;
    rubric: Criterion[];
    roleOf: (model: string) => Role;
    judgeOf: (model: string) => string;
    runAt: string;
    report: string;
    judgesCalibrated: boolean;
  },
): OpenWeightsRecord {
  const verdict = admitToCompare(results, opts.candidate, opts.policy, { incumbent: opts.incumbent });
  const mustPass = verdict.thresholds.find((t) => t.id === "must-pass");
  if (mustPass?.clears == null || mustPass.bar == null) throw new Error("The must-pass threshold is missing its counts.");

  const full = buildScorecard(results as unknown as EvalResult[], opts.rubric, {
    runAt: opts.runAt,
    judgesCalibrated: opts.judgesCalibrated,
    roleOf: opts.roleOf,
    judgeOf: opts.judgeOf,
  });
  const scorecard = full.models.find((m) => m.model === opts.candidate);
  if (!scorecard) throw new Error(`No scorecard row for ${opts.candidate} in this run.`);

  return {
    kind: "open-weights-admission",
    runAt: opts.runAt,
    report: opts.report,
    policyVersion: verdict.policyVersion,
    candidate: opts.candidate,
    incumbent: opts.incumbent,
    judge: opts.judgeOf(opts.candidate),
    judgesCalibrated: opts.judgesCalibrated,
    summary: {
      cases: verdict.cases,
      mustPassRows: opts.policy.compare.must_pass.length,
      clearedCases: mustPass.clears,
      barCases: mustPass.bar,
      admitted: verdict.pass,
    },
    scorecard,
  };
}
