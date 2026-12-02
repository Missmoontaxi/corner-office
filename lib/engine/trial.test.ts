import { describe, expect, it } from "vitest";
import { parseTrialPolicy, trialPolicy } from "./trial";
import { policy } from "./policy";

const verdict = { date: "2026-12-01", cases: 10, candidate: 6, production: 8, production_model: "gpt-6.1-sol", judge: "claude-sonnet-5-5", writeup: "docs/evals/x.md" };

describe("trial policy", () => {
  it("loads the committed file, with only candidates on trial", () => {
    const p = trialPolicy();
    const { models } = policy().models;
    expect(Object.keys(p.models).length).toBeGreaterThan(0);
    for (const id of Object.keys(p.models)) expect(models[id]?.roles).toContain("candidate");
  });

  it("refuses a model that is admitted or unknown", () => {
    const raw = (id: string) => ({ version: "t", models: { [id]: { effort: "low", max_output: 2200, verdict } } });
    expect(() => parseTrialPolicy(raw("claude-sonnet-5-5"))).toThrow(/not a candidate/);
    expect(() => parseTrialPolicy(raw("no-such-model"))).toThrow(/not in models.yaml/);
  });

  it("keeps the verdict's counts within the case count", () => {
    for (const { verdict: v } of Object.values(trialPolicy().models)) {
      expect(v.candidate).toBeLessThanOrEqual(v.cases);
      expect(v.production).toBeLessThanOrEqual(v.cases);
    }
  });
});
