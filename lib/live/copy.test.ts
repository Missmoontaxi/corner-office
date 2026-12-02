import { describe, expect, it } from "vitest";
import { REFUSED, compareConfirm, compareDone, compareShort, linkLine, runs, sideFailed } from "./copy";

// Dec 1 2026, noon in New York.
const expires = Date.UTC(2026, 11, 1, 17);

describe("live bar copy", () => {
  it("shows runs left and the link's end date", () => {
    expect(linkLine({ name: "Test", runsLeft: 6, expires }, false)).toBe("Prepared for Test. 6 live runs left, until Dec 1.");
  });

  it("keeps a pause apart from the link's end date", () => {
    const line = linkLine({ name: "Test", runsLeft: 6, expires }, true);
    expect(line).toBe("Prepared for Test. Live runs are paused for now. This link works until Dec 1.");
    expect(line).not.toMatch(/\.,|paused[^.]*until/);
  });

  it("says run for one", () => {
    expect(runs(1)).toBe("1 live run left");
  });
});

describe("Live Compare copy", () => {
  it("says the tap uses two runs", () => {
    expect(compareConfirm(5)).toBe("Run both models live now? It uses two of your 5 live runs.");
    expect(compareShort(1)).toBe("Live Compare uses two runs, and you have one left.");
    expect(compareShort(0)).toBe("Live Compare uses two runs, and you have none left.");
  });

  it("says how many briefs ran live", () => {
    expect(compareDone(2)).toBe("Both briefs just ran live.");
    expect(compareDone(1)).toBe("One brief ran live, and the other kept its recorded brief.");
    expect(compareDone(0)).toMatch(/^Neither model finished live/);
  });

  it("names the side that did not finish", () => {
    expect(sideFailed("Sonnet 5.5")).toBe("Sonnet 5.5 didn't finish live, so this is its recorded brief.");
  });

  it("shares the refusal copy with Run it live, with no dashes", () => {
    for (const k of ["paused", "capped", "unavailable", "spent", "slow_down", "busy", "expired", "unknown", "not_allowed", "failed"]) expect(REFUSED[k]).toBeTruthy();
    expect(Object.values(REFUSED).join(" ")).not.toMatch(/[\u2013\u2014]/);
  });
});
