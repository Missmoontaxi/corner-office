// Agenda item 2's numbers (Conference room spec 6.3), computed in code from the CRM seed. No model is used, and
// every function reads only the seed and params.json, so the same inputs always give the same numbers. The chief
// of staff's note and the next best actions see this output, never the raw notes.
import type { Crm, CrmParams, Deal } from "../room/crm";

const DAY = 86_400_000;
const OPEN = (d: Deal) => !d.properties.dealstage!.startsWith("closed");
const amount = (d: Deal) => Number(d.properties.amount);
const source = (d: Deal) => d.properties.channel_source!;
const ms = (iso: string) => Date.parse(iso);
// Stage history oldest first. HubSpot returns it newest first.
const history = (d: Deal) => [...d.propertiesWithHistory.dealstage].reverse();

// The open stages, in order, then the two closed ones.
function stageIds(params: CrmParams) {
  return params.stages.filter((s) => s.advance != null).map((s) => s.id);
}

function bySource<T>(params: CrmParams, f: (s: string) => T): Record<string, T> {
  return Object.fromEntries(Object.keys(params.sources).map((s) => [s, f(s)]));
}

function median(xs: number[]): number | null {
  if (!xs.length) return null;
  const s = [...xs].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m]! : (s[m - 1]! + s[m]!) / 2;
}

const round = (n: number, places = 0) => Math.round(n * 10 ** places) / 10 ** places;

// The quarter's dates. Spend and wins count from the quarter's start to the show date.
export function quarterWindow(crm: Crm, params: CrmParams) {
  const start = ms(`${params.quarter.start}T15:00:00Z`);
  const asOf = ms(crm.asOf);
  return { start, asOf, weekStart: asOf - 7 * DAY, weeksElapsed: params.quarter.show_week };
}

// How many deals reached each stage, by source, and the share that moved on to the next one.
// "14 of 22 qualified reached discovery" reads straight off reached and conversion.
export function funnel(crm: Crm, params: CrmParams) {
  const stages = [...stageIds(params), "closedwon"];
  return bySource(params, (s) => {
    const deals = crm.deals.filter((d) => source(d) === s);
    const reached = Object.fromEntries(stages.map((st) => [st, deals.filter((d) => history(d).some((h) => h.value === st)).length]));
    const conversion = stages.slice(0, -1).map((from, i) => {
      const to = stages[i + 1]!;
      return { from, to, moved: reached[to]!, of: reached[from]! };
    });
    const lost = deals.filter((d) => d.properties.dealstage === "closedlost").length;
    return { deals: deals.length, reached, conversion, lost };
  });
}

// Median days spent in each open stage, by source. Only finished stays count, so a deal still in a stage on the
// show date adds nothing for that stage.
export function velocity(crm: Crm, params: CrmParams) {
  const stages = stageIds(params);
  return bySource(params, (s) => {
    const stays: Record<string, number[]> = Object.fromEntries(stages.map((st) => [st, []]));
    for (const d of crm.deals.filter((x) => source(x) === s)) {
      const h = history(d);
      for (let i = 0; i + 1 < h.length; i++) stays[h[i]!.value]?.push((ms(h[i + 1]!.timestamp) - ms(h[i]!.timestamp)) / DAY);
    }
    return Object.fromEntries(stages.map((st) => [st, { median_days: median(stays[st]!), deals: stays[st]!.length }]));
  });
}

// Deals created in the seven days before the show date, by source, as counts and dollars.
export function createdThisWeek(crm: Crm, params: CrmParams) {
  const { weekStart, asOf } = quarterWindow(crm, params);
  const fresh = crm.deals.filter((d) => ms(d.properties.createdate!) >= weekStart && ms(d.properties.createdate!) < asOf);
  return {
    total: { deals: fresh.length, usd: fresh.reduce((n, d) => n + amount(d), 0) },
    bySource: bySource(params, (s) => {
      const xs = fresh.filter((d) => source(d) === s);
      return { deals: xs.length, usd: xs.reduce((n, d) => n + amount(d), 0) };
    }),
  };
}

// An open deal's amount times its stage's usual chance of closing.
export function weighted(d: Deal, params: CrmParams) {
  const p = params.stages.find((s) => s.id === d.properties.dealstage)?.probability ?? 0;
  return amount(d) * p;
}

const wonInQuarter = (crm: Crm, params: CrmParams) => {
  const { start, asOf } = quarterWindow(crm, params);
  return crm.deals.filter((d) => d.properties.dealstage === "closedwon" && ms(d.properties.closedate!) >= start && ms(d.properties.closedate!) <= asOf);
};

// Coverage is weighted open pipeline divided by what is still to close against the quarter's target.
// null when the target is already met, since coverage of nothing has no meaning.
export function coverage(crm: Crm, params: CrmParams) {
  const won = wonInQuarter(crm, params).reduce((n, d) => n + amount(d), 0);
  const weightedOpen = crm.deals.filter(OPEN).reduce((n, d) => n + weighted(d, params), 0);
  const remaining = params.quarter.target_usd - won;
  return {
    target_usd: params.quarter.target_usd,
    won_usd: won,
    remaining_usd: Math.max(0, remaining),
    weighted_open_usd: round(weightedOpen),
    coverage: remaining > 0 ? round(weightedOpen / remaining, 2) : null,
  };
}

// Won over won plus lost, by source and overall, as counts. Open deals are not in it.
export function winRate(crm: Crm, params: CrmParams) {
  const rate = (deals: Deal[]) => {
    const won = deals.filter((d) => d.properties.dealstage === "closedwon").length;
    const lost = deals.filter((d) => d.properties.dealstage === "closedlost").length;
    return { won, lost, rate: won + lost ? round(won / (won + lost), 3) : null };
  };
  return { total: rate(crm.deals), bySource: bySource(params, (s) => rate(crm.deals.filter((d) => source(d) === s))) };
}

// Channel ROI two ways, with the method named. Spend is each source's weekly program cost times the weeks of the
// quarter so far. Return is won contract value this quarter, alone and plus weighted open pipeline. Payback is the
// months of contract value it takes to repay the spend, reading each amount as a year's contract.
export function channelRoi(crm: Crm, params: CrmParams) {
  const { weeksElapsed } = quarterWindow(crm, params);
  const won = wonInQuarter(crm, params);
  const open = crm.deals.filter(OPEN);
  const view = (spend: number, value: number) => ({
    value_usd: round(value),
    roi: spend ? round((value - spend) / spend, 2) : null,
    payback_months: value ? round(spend / (value / 12), 1) : null,
  });
  return bySource(params, (s) => {
    const spend = params.sources[s]!.cost_usd_week * weeksElapsed;
    const wonUsd = won.filter((d) => source(d) === s).reduce((n, d) => n + amount(d), 0);
    const openUsd = open.filter((d) => source(d) === s).reduce((n, d) => n + weighted(d, params), 0);
    return {
      spend_usd: spend,
      won_only: { method: "Won contract value this quarter", ...view(spend, wonUsd) },
      won_plus_weighted: { method: "Won plus weighted open pipeline", ...view(spend, wonUsd + openUsd) },
    };
  });
}

// What changed in the seven days before the show date. New deals, deals that moved forward a stage, deals whose
// expected close date passed this week while still open, deals won and lost this week, and every open deal with
// no activity for stalled_days.
export function weeklyDelta(crm: Crm, params: CrmParams) {
  const { weekStart, asOf } = quarterWindow(crm, params);
  const inWeek = (iso: string) => ms(iso) >= weekStart && ms(iso) < asOf;
  const ids = (xs: Deal[]) => xs.map((d) => d.id);
  const moved = (d: Deal, to: (stage: string) => boolean) => history(d).slice(1).some((h) => to(h.value) && inWeek(h.timestamp));
  const stalledCutoff = asOf - params.stalled_days * DAY;
  return {
    new: ids(crm.deals.filter((d) => inWeek(d.properties.createdate!))),
    advanced: ids(crm.deals.filter((d) => moved(d, (st) => !st.startsWith("closed")))),
    slipped: ids(crm.deals.filter((d) => OPEN(d) && inWeek(d.properties.closedate!))),
    won: ids(crm.deals.filter((d) => moved(d, (st) => st === "closedwon"))),
    lost: ids(crm.deals.filter((d) => moved(d, (st) => st === "closedlost"))),
    stalled: ids(crm.deals.filter((d) => OPEN(d) && ms(d.properties.notes_last_updated!) < stalledCutoff)),
  };
}

// Where the system's source and the customer's own answer disagree, on won deals and on all deals.
export function attributionGap(crm: Crm) {
  const gap = (deals: Deal[]) => ({ differ: deals.filter((d) => d.properties.self_reported_source !== source(d)).length, of: deals.length });
  return { won: gap(crm.deals.filter((d) => d.properties.dealstage === "closedwon")), all: gap(crm.deals) };
}

// Pipeline prep before the Growth agent and now, and the hours saved over the quarter so far (spec 6.7).
// Null until Paula's values are in params.json.
export function prepSaved(crm: Crm, params: CrmParams) {
  const b = params.before;
  if (!b) return null;
  const { weeksElapsed } = quarterWindow(crm, params);
  const perWeek = b.prep_hours_week_before - b.prep_minutes_week_now / 60;
  return {
    hours_week_before: b.prep_hours_week_before,
    minutes_week_now: b.prep_minutes_week_now,
    hours_saved_week: round(perWeek, 1),
    hours_saved_quarter: round(perWeek * weeksElapsed, 1),
    weeks: weeksElapsed,
  };
}

// Everything the room shows for item 2, in one object.
export function pipelineMetrics(crm: Crm, params: CrmParams) {
  return {
    asOf: crm.asOf,
    model: "No model used",
    funnel: funnel(crm, params),
    velocity: velocity(crm, params),
    createdThisWeek: createdThisWeek(crm, params),
    coverage: coverage(crm, params),
    winRate: winRate(crm, params),
    channelRoi: channelRoi(crm, params),
    weeklyDelta: weeklyDelta(crm, params),
    attributionGap: attributionGap(crm),
    prep: prepSaved(crm, params),
  };
}
export type PipelineMetrics = ReturnType<typeof pipelineMetrics>;
