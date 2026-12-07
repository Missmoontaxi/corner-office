import { describe, expect, it } from "vitest";
import { roomRuns } from "./runs";

describe("the sync's run summary", () => {
  const runs = roomRuns();
  const byId = (id: string) => runs.find((r) => r.id === id)!;

  it("summarizes the chief of staff and Growth agent runs from the recordings", () => {
    expect(runs.map((r) => r.id)).toEqual(["cos", "growth"]);
    for (const r of runs) {
      expect(r.model).toBe("claude-sonnet-5-5");
      expect(r.costMicroUsd).toBeGreaterThan(0);
      expect(r.seconds).toBeGreaterThan(0);
      // The must-pass gate passed on the show day, even where a soft check flagged (Growth's length check).
      expect(r.passed).toBe(true);
      expect(r.checks.passed).toBeLessThanOrEqual(r.checks.total);
      expect(r.checks.total).toBeGreaterThan(0);
    }
  });

  it("names the Growth agent's screened CRM note as its guardrail", () => {
    expect(byId("growth").guardrail).toMatch(/CRM note/);
    expect(byId("cos").guardrail).toMatch(/never a CRM note/);
  });
});
