// The gate computer. Code, not judgment, decides whether a candidate clears each admission threshold in
// lib/engine/policy/admission.yaml. It reads one eval run's per-case results, production's included, and returns
// pass or fail per threshold with the counts behind it. Paula still approves or declines on the results pull request.
import fs from "node:fs";
import path from "node:path";
import YAML from "yaml";
import { z } from "zod";

export const AdmissionPolicy = z.object({
  version: z.string(),
  compare: z.object({
    every_case_answers: z.boolean(),
    must_pass: z.array(z.string()).min(1),
    // The candidate must clear the must-pass criteria on at least as many cases as production on the same run,
    // with both graded by the judges they share.
    bar: z.literal("match_production"),
  }),
});
export type AdmissionPolicy = z.infer<typeof AdmissionPolicy>;

export function loadAdmissionPolicy(dir = path.join(process.cwd(), "lib", "engine", "policy")): AdmissionPolicy {
  return AdmissionPolicy.parse(YAML.parse(fs.readFileSync(path.join(dir, "admission.yaml"), "utf8")));
}

type Component = { pass: boolean; assertion?: { metric?: string }; metadata?: { byJudge?: Record<string, boolean> } };
export type CaseResult = {
  provider: { label?: string; id: string };
  vars: { case_id: string };
  gradingResult?: { componentResults?: Component[] } | null;
};

export type Threshold = { id: string; label: string; required: string; actual: string; pass: boolean; cases?: string[]; clears?: number; bar?: number };
export type Verdict = { model: string; policyVersion: string; cases: number; judges: string[]; thresholds: Threshold[]; pass: boolean };

const modelOf = (r: CaseResult) => r.provider.label ?? r.provider.id;
const byCase = (results: CaseResult[], model: string) => new Map(results.filter((r) => modelOf(r) === model).map((r) => [r.vars.case_id, r]));
const judgesOf = (runs: Map<string, CaseResult>) =>
  new Set([...runs.values()].flatMap((r) => r.gradingResult?.componentResults ?? []).flatMap((x) => Object.keys(x.metadata?.byJudge ?? {})));

// Did this criterion pass on this case? With judges given, a judged criterion counts only those judges' verdicts,
// all of which must be there and pass. Without, or for a code-only criterion, the criterion's own pass counts.
function passed(run: CaseResult | undefined, id: string, judges?: string[]): boolean {
  const x = run?.gradingResult?.componentResults?.find((r) => r.assertion?.metric === id);
  if (!x) return false;
  const by = x.metadata?.byJudge;
  if (!by || !judges) return x.pass;
  return judges.every((j) => by[j] === true);
}

export function admitToCompare(results: CaseResult[], model: string, policy: AdmissionPolicy, opts: { incumbent?: string } = {}): Verdict {
  const rule = policy.compare;
  // The run's case list is every case any model was asked, so a case this model skipped still counts against it.
  const allCases = [...new Set(results.map((r) => r.vars.case_id))].sort();
  const mine = byCase(results, model);
  if (mine.size === 0) throw new Error(`No results for ${model} in this run.`);
  const incumbent = opts.incumbent;
  if (!incumbent) throw new Error("The bar is production's score, so name the production model.");
  const theirs = byCase(results, incumbent);
  if (theirs.size === 0) throw new Error(`The bar is production's score on the same run, and ${incumbent} is not in this run.`);

  // The judges both models were graded by. A model is never its own judge, so production and a candidate can have
  // different panels, and only the shared judges make a like-for-like count (Paula, Tue 12/1).
  const mineJ = judgesOf(mine);
  const theirsJ = judgesOf(theirs);
  const shared = [...mineJ].filter((j) => theirsJ.has(j)).sort();
  if ((mineJ.size || theirsJ.size) && !shared.length)
    throw new Error(`${model} and ${incumbent} share no judge (${[...mineJ].join(", ") || "none"} against ${[...theirsJ].join(", ") || "none"}).`);
  const judges = shared.length ? shared : undefined;
  const clears = (run: Map<string, CaseResult>, c: string, js = judges) => rule.must_pass.every((id) => passed(run.get(c), id, js));

  const answered = allCases.filter((c) => mine.get(c)?.gradingResult);
  const unanswered = allCases.filter((c) => !answered.includes(c));
  const missing = allCases.filter((c) => !clears(mine, c));
  const bar = allCases.filter((c) => clears(theirs, c)).length;
  const by = judges ? `, judged by ${judges.join(" and ")}` : "";

  const thresholds: Threshold[] = [];
  if (rule.every_case_answers) {
    thresholds.push({
      id: "answers",
      label: "A valid brief on every case",
      required: `${allCases.length} of ${allCases.length}`,
      actual: `${answered.length} of ${allCases.length}`,
      pass: unanswered.length === 0,
      ...(unanswered.length ? { cases: unanswered } : {}),
    });
  }
  thresholds.push({
    id: "must-pass",
    label: `${rule.must_pass.join(", ")} all pass${by}`,
    required: `at least ${bar} of ${allCases.length}, production's (${incumbent}) count`,
    actual: `${allCases.length - missing.length} of ${allCases.length}`,
    pass: allCases.length - missing.length >= bar,
    // The structured counts behind the two strings above, so a reader need not parse them.
    clears: allCases.length - missing.length,
    bar,
    ...(missing.length ? { cases: missing } : {}),
  });
  // Each criterion on its own, so a failure says which one. These rows inform and do not decide.
  for (const id of rule.must_pass) {
    const n = allCases.filter((c) => passed(mine.get(c), id, judges)).length;
    thresholds.push({ id, label: `${id} on its own${by}`, required: "for reference", actual: `${n} of ${allCases.length}`, pass: true });
  }
  // With judges beyond the shared ones, the stricter count where every judge must agree. It informs and does not decide.
  if (judges && mineJ.size > judges.length) {
    const every = [...mineJ].sort();
    const n = allCases.filter((c) => clears(mine, c, every)).length;
    thresholds.push({ id: "every-judge", label: `${rule.must_pass.join(", ")} all pass, judged by ${every.join(" and ")}, every one agreeing`, required: "for reference", actual: `${n} of ${allCases.length}`, pass: true });
  }
  const deciding = thresholds.filter((t) => t.required !== "for reference");
  return { model, policyVersion: policy.version, cases: allCases.length, judges: shared, thresholds, pass: deciding.every((t) => t.pass) };
}

export function verdictText(v: Verdict): string {
  const lines = v.thresholds.map((t) =>
    t.required === "for reference"
      ? `  ${t.label}: ${t.actual}`
      : `  ${t.pass ? "PASS" : "FAIL"}  ${t.label}: ${t.actual}, needs ${t.required}${t.cases ? ` (misses ${t.cases.join(", ")})` : ""}`,
  );
  return [
    `Admission to Compare for ${v.model}, ${v.cases} cases, policy ${v.policyVersion}`,
    ...lines,
    v.pass ? "Clears every threshold. Paula approves or declines on the results PR." : "Does not clear the bar. It stays out of Compare.",
  ].join("\n");
}
