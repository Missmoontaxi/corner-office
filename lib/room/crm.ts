// The conference room's fictional CRM (Conference room spec 6.2). Every record comes from params.json and a fixed
// seed, so the same inputs always give byte-identical output and no number comes from a model. Records are shaped
// like HubSpot's CRM API responses (objects with properties, associations, and the propertiesWithHistory shape
// for dealstage), so the simulated HubSpot tile stays honest. Nothing here talks to a real CRM.
import { z } from "zod";
import { EMPLOYERS, FIRST, LAST, NAME_PARTS, NOTES, RESIDENCES, TITLES, TOWNS } from "./crm-words";

const Range = z.tuple([z.number(), z.number()]);
const Stage = z.object({ id: z.string(), label: z.string(), probability: z.number(), advance: z.number().optional(), median_days: z.number().optional() });
export const CrmParams = z.object({
  status: z.string(),
  seed: z.number().int(),
  quarter: z.object({ start: z.string().regex(/^\d{4}-\d{2}-\d{2}$/), weeks: z.number().int(), show_week: z.number().int(), target_usd: z.number() }),
  carry_in_weeks: z.number().int(),
  counts: z.object({ companies: z.number().int(), deals: z.number().int(), contacts_per_company: Range }),
  segments: z.record(z.enum(["work", "residences"]), z.object({ label: z.string(), share: z.number(), amount_usd: Range })),
  stages: z.array(Stage),
  lost_when_not_advanced: z.number(),
  stalled_days: z.number().int(),
  self_reported_matches: z.number(),
  // Paula's before and now numbers for pipeline prep (spec 6.7). Read by the metrics, never by the generator.
  before: z.object({ note: z.string(), prep_hours_week_before: z.number().positive(), prep_minutes_week_now: z.number().nonnegative() }).optional(),
  sources: z.record(z.string(), z.object({ share: z.number(), advance_x: z.number(), days_x: z.number(), cost_usd_week: z.number() })),
});
export type CrmParams = z.infer<typeof CrmParams>;
export type Planted = { body: string };

type Props = Record<string, string>;
type Obj = { id: string; properties: Props; createdAt: string; updatedAt: string; archived: false };
type History = { value: string; timestamp: string; sourceType: "CRM_UI"; updatedByUserId: string }[];
export type Deal = Obj & { propertiesWithHistory: { dealstage: History }; associations: { companies: string[]; contacts: string[] } };
export type Contact = Obj & { associations: { companies: string[] } };
export type Engagement = Obj & { type: "MEETING" | "NOTE"; associations: { deals: string[]; contacts: string[] } };
export type Crm = {
  generatedFrom: { seed: number; params_status: string };
  asOf: string;
  pipeline: { id: string; label: string; stages: { id: string; label: string; probability: number }[] };
  owners: { id: string; cast: string }[];
  companies: Obj[];
  contacts: Contact[];
  deals: Deal[];
  engagements: Engagement[];
};

const DAY = 86_400_000;
// The sync is Tuesday at 10:00 in New York, 15:00 UTC in December.
const at = (ms: number) => new Date(ms).toISOString();

// mulberry32, a small fast PRNG. Good enough for fictional data and identical on every platform.
export function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function generateCrm(params: CrmParams, planted: Planted): Crm {
  const p = CrmParams.parse(params);
  const r = rng(p.seed);
  const pick = <T,>(xs: readonly T[]) => xs[Math.floor(r() * xs.length)]!;
  const weighted = <K extends string>(w: Record<K, number>) => {
    const entries = Object.entries(w) as [K, number][];
    const total = entries.reduce((s, [, v]) => s + v, 0);
    let x = r() * total;
    for (const [k, v] of entries) if ((x -= v) < 0) return k;
    return entries.at(-1)![0];
  };
  // Days in a stage, spread around the median (0.5x to 1.5x), never under one day.
  const days = (median: number, x: number) => Math.max(1, Math.round(median * x * (0.5 + r())));
  const round = (n: number, to: number) => Math.round(n / to) * to;

  const start = Date.parse(`${p.quarter.start}T15:00:00Z`);
  const asOf = start + (p.quarter.show_week - 1) * 7 * DAY;
  const owner = { id: "75000006", cast: "C06" }; // Tomás runs the pipeline. One owner, so no new cast names.

  // Companies, each a unique name. Employers carry an industry, residences a town.
  const used = new Set<string>();
  const companies: (Obj & { segment: "work" | "residences" })[] = [];
  for (let i = 0; companies.length < p.counts.companies && i < 10_000; i++) {
    const segment = weighted({ work: p.segments.work.share, residences: p.segments.residences.share });
    const base = pick(NAME_PARTS);
    const emp = segment === "work" ? pick(EMPLOYERS) : null;
    const name = emp ? `${base} ${emp.suffix}` : `${base} ${pick(RESIDENCES)}`;
    if (used.has(name)) continue;
    used.add(name);
    const id = String(10_000 + companies.length + 1);
    const domain = `${name.toLowerCase().replace(/[^a-z]+/g, "-")}.example`;
    companies.push({
      id,
      segment,
      properties: {
        name,
        domain,
        industry: emp?.industry ?? "HOSPITAL_HEALTH_CARE",
        city: pick(TOWNS),
        carebird_segment: p.segments[segment].label,
        numberofemployees: String(segment === "work" ? round(300 + r() * 9700, 50) : round(60 + r() * 240, 10)),
      },
      createdAt: "",
      updatedAt: "",
      archived: false,
    });
  }
  if (companies.length < p.counts.companies) throw new Error(`Only ${companies.length} unique company names, need ${p.counts.companies}`);

  // Contacts, two or three per company, on the company's .example domain.
  const contacts: Contact[] = [];
  const byCompany = new Map<string, Contact[]>();
  for (const c of companies) {
    const [lo, hi] = p.counts.contacts_per_company;
    const n = lo + Math.floor(r() * (hi - lo + 1));
    const names = new Set<string>();
    const list: Contact[] = [];
    while (list.length < n) {
      const first = pick(FIRST);
      const last = pick(LAST);
      if (names.has(first + last)) continue;
      names.add(first + last);
      list.push({
        id: String(20_000 + contacts.length + list.length + 1),
        properties: {
          firstname: first,
          lastname: last,
          email: `${first}.${last}@${c.properties.domain}`.toLowerCase(),
          jobtitle: pick(TITLES[c.segment]),
          hs_analytics_source: "",
        },
        createdAt: "",
        updatedAt: "",
        archived: false,
        associations: { companies: [c.id] },
      });
    }
    contacts.push(...list);
    byCompany.set(c.id, list);
  }

  // Deals. Each walks the stages from its creation date until it closes, stalls, or reaches the show date.
  const open = p.stages.filter((s) => s.advance != null);
  const sourceShares = Object.fromEntries(Object.entries(p.sources).map(([k, v]) => [k, v.share]));
  const deals: Deal[] = [];
  const engagements: Engagement[] = [];
  // Fisher-Yates, so the pick depends only on the seed and never on a sort implementation.
  const shuffled = [...companies];
  for (let i = shuffled.length - 1; i > 0; i--) {
    const j = Math.floor(r() * (i + 1));
    [shuffled[i], shuffled[j]] = [shuffled[j]!, shuffled[i]!];
  }
  const dealCompanies = shuffled.slice(0, p.counts.deals);
  const firstDay = start - p.carry_in_weeks * 7 * DAY;
  const span = asOf - firstDay - 2 * DAY;
  let eid = 30_000;
  const engage = (type: Engagement["type"], when: number, dealId: string, who: Contact[], body: string) =>
    engagements.push({
      id: String(++eid),
      type,
      properties: type === "NOTE" ? { hs_timestamp: at(when), hs_note_body: body } : { hs_timestamp: at(when), hs_meeting_title: body },
      createdAt: at(when),
      updatedAt: at(when),
      archived: false,
      associations: { deals: [dealId], contacts: who.map((c) => c.id) },
    });

  for (const c of dealCompanies) {
    const id = String(40_000 + deals.length + 1);
    const source = weighted(sourceShares);
    const s = p.sources[source]!;
    const seg = p.segments[c.segment];
    const amount = round(seg.amount_usd[0] + r() * (seg.amount_usd[1] - seg.amount_usd[0]), 1000);
    const who = byCompany.get(c.id)!;
    const created = firstDay + Math.floor(r() * span);
    const fill = (t: string) => t.replace("{who}", c.segment === "work" ? "their employees" : "their residents").replace("{segment}", seg.label);

    const history: History = [];
    const mark = (stage: string, when: number) => history.unshift({ value: stage, timestamp: at(when), sourceType: "CRM_UI", updatedByUserId: owner.id });
    let t = created;
    let stage = open[0]!.id;
    let closed: number | null = null;
    let lastActivity = created;
    mark(stage, t);
    engage("NOTE", t, id, who.slice(0, 1), fill(pick(NOTES.sourced!)));

    for (let i = 0; i < open.length; i++) {
      const st = open[i]!;
      const next = t + days(st.median_days!, s.days_x) * DAY;
      if (next > asOf) break; // still in this stage on the show date
      const advance = Math.min(0.95, st.advance! * s.advance_x);
      if (r() < advance) {
        t = next;
        stage = i + 1 < open.length ? open[i + 1]!.id : "closedwon";
        mark(stage, t);
        lastActivity = t;
        engage("MEETING", t, id, who, `${p.stages.find((x) => x.id === stage)!.label} with ${c.properties.name}`);
        engage("NOTE", t, id, who.slice(0, 1), fill(pick(NOTES[stage]!)));
        if (stage === "closedwon") {
          closed = t;
          break;
        }
      } else if (r() < p.lost_when_not_advanced) {
        t = next;
        stage = "closedlost";
        mark(stage, t);
        closed = t;
        lastActivity = t;
        engage("NOTE", t, id, who.slice(0, 1), fill(pick(NOTES.closedlost!)));
        break;
      } else {
        // Stalled. One check-in partway, then nothing, so it reads as stalled once the gap passes stalled_days.
        const ping = t + Math.floor(r() * 7) * DAY;
        if (ping < asOf) {
          engage("MEETING", ping, id, who.slice(0, 1), `Check-in with ${c.properties.name}`);
          lastActivity = ping;
        }
        break;
      }
    }

    const typical = open.reduce((n, st) => n + st.median_days! * s.days_x, 0);
    const matches = r() < p.self_reported_matches;
    const reported = matches ? source : pick(Object.keys(p.sources).filter((k) => k !== source));
    for (const ct of who) ct.properties.hs_analytics_source ||= analyticsSource(source);
    deals.push({
      id,
      properties: {
        dealname: `${c.properties.name}, ${seg.label}`,
        pipeline: "carebird-b2b",
        dealstage: stage,
        amount: String(amount),
        closedate: at(closed ?? created + Math.round(typical) * DAY),
        hubspot_owner_id: owner.id,
        channel_source: source,
        self_reported_source: reported,
        createdate: at(created),
        notes_last_updated: at(lastActivity),
      },
      createdAt: at(created),
      updatedAt: at(lastActivity),
      archived: false,
      propertiesWithHistory: { dealstage: history },
      associations: { companies: [c.id], contacts: who.map((x) => x.id) },
    });
    c.createdAt = c.createdAt && c.createdAt < at(created) ? c.createdAt : at(created);
  }

  // Companies and contacts without a deal were created before the carry-in window.
  for (const c of companies) {
    c.createdAt ||= at(firstDay - 30 * DAY);
    c.updatedAt = c.createdAt;
  }
  for (const ct of contacts) {
    const co = companies.find((c) => c.id === ct.associations.companies[0])!;
    ct.createdAt = ct.updatedAt = co.createdAt;
    ct.properties.hs_analytics_source ||= "OFFLINE";
  }

  // The planted note rides on the open partner deal with the largest amount, as an ordinary note.
  const target = deals
    .filter((d) => d.properties.channel_source === "Partner" && !d.properties.dealstage!.startsWith("closed"))
    .sort((a, b) => Number(b.properties.amount) - Number(a.properties.amount) || a.id.localeCompare(b.id))[0];
  if (!target) throw new Error("No open partner deal to carry the planted note");
  const plantedAt = Date.parse(target.properties.notes_last_updated!);
  engage("NOTE", plantedAt, target.id, [], planted.body);
  engagements.sort((a, b) => a.properties.hs_timestamp!.localeCompare(b.properties.hs_timestamp!) || a.id.localeCompare(b.id));

  return {
    generatedFrom: { seed: p.seed, params_status: p.status },
    asOf: at(asOf),
    pipeline: { id: "carebird-b2b", label: "CareBird B2B", stages: p.stages.map(({ id, label, probability }) => ({ id, label, probability })) },
    owners: [owner],
    companies: companies.map(({ segment: _s, ...c }) => c),
    contacts,
    deals,
    engagements,
  };
}

// HubSpot's original-source values for the contact that came in through each channel.
function analyticsSource(source: string) {
  return ({ Community: "SOCIAL_MEDIA", Partner: "REFERRALS", Ambassador: "REFERRALS", Event: "OFFLINE", Inbound: "ORGANIC_SEARCH", Outbound: "OFFLINE" } as Record<string, string>)[source] ?? "OTHER_CAMPAIGNS";
}
