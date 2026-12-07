import { describe, expect, it } from "vitest";
import { ADMISSION, openWeights } from "./open-weights";

describe("the committed admission snapshot", () => {
  it("parses and names the open-weight candidate the gate turned away", () => {
    expect(openWeights.kind).toBe("open-weights-admission");
    expect(openWeights.candidate).toBe("gpt-oss-120b");
    expect(openWeights.summary.admitted).toBe(false);
  });

  it("derives the slim summary the chief of staff and the preset facts read", () => {
    expect(ADMISSION).toEqual({
      candidate: "gpt-oss-120b",
      report: "docs/evals/2026-12-01-candidates-admission.md",
      cases: 10,
      must_pass_rows: 5,
      cleared_cases: 2,
      bar_cases: 8,
      admitted: false,
    });
  });

  it("carries one scorecard row per rubric criterion, with the must-pass set matching the summary", () => {
    const c = openWeights.scorecard.criteria;
    expect(c).toHaveLength(11);
    expect(c.filter((x) => x.mustPass).map((x) => x.id)).toEqual(["R1", "R2", "R8", "R9", "R11"]);
    expect(c.filter((x) => x.mustPass)).toHaveLength(ADMISSION.must_pass_rows);
    expect(c.every((x) => x.passed >= 0 && x.passed <= openWeights.summary.cases)).toBe(true);
  });

  it("clears fewer cases than the bar, which is why it was not admitted", () => {
    expect(openWeights.summary.clearedCases).toBeLessThan(openWeights.summary.barCases);
  });
});
