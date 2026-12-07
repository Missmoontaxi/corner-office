import { describe, expect, it } from "vitest";
import agenda from "../../persona/team-sync/agenda.json";
import { roomExtras } from "./room-extras";

describe("the room's whiteboard and easter egg", () => {
  it("places every agenda item on the roadmap, once, in a real column", () => {
    const r = roomExtras.roadmap;
    const cols = new Set(r.columns.map((c) => c.id));
    expect(r.items.map((i) => i.item).sort()).toEqual(agenda.items.map((i) => i.id).sort());
    expect(r.items.every((i) => cols.has(i.column))).toBe(true);
  });

  it("carries at least one easter-egg line and no dashes anywhere", () => {
    expect(roomExtras.easterEgg.lines.length).toBeGreaterThan(0);
    const text = JSON.stringify(roomExtras);
    expect(/[–—]/.test(text)).toBe(false);
  });
});
