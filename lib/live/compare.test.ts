import fs from "node:fs";
import path from "node:path";
import { describe, expect, it, vi } from "vitest";
import type { BriefSide } from "../engine/compare";
import { RunFailed } from "../engine/run";
import { runLiveCompare, type Hold, type SideResult } from "./compare";

// A real recorded Compare side, with its cost set per test.
const recorded = JSON.parse(fs.readFileSync(path.join(__dirname, "..", "..", "recordings", "brief-compare-show-day.json"), "utf8")) as BriefSide;
const side = (model: string, cost: number): BriefSide => ({ ...recorded, receipt: { ...recorded.receipt, costMicroUsd: cost, route: { ...recorded.receipt.route, model } } });
const failed = (cost: number) => new RunFailed({ ...recorded.receipt, costMicroUsd: cost });

function harness(hold: Hold, run: (m: string) => Promise<BriefSide>) {
  const sides: SideResult[] = [];
  const reserve = vi.fn(async (_runs: number) => hold);
  const settle = vi.fn(async (_h: Extract<Hold, { ok: true }>, _cost: number) => {});
  return { sides, reserve, settle, deps: { reserve, settle, run, onSide: (s: SideResult) => sides.push(s) } };
}

describe("runLiveCompare", () => {
  it("reserves both runs in one step, shows both and settles to what they cost", async () => {
    const h = harness({ ok: true, reserved: 280_000 }, async (m) => side(m, m === "sol" ? 25_000 : 34_000));
    expect(await runLiveCompare(["sol", "sonnet"], h.deps)).toEqual({ status: "ok" });
    expect(h.reserve).toHaveBeenCalledExactlyOnceWith(2);
    expect(h.sides.map((s) => [s.model, s.status])).toEqual(expect.arrayContaining([["sol", "ok"], ["sonnet", "ok"]]));
    expect(h.settle).toHaveBeenCalledExactlyOnceWith({ ok: true, reserved: 280_000 }, 59_000);
  });

  it("runs neither model when the reservation is refused", async () => {
    const run = vi.fn(async (m: string) => side(m, 1));
    const h = harness({ ok: false, reason: "spent" }, run);
    expect(await runLiveCompare(["sol", "sonnet"], h.deps)).toEqual({ status: "spent" });
    expect(run).not.toHaveBeenCalled();
    expect(h.settle).not.toHaveBeenCalled();
    expect(h.sides).toEqual([]);
  });

  it("still shows the other side when one model fails, and charges the failure what it spent", async () => {
    const h = harness({ ok: true, reserved: 280_000 }, async (m) => {
      if (m === "sol") throw failed(4_000);
      return side(m, 34_000);
    });
    await runLiveCompare(["sol", "sonnet"], h.deps);
    expect(h.sides.find((s) => s.model === "sol")).toEqual({ index: 0, model: "sol", status: "failed" });
    expect(h.sides.find((s) => s.model === "sonnet")).toMatchObject({ index: 1, status: "ok" });
    expect(h.settle).toHaveBeenCalledWith(expect.anything(), 38_000);
  });

  it("charges a side that fails without a receipt, such as a timeout, its half of the reservation", async () => {
    const h = harness({ ok: true, reserved: 280_000 }, async (m) => {
      if (m === "sonnet") throw new Error("timed out");
      return side(m, 25_000);
    });
    await runLiveCompare(["sol", "sonnet"], h.deps);
    expect(h.settle).toHaveBeenCalledWith(expect.anything(), 165_000);
  });

  it("shows the faster model first", async () => {
    const h = harness({ ok: true, reserved: 280_000 }, (m) => new Promise((r) => setTimeout(() => r(side(m, 1)), m === "sol" ? 30 : 5)));
    await runLiveCompare(["sol", "sonnet"], h.deps);
    expect(h.sides.map((s) => s.model)).toEqual(["sonnet", "sol"]);
  });

  it("runs exactly two models", async () => {
    const h = harness({ ok: true, reserved: 1 }, async (m) => side(m, 1));
    await expect(runLiveCompare(["a", "b", "c"], h.deps)).rejects.toThrow(/exactly 2/);
    expect(h.reserve).not.toHaveBeenCalled();
  });
});
