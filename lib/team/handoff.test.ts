import { describe, expect, it } from "vitest";
import data from "../../persona/team-sync/handoff.json";
import { Handoff, handoff, sentences } from "./handoff";

describe("handoff questions and answers", () => {
  it("holds Paula's ten questions in order, each with an answer", () => {
    expect(handoff.questions.map((q) => q.id)).toEqual(["Q1", "Q2", "Q3", "Q4", "Q5", "Q6", "Q7", "Q8", "Q9", "Q10"]);
    for (const q of handoff.questions) expect(q.answer.length).toBeGreaterThan(40);
    expect(handoff.questions[7]!.ask).toBe("Who owns this after builder handoff, what is needed immediately, and what rotates when?");
  });

  it("covers all six lenses and links every question to a real artifact", () => {
    expect(new Set(handoff.questions.map((q) => q.lens)).size).toBe(6);
    const ids = handoff.artifacts.map((a) => a.id);
    for (const q of handoff.questions) for (const a of q.artifacts) expect(ids).toContain(a);
  });

  it("keeps the answers short enough for the room", () => {
    for (const q of handoff.questions) expect(sentences(q.answer)).toBeLessThanOrEqual(6);
  });

  it("carries the kill criteria with Paula's cost ceiling", () => {
    expect(handoff.kill.cost_ceiling_usd_per_brief).toBe(0.25);
    expect(handoff.kill.criteria.map((c) => c.id)).toEqual(["privacy", "cost", "value"]);
    expect(handoff.kill.criteria[1]!.trigger).toContain("$0.25");
  });

  it("rejects a dash, a missing question mark or an unknown artifact", () => {
    const bad = (f: (d: typeof data) => void) => {
      const d = structuredClone(data);
      f(d);
      return Handoff.safeParse(d).success;
    };
    expect(bad(() => {})).toBe(true);
    expect(bad((d) => (d.questions[0]!.answer = "We pin versions \u2014 always."))).toBe(false);
    expect(bad((d) => (d.questions[1]!.ask = "What goes in and out."))).toBe(false);
    expect(bad((d) => (d.questions[2]!.artifacts = ["nowhere"]))).toBe(false);
  });
});
