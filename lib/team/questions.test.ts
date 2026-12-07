import { describe, expect, it } from "vitest";
import { meetingData } from "../room/meeting";
import { fillPresets } from "./questions";

describe("preset questions", () => {
  const d = meetingData();

  it("gives three answered questions on each of the three items", () => {
    expect(d.presets.items.map((i) => i.id)).toEqual(["I1", "I2", "I3"]);
    for (const it of d.presets.items) expect(it.questions, it.id).toHaveLength(3);
  });

  it("fills every placeholder and never writes an en or em dash", () => {
    for (const it of d.presets.items)
      for (const q of it.questions) {
        expect(q.answer, q.ask).not.toMatch(/\{/);
        expect(q.ask).not.toMatch(/[–—]/);
        expect(q.answer).not.toMatch(/[–—]/);
      }
  });

  it("grounds the numbers it states in the computed facts", () => {
    const i1 = d.presets.items.find((i) => i.id === "I1")!;
    const ready = d.handoff.artifacts.filter((a) => a.status === "Ready").length;
    expect(i1.questions[0]!.answer).toContain(`${ready} of the ${d.handoff.artifacts.length} artifacts`);
    const i2 = d.presets.items.find((i) => i.id === "I2")!;
    expect(i2.questions[0]!.answer).toContain(`${d.pipeline.winRate.total.won} won`);
  });

  it("throws rather than ship an answer with a placeholder it cannot ground", () => {
    expect(() => fillPresets({ I1: {}, I2: {}, I3: {} })).toThrow(/has no fact/);
  });
});
