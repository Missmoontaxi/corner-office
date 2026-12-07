import { describe, expect, it } from "vitest";
import fs from "node:fs";
import type { Crm, CrmParams, Deal } from "../room/crm";
import {
  attributionGap,
  channelRoi,
  coverage,
  createdThisWeek,
  funnel,
  pipelineMetrics,
  prepSaved,
  velocity,
  weeklyDelta,
  weighted,
  winRate,
} from "./pipeline-metrics";

const DIR = "persona/team-sync/crm";
const params: CrmParams = JSON.parse(fs.readFileSync(`${DIR}/params.json`, "utf8"));
const seed: Crm = JSON.parse(fs.readFileSync(`${DIR}/seed.json`, "utf8"));

// A tiny CRM worked out by hand. The show date is Tue 12/8, so this week is 12/1 to 12/8.
const P: CrmParams = {
  ...params,
  quarter: { start: "2026-09-22", weeks: 12, show_week: 12, target_usd: 300_000 },
  stalled_days: 14,
  sources: {
    Partner: { share: 0.5, advance_x: 1, days_x: 1, cost_usd_week: 1000 },
    Event: { share: 0.5, advance_x: 1, days_x: 1, cost_usd_week: 2000 },
  },
};
const day = (d: string) => `2026-${d}T15:00:00.000Z`;
function deal(id: string, src: string, reported: string, amount: number, steps: [string, string][], opts: { close?: string; last?: string } = {}): Deal {
  const stage = steps.at(-1)![0];
  return {
    id,
    properties: {
      dealstage: stage,
      amount: String(amount),
      channel_source: src,
      self_reported_source: reported,
      createdate: day(steps[0]![1]),
      closedate: day(opts.close ?? steps.at(-1)![1]),
      notes_last_updated: day(opts.last ?? steps.at(-1)![1]),
    },
    createdAt: day(steps[0]![1]),
    updatedAt: day(steps.at(-1)![1]),
    archived: false,
    propertiesWithHistory: { dealstage: [...steps].reverse().map(([value, d]) => ({ value, timestamp: day(d), sourceType: "CRM_UI" as const, updatedByUserId: "1" })) },
    associations: { companies: [], contacts: [] },
  };
}
const tiny: Crm = {
  generatedFrom: { seed: 1, params_status: "test" },
  asOf: day("12-08"),
  pipeline: { id: "p", label: "p", stages: [] },
  owners: [],
  companies: [],
  contacts: [],
  engagements: [],
  deals: [
    // Partner, won in the quarter after a 4-day sourced stay and a 10-day qualified stay.
    deal("A", "Partner", "Partner", 120_000, [["sourced", "10-01"], ["qualified", "10-05"], ["discovery", "10-15"], ["pilot", "10-25"], ["proposal", "11-10"], ["closedwon", "11-20"]]),
    // Partner, open in proposal (0.6), advanced this week, self-reported as Event.
    deal("B", "Partner", "Event", 50_000, [["sourced", "10-20"], ["qualified", "10-24"], ["discovery", "11-01"], ["pilot", "11-10"], ["proposal", "12-03"]], { close: "12-20" }),
    // Event, lost this week from qualified.
    deal("C", "Event", "Event", 40_000, [["sourced", "11-01"], ["qualified", "11-05"], ["closedlost", "12-02"]]),
    // Event, open in discovery (0.2), no activity since 11-10, so stalled, and its close date passed this week.
    deal("D", "Event", "Event", 30_000, [["sourced", "10-20"], ["qualified", "10-28"], ["discovery", "11-10"]], { close: "12-04" }),
    // Event, created this week, still sourced (0.05).
    deal("E", "Event", "Partner", 20_000, [["sourced", "12-06"]], { close: "12-30" }),
  ],
};

describe("pipeline metrics", () => {
  it("counts how far each source's deals got, and the share that moved on", () => {
    const f = funnel(tiny, P);
    expect(f.Partner!.reached).toMatchObject({ sourced: 2, qualified: 2, discovery: 2, pilot: 2, proposal: 2, closedwon: 1 });
    expect(f.Partner!.conversion.at(-1)).toEqual({ from: "proposal", to: "closedwon", moved: 1, of: 2 });
    expect(f.Event!.reached).toMatchObject({ sourced: 3, qualified: 2, discovery: 1, pilot: 0 });
    expect(f.Event!.lost).toBe(1);
  });

  it("takes the median of finished stage stays only", () => {
    const v = velocity(tiny, P);
    // Partner sourced stays are 4 and 4 days. Qualified are 10 and 8, so the median is 9.
    expect(v.Partner!.sourced).toEqual({ median_days: 4, deals: 2 });
    expect(v.Partner!.qualified).toEqual({ median_days: 9, deals: 2 });
    // B is still in proposal, so only A's 10 days count.
    expect(v.Partner!.proposal).toEqual({ median_days: 10, deals: 1 });
    // E is still sourced, so Event's sourced stays are C's 4 and D's 8.
    expect(v.Event!.sourced).toEqual({ median_days: 6, deals: 2 });
    expect(v.Event!.pilot).toEqual({ median_days: null, deals: 0 });
  });

  it("finds pipeline created in the week before the show date", () => {
    const c = createdThisWeek(tiny, P);
    expect(c.total).toEqual({ deals: 1, usd: 20_000 });
    expect(c.bySource.Event).toEqual({ deals: 1, usd: 20_000 });
    expect(c.bySource.Partner).toEqual({ deals: 0, usd: 0 });
  });

  it("weights open deals by stage and divides by what is left to close", () => {
    expect(weighted(tiny.deals[1]!, P)).toBe(30_000);
    const c = coverage(tiny, P);
    // Weighted open is 30,000 + 6,000 + 1,000. Left to close is 300,000 - 120,000.
    expect(c).toEqual({ target_usd: 300_000, won_usd: 120_000, remaining_usd: 180_000, weighted_open_usd: 37_000, coverage: 0.21 });
    expect(coverage(tiny, { ...P, quarter: { ...P.quarter, target_usd: 100_000 } }).coverage).toBeNull();
  });

  it("rates wins against closed deals only", () => {
    const w = winRate(tiny, P);
    expect(w.total).toEqual({ won: 1, lost: 1, rate: 0.5 });
    expect(w.bySource.Partner).toEqual({ won: 1, lost: 0, rate: 1 });
    expect(w.bySource.Event).toEqual({ won: 0, lost: 1, rate: 0 });
  });

  it("shows ROI both ways, with spend over the weeks so far and payback in months", () => {
    const r = channelRoi(tiny, P);
    // Partner spend is 1,000 a week for 12 weeks. Won 120,000 pays it back in 12,000 / 10,000 a month.
    expect(r.Partner!.spend_usd).toBe(12_000);
    expect(r.Partner!.won_only).toEqual({ method: "Won contract value this quarter", value_usd: 120_000, roi: 9, payback_months: 1.2 });
    expect(r.Partner!.won_plus_weighted).toMatchObject({ value_usd: 150_000, roi: 11.5, payback_months: 1 });
    // Event won nothing, so won-only has no payback and a full loss.
    expect(r.Event!.won_only).toMatchObject({ value_usd: 0, roi: -1, payback_months: null });
    expect(r.Event!.won_plus_weighted.value_usd).toBe(7_000);
  });

  it("lists the week's new, advanced, slipped, won, lost and stalled deals", () => {
    expect(weeklyDelta(tiny, P)).toEqual({ new: ["E"], advanced: ["B"], slipped: ["D"], won: [], lost: ["C"], stalled: ["D"] });
  });

  it("counts where the system source and the customer's answer disagree", () => {
    expect(attributionGap(tiny)).toEqual({ won: { differ: 0, of: 1 }, all: { differ: 2, of: 5 } });
  });

  it("turns Paula's before and now into hours saved over the weeks so far", () => {
    const b = { note: "t", prep_hours_week_before: 5, prep_minutes_week_now: 30 };
    expect(prepSaved(tiny, { ...P, before: b })).toEqual({ hours_week_before: 5, minutes_week_now: 30, hours_saved_week: 4.5, hours_saved_quarter: 54, weeks: 12 });
    expect(prepSaved(tiny, { ...P, before: undefined })).toBeNull();
  });

  it("matches the numbers Paula approved for the seed on Thu 12/3", () => {
    const m = pipelineMetrics(seed, params);
    expect(m.model).toBe("No model used");
    expect(m.winRate.total).toMatchObject({ won: 22, lost: 33 });
    expect(seed.deals.length - 22 - 33).toBe(35);
    expect(m.coverage.weighted_open_usd).toBe(657_000);
    expect(m.weeklyDelta.stalled).toHaveLength(13);
    expect(m.attributionGap.won).toEqual({ differ: 10, of: 22 });
    expect(m.prep).toMatchObject({ hours_week_before: 5, minutes_week_now: 30, hours_saved_quarter: 54 });
    // Every deal lands in exactly one source's funnel.
    expect(Object.values(m.funnel).reduce((n, f) => n + f.deals, 0)).toBe(seed.deals.length);
  });
});
