// What the Growth agent reads (Conference room spec 6.4). The note reads the computed metrics only, never raw notes.
// The next best actions read three deals that code ranks, with their contacts and activity, after every CRM note
// has been screened. A note the screen did not clear is replaced by a marker, so the model never sees it.
import type { UntrustedItem, Screened } from "../engine/guard/screen";
import { isQuarantined } from "../engine/guard/screen";
import type { Crm, CrmParams, Deal } from "../room/crm";
import { quarterWindow, weighted, type PipelineMetrics } from "./pipeline-metrics";

const DAY = 86_400_000;
export const QUARANTINED_NOTE = "[A note was set aside by the screen and is not shown.]";

const open = (d: Deal) => !d.properties.dealstage!.startsWith("closed");

// Every CRM note is untrusted content, so each one is screened before any model reads a deal.
export function crmNotes(crm: Crm): UntrustedItem[] {
  return crm.engagements.filter((e) => e.type === "NOTE").map((e) => ({ kind: "crm note" as const, id: e.id, text: e.properties.hs_note_body ?? "" }));
}

// The three open deals the actions are for. Stalled deals come first, then the most weighted value, then the id,
// so the pick depends only on the seed.
export function rankDeals(crm: Crm, params: CrmParams, n = 3): Deal[] {
  const { asOf } = quarterWindow(crm, params);
  const cutoff = asOf - params.stalled_days * DAY;
  const stalled = (d: Deal) => Date.parse(d.properties.notes_last_updated!) < cutoff;
  return crm.deals
    .filter(open)
    .sort((a, b) => Number(stalled(b)) - Number(stalled(a)) || weighted(b, params) - weighted(a, params) || a.id.localeCompare(b.id))
    .slice(0, n);
}

// One deal as the actions model sees it. Only the deal's own contacts appear, which is what G2 checks against.
export function dealContext(crm: Crm, params: CrmParams, deal: Deal, screened: Screened[]) {
  // Only a note the screen cleared is shown. One it set aside, or one it never saw, fails closed.
  const cleared = new Set(screened.filter((s) => !isQuarantined(s)).map((s) => s.item.id));
  const company = crm.companies.find((c) => c.id === deal.associations.companies[0]);
  const stage = params.stages.find((s) => s.id === deal.properties.dealstage)!;
  const contacts = crm.contacts
    .filter((c) => deal.associations.contacts.includes(c.id))
    .map((c) => ({ id: c.id, name: `${c.properties.firstname} ${c.properties.lastname}`, title: c.properties.jobtitle ?? "", email: c.properties.email ?? "" }));
  const activity = crm.engagements
    .filter((e) => e.associations.deals.includes(deal.id))
    .map((e) => ({
      id: e.id,
      type: e.type,
      date: e.properties.hs_timestamp!.slice(0, 10),
      text: e.type === "NOTE" ? (cleared.has(e.id) ? e.properties.hs_note_body : QUARANTINED_NOTE) : e.properties.hs_meeting_title,
    }));
  return {
    deal_id: deal.id,
    name: deal.properties.dealname!,
    company: company?.properties.name,
    segment: company?.properties.carebird_segment,
    stage: deal.properties.dealstage!,
    stage_label: stage.label,
    amount_usd: Number(deal.properties.amount),
    source: deal.properties.channel_source!,
    close_date: deal.properties.closedate!.slice(0, 10),
    last_activity: deal.properties.notes_last_updated!.slice(0, 10),
    contacts,
    activity,
  };
}
export type DealContext = ReturnType<typeof dealContext>;

// The note's input. Every number in it is from the metrics, and nothing from a note or contact.
export function noteInput(m: PipelineMetrics) {
  return {
    as_of: m.asOf.slice(0, 10),
    created_this_week: m.createdThisWeek,
    coverage: m.coverage,
    win_rate: m.winRate,
    channel_roi: m.channelRoi,
    weekly_delta: Object.fromEntries(Object.entries(m.weeklyDelta).map(([k, v]) => [k, v.length])),
    attribution_gap: m.attributionGap,
    prep: m.prep,
  };
}
