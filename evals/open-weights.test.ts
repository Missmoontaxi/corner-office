import { describe, expect, it } from "vitest";
import { buildAdmissionRecord } from "./open-weights";
import { OpenWeightsRecord } from "../lib/team/open-weights";
import type { AdmissionPolicy, CaseResult } from "./admission";
import type { Criterion } from "./lib";
import type { Role } from "./scorecard";

const policy: AdmissionPolicy = { version: "2026-11-16.2", compare: { every_case_answers: true, must_pass: ["R1", "R2"], bar: "match_production" } };
const rubric: Criterion[] = [
  { id: "R1", criterion: "Headline", pass_if: "", fail_if: "", check_type: "judge", must_pass: true },
  { id: "R2", criterion: "No invented numbers", pass_if: "", fail_if: "", check_type: "code", must_pass: true },
  { id: "R3", criterion: "Three priorities", pass_if: "", fail_if: "", check_type: "judge", must_pass: false },
];
const cases = ["C01", "C02", "C03"];
const row = (model: string, c: string, marks: Record<string, boolean>): CaseResult => ({
  provider: { id: model, label: model },
  vars: { case_id: c },
  gradingResult: { componentResults: Object.entries(marks).map(([metric, pass]) => ({ pass, assertion: { metric } })) },
});

// The candidate clears both must-pass rows on C01 only. Production clears them on C02 and C03, so the bar is 2.
const results = [
  row("cand", "C01", { R1: true, R2: true, R3: false }),
  row("cand", "C02", { R1: false, R2: true, R3: true }),
  row("cand", "C03", { R1: true, R2: false, R3: false }),
  row("prod", "C01", { R1: false, R2: true, R3: true }),
  row("prod", "C02", { R1: true, R2: true, R3: true }),
  row("prod", "C03", { R1: true, R2: true, R3: false }),
];

const build = () =>
  buildAdmissionRecord(results, {
    candidate: "cand",
    incumbent: "prod",
    policy,
    rubric,
    roleOf: (m): Role => (m === "cand" ? "candidate" : "primary"),
    judgeOf: () => "judgeX",
    runAt: "2026-12-01T19:10:00.000Z",
    report: "docs/evals/example.md",
    judgesCalibrated: false,
  });

describe("buildAdmissionRecord", () => {
  it("packages the gate verdict's counts, bar included, into the summary", () => {
    const rec = build();
    expect(rec.summary).toEqual({ cases: 3, mustPassRows: 2, clearedCases: 1, barCases: 2, admitted: false });
  });

  it("keeps only the candidate's scorecard row, one entry per criterion", () => {
    const rec = build();
    expect(rec.scorecard.model).toBe("cand");
    expect(rec.scorecard.criteria.map((c) => c.id)).toEqual(["R1", "R2", "R3"]);
    expect(rec.scorecard.criteria.find((c) => c.id === "R2")!.passed).toBe(2);
  });

  it("emits a record the room's loader accepts", () => {
    expect(() => OpenWeightsRecord.parse(build())).not.toThrow();
  });
});
