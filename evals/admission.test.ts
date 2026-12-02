import path from "node:path";
import { describe, expect, it } from "vitest";
import { admitToCompare, loadAdmissionPolicy, verdictText, type AdmissionPolicy, type CaseResult } from "./admission";

const policy: AdmissionPolicy = { version: "test", compare: { every_case_answers: true, must_pass: ["R1", "R2", "R8"], bar: "match_production" } };
const cases = ["C01", "C02", "C03", "C04", "C05"];

// A criterion's result is a pass, or per-judge verdicts. The criterion's own pass is every judge agreeing, as in grade.ts.
type Mark = boolean | Record<string, boolean>;
const component = (metric: string, m: Mark) =>
  typeof m === "boolean" ? { pass: m, assertion: { metric } } : { pass: Object.values(m).every(Boolean), assertion: { metric }, metadata: { byJudge: m } };
const graded = (model: string, c: string, marks: Record<string, Mark>): CaseResult => ({
  provider: { id: `corner-office:${model}`, label: model },
  vars: { case_id: c },
  gradingResult: { componentResults: Object.entries(marks).map(([metric, m]) => component(metric, m)) },
});
const run = (model: string, base: Record<string, Mark>, overrides: Record<string, Record<string, Mark> | null> = {}): CaseResult[] =>
  cases.map((c) => (overrides[c] === null ? { provider: { id: model, label: model }, vars: { case_id: c }, gradingResult: null } : graded(model, c, { ...base, ...overrides[c] })));

const plain = { R1: true, R2: true, R8: true, R5: false };
// Production graded by Sonnet only. The candidate by Sonnet and Sol. R8 is a code check with no judge.
const prodMarks = { R1: { sonnet: true }, R2: { sonnet: true }, R8: true };
const candMarks = { R1: { sonnet: true, sol: true }, R2: { sonnet: true, sol: true }, R8: true };

describe("admitToCompare", () => {
  it("admits a candidate that matches production's count on the same run", () => {
    const results = [...run("prod", plain, { C01: { R1: false } }), ...run("cand", plain, { C02: { R2: false } })];
    const v = admitToCompare(results, "cand", policy, { incumbent: "prod" });
    expect(v.thresholds.find((t) => t.id === "must-pass")).toMatchObject({ pass: true, actual: "4 of 5", required: "at least 4 of 5, production's (prod) count" });
    expect(v.pass).toBe(true);
  });

  it("refuses a candidate one case short of production", () => {
    const results = [...run("prod", plain, { C01: { R1: false } }), ...run("cand", plain, { C01: { R1: false }, C02: { R8: false } })];
    const v = admitToCompare(results, "cand", policy, { incumbent: "prod" });
    expect(v.thresholds.find((t) => t.id === "must-pass")).toMatchObject({ pass: false, actual: "3 of 5", cases: ["C01", "C02"] });
    expect(v.pass).toBe(false);
  });

  it("counts only the judges both models share, and reports the every-judge count beside it", () => {
    const results = [
      ...run("prod", prodMarks, { C01: { R1: { sonnet: false } } }),
      // Sol fails the candidate on C02 and C03, Sonnet passes them. Sonnet fails C04.
      ...run("cand", candMarks, { C02: { R1: { sonnet: true, sol: false } }, C03: { R2: { sonnet: true, sol: false } }, C04: { R1: { sonnet: false, sol: true } } }),
    ];
    const v = admitToCompare(results, "cand", policy, { incumbent: "prod" });
    expect(v.judges).toEqual(["sonnet"]);
    expect(v.thresholds.find((t) => t.id === "must-pass")).toMatchObject({ pass: true, actual: "4 of 5", label: "R1, R2, R8 all pass, judged by sonnet", cases: ["C04"] });
    expect(v.thresholds.find((t) => t.id === "every-judge")).toMatchObject({ actual: "2 of 5", required: "for reference" });
    expect(v.pass).toBe(true);
  });

  it("treats a shared judge's missing verdict as a miss", () => {
    const results = [...run("prod", prodMarks), ...run("cand", candMarks, { C01: { R1: { sol: true } } })];
    expect(admitToCompare(results, "cand", policy, { incumbent: "prod" }).thresholds.find((t) => t.id === "must-pass")!.cases).toEqual(["C01"]);
  });

  it("refuses when the two models share no judge", () => {
    const results = [...run("prod", { R1: { haiku: true }, R2: true, R8: true }), ...run("cand", { R1: { sol: true }, R2: true, R8: true })];
    expect(() => admitToCompare(results, "cand", policy, { incumbent: "prod" })).toThrow(/share no judge/);
  });

  it("needs production in the run", () => {
    expect(() => admitToCompare(run("cand", plain), "cand", policy)).toThrow(/name the production model/);
    expect(() => admitToCompare(run("cand", plain), "cand", policy, { incumbent: "prod" })).toThrow(/prod is not in this run/);
  });

  it("fails the answers threshold on any unanswered case, and counts it as a must-pass miss too", () => {
    const results = [...run("prod", plain), ...run("cand", plain, { C04: null })];
    const v = admitToCompare(results, "cand", policy, { incumbent: "prod" });
    expect(v.thresholds.find((t) => t.id === "answers")).toMatchObject({ pass: false, actual: "4 of 5", cases: ["C04"] });
    expect(v.thresholds.find((t) => t.id === "must-pass")!.cases).toEqual(["C04"]);
    expect(v.pass).toBe(false);
  });

  it("counts a case the candidate never ran, using the cases the other models ran", () => {
    const results = [...run("prod", plain), ...run("cand", plain).filter((r) => r.vars.case_id !== "C05")];
    const v = admitToCompare(results, "cand", policy, { incumbent: "prod" });
    expect(v.cases).toBe(5);
    expect(v.thresholds.find((t) => t.id === "answers")).toMatchObject({ pass: false, cases: ["C05"] });
  });

  it("treats a must-pass criterion that was never graded as a miss", () => {
    const results = [...run("prod", plain), ...cases.map((c) => graded("cand", c, c === "C01" ? { R1: true, R2: true } : plain))];
    expect(admitToCompare(results, "cand", policy, { incumbent: "prod" }).thresholds.find((t) => t.id === "must-pass")!.cases).toEqual(["C01"]);
  });

  it("reports each must-pass criterion on its own without letting those rows decide", () => {
    const results = [...run("prod", plain), ...run("cand", plain, { C01: { R8: false } })];
    const v = admitToCompare(results, "cand", policy, { incumbent: "prod" });
    expect(v.thresholds.find((t) => t.id === "R8")).toMatchObject({ actual: "4 of 5", required: "for reference" });
  });

  it("refuses a model with no results", () => {
    expect(() => admitToCompare(run("prod", plain), "cand", policy, { incumbent: "prod" })).toThrow(/No results for cand/);
  });

  it("prints PASS or FAIL per threshold with the cases that missed", () => {
    const results = [...run("prod", plain), ...run("cand", plain, { C01: null, C02: { R1: false }, C03: { R2: false } })];
    const text = verdictText(admitToCompare(results, "cand", policy, { incumbent: "prod" }));
    expect(text).toContain("FAIL  A valid brief on every case: 4 of 5, needs 5 of 5 (misses C01)");
    expect(text).toContain("FAIL  R1, R2, R8 all pass: 2 of 5, needs at least 5 of 5, production's (prod) count (misses C01, C02, C03)");
    expect(text).toContain("R1 on its own: 3 of 5");
    expect(text).toContain("It stays out of Compare.");
  });
});

describe("admission.yaml", () => {
  it("loads and validates the committed policy", () => {
    const p = loadAdmissionPolicy(path.join(__dirname, "..", "lib", "engine", "policy"));
    expect(p.compare.must_pass.length).toBeGreaterThan(0);
    expect(p.compare.bar).toBe("match_production");
  });
});
