// Live Compare. One tap runs the morning brief on both Compare models at once. Both runs are reserved in one
// atomic step, so either both run or neither does. Each side is handed back the moment it finishes, and a side
// that fails or times out says so, so the desk can show that model's recorded brief beside the live one. The
// whole reservation settles once, to what the two runs really cost.
import type { BriefSide } from "../engine/compare";
import { RunFailed } from "../engine/run";

// Visitors get exactly the two Compare models per tap. Anything wider stays owner-only and is not built here.
export const LIVE_COMPARE_RUNS = 2;

export type Refusal = "paused" | "capped" | "unavailable" | "unknown" | "expired" | "spent" | "slow_down" | "busy";
export type Hold = { ok: true; reserved: number } | { ok: false; reason: Refusal };
export type SideResult = { index: number; model: string } & ({ status: "ok" } & BriefSide | { status: "failed" });

export type Deps<H extends Hold> = {
  reserve: (runs: number) => Promise<H>;
  settle: (hold: Extract<H, { ok: true }>, actualMicroUsd: number) => Promise<void>;
  run: (model: string) => Promise<BriefSide>;
  onSide: (side: SideResult) => void;
};

export async function runLiveCompare<H extends Hold>(models: string[], deps: Deps<H>): Promise<{ status: "ok" } | { status: Refusal }> {
  if (models.length !== LIVE_COMPARE_RUNS) throw new Error(`Live Compare runs exactly ${LIVE_COMPARE_RUNS} models, got ${models.length}`);
  const hold = await deps.reserve(models.length);
  if (!hold.ok) return { status: hold.reason };
  const ok = hold as Extract<H, { ok: true }>;

  // A side that fails is charged what it spent, or its share of the reservation when that is unknown.
  const share = Math.round(ok.reserved / models.length);
  let spent = 0;
  await Promise.all(
    models.map(async (model, index) => {
      try {
        const side = await deps.run(model);
        spent += side.receipt.costMicroUsd;
        deps.onSide({ index, model, status: "ok", ...side });
      } catch (e) {
        spent += e instanceof RunFailed ? e.receipt.costMicroUsd : share;
        deps.onSide({ index, model, status: "failed" });
      }
    }),
  );
  await deps.settle(ok, spent);
  return { status: "ok" };
}
