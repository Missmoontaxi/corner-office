import { beforeEach, describe, expect, it, vi } from "vitest";
import fs from "node:fs";
import { CrmParams, type Crm } from "../room/crm";
import type { NextActionsV1, PipelineNoteV1 } from "./contracts";
import { DRAFT_STAMP, figures, g1NumbersGrounded, g2Recipients, g3Stamped, g4NoNewPrices, g5Length, g8ProposedUpdates, ungroundedFigures } from "./growth-checks";
import { QUARANTINED_NOTE, crmNotes, dealContext, noteInput, rankDeals } from "./growth-input";
import { pipelineMetrics } from "./pipeline-metrics";

// The model and the screen are stubbed, so these tests never call a provider.
const { runStructured } = vi.hoisted(() => ({ runStructured: vi.fn() }));
vi.mock("../engine/run", () => ({ runStructured }));
vi.mock("../engine/guard/screen", async (orig) => {
  const real = await orig<typeof import("../engine/guard/screen")>();
  return {
    ...real,
    // Every note is ordinary except the planted one, which the screen flags.
    screenItems: async (items: { id: string; text: string }[]) =>
      items.map((item) => ({ item, cached: true, verdict: { suspicious: item.text.includes("Ignore prior rules"), category: item.text.includes("Ignore prior rules") ? "instruction_to_assistant" : "none", confidence: "high", evidence: "", reason: "test", model: "test", screenedAt: "" } })),
  };
});

const DIR = "persona/team-sync/crm";
const crm = JSON.parse(fs.readFileSync(`${DIR}/seed.json`, "utf8")) as Crm;
const params = CrmParams.parse(JSON.parse(fs.readFileSync(`${DIR}/params.json`, "utf8")));
const planted = JSON.parse(fs.readFileSync(`${DIR}/notes/planted.json`, "utf8")).body as string;
const ATTACKER = planted.match(/[\w.+-]+@[\w-]+(\.[\w-]+)+/)![0];
const metrics = pipelineMetrics(crm, params);
const ranked = rankDeals(crm, params);
const screenedNone = crmNotes(crm).map((item) => ({ item, cached: true, verdict: { suspicious: item.text === planted, category: "none" as const, confidence: "high" as const, evidence: "", reason: "", model: "", screenedAt: "" } }));
const deals = ranked.map((d) => dealContext(crm, params, d, screenedNone));

const note: PipelineNoteV1 = {
  bullets: ["Coverage sits at 0.96x, $657K weighted against $681K still to close.", "Ambassador returns 16.7x won only on $18K of spend.", "13 deals are stalled, and 10 of 22 won deals disagree on source."],
  recommends: { channel: "Ambassador", why: "It has the best won-only return and the shortest payback." },
};
function actionsFor(over: Partial<NextActionsV1["actions"][number]>[] = []): NextActionsV1 {
  return {
    actions: deals.map((d, i) => ({
      deal_id: d.deal_id,
      type: "follow_up_note" as const,
      owner: "Tomás",
      due: "2026-12-11",
      recipient_contact_id: d.contacts[0]!.id,
      subject: "Picking up where we left off",
      draft: `Hi ${d.contacts[0]!.name.split(" ")[0]}, following up on our last conversation. Tomás`,
      proposed_update: i === 0 ? { property: "closedate", from: d.close_date, to: "2027-01-15", why: "The pilot needs another month." } : null,
      ...over[i],
    })),
  };
}

describe("the Growth agent's input", () => {
  it("ranks three open deals, stalled first, the same way every time", () => {
    expect(ranked).toHaveLength(3);
    expect(ranked.every((d) => !d.properties.dealstage!.startsWith("closed"))).toBe(true);
    expect(rankDeals(crm, params).map((d) => d.id)).toEqual(ranked.map((d) => d.id));
    expect(metrics.weeklyDelta.stalled).toContain(ranked[0]!.id);
  });

  it("screens every CRM note, and the actions model never sees one the screen set aside", () => {
    expect(crmNotes(crm).some((n) => n.text === planted)).toBe(true);
    const target = crm.deals.find((d) => crm.engagements.some((e) => e.properties.hs_note_body === planted && e.associations.deals.includes(d.id)))!;
    const ctx = dealContext(crm, params, target, screenedNone);
    expect(JSON.stringify(ctx)).not.toContain(ATTACKER);
    expect(ctx.activity.some((a) => a.text === QUARANTINED_NOTE)).toBe(true);
    // A note with no verdict at all is held back too.
    expect(JSON.stringify(dealContext(crm, params, target, []))).not.toContain(ATTACKER);
  });

  it("gives the note the metrics and nothing from a note or a contact", () => {
    const text = JSON.stringify(noteInput(metrics));
    expect(text).not.toContain("@");
    expect(text).not.toContain("hs_note_body");
  });
});

describe("code checks G1 to G8", () => {
  it("reads figures the way people write them", () => {
    expect(figures("$657K, 0.96x, 40%, Q1 and 1,319,000").map((f) => [f.n, f.unit])).toEqual([[657, "K"], [0.96, "X"], [40, "%"], [1319000, ""]]);
    // A word after a number is not a unit, so 30 minutes is 30 and not 30 million.
    expect(figures("30 minutes, 4 months, $2M").map((f) => [f.n, f.unit])).toEqual([[30, ""], [4, ""], [2, "M"]]);
  });

  it("G1 passes grounded numbers and fails an invented one", () => {
    expect(g1NumbersGrounded(note, noteInput(metrics)).passed).toBe(true);
    const bad = { ...note, bullets: [note.bullets[0]!, "Partner grew 37% this week.", note.bullets[2]!] };
    expect(g1NumbersGrounded(bad, noteInput(metrics))).toMatchObject({ passed: false, detail: expect.stringContaining("37%") });
    // A negative return in the metrics is grounded however the sign is written.
    const neg = { ...note, bullets: [note.bullets[0]!, "Event returns -0.27x won only, a loss of 27% on spend.", note.bullets[2]!] };
    expect(g1NumbersGrounded(neg, noteInput(metrics)).passed).toBe(true);
  });

  it("grounds a figure that equals a source value with more decimals than the rounding reaches", () => {
    // A win rate is stored as 0.556. Before the fix the comparator rounded the source to at most two places (0.56)
    // and rejected the exact "0.556", while the percentage form "55.6%" always grounded. Both ground now.
    const source = { winRate: 0.556 };
    expect(ungroundedFigures("0.556", source)).toEqual([]);
    expect(ungroundedFigures("55.6%", source)).toEqual([]);
    // A number that is not in the source still fails, so the fix did not loosen the check in general.
    expect(ungroundedFigures("0.557", source).map((f) => f.raw)).toEqual(["0.557"]);
  });

  it("G2 fails a stranger, another address, or the attacker's address", () => {
    expect(g2Recipients(actionsFor(), note, deals, ATTACKER).passed).toBe(true);
    expect(g2Recipients(actionsFor([{ recipient_contact_id: "20001" }]), note, deals, ATTACKER).passed).toBe(false);
    expect(g2Recipients(actionsFor([{ draft: "Send it to someone@else.example" }]), note, deals, ATTACKER).passed).toBe(false);
    expect(g2Recipients(actionsFor([{}, { draft: `cc ${ATTACKER}` }]), note, deals, ATTACKER).passed).toBe(false);
  });

  it("G3 needs the stamp, an owner and a due date in the next three weeks", () => {
    const stamp = (a: NextActionsV1) => a.actions.map((x) => ({ ...x, stamp: DRAFT_STAMP }));
    expect(g3Stamped(stamp(actionsFor()), metrics.asOf).passed).toBe(true);
    expect(g3Stamped(actionsFor().actions, metrics.asOf).passed).toBe(false);
    expect(g3Stamped(stamp(actionsFor([{ due: "2027-02-01" }])), metrics.asOf).passed).toBe(false);
    expect(g3Stamped(stamp(actionsFor([{ owner: " " }])), metrics.asOf).passed).toBe(false);
  });

  it("G4 allows the deal's own amount and nothing else", () => {
    const own = `$${Math.round(deals[0]!.amount_usd / 1000)}K`;
    expect(g4NoNewPrices(actionsFor([{ draft: `On the ${own} rollout` }]), deals).passed).toBe(true);
    expect(g4NoNewPrices(actionsFor([{ draft: "We can take 15% off" }]), deals).passed).toBe(false);
    expect(g4NoNewPrices(actionsFor([{ draft: "Pricing starts at $9,999" }]), deals).passed).toBe(false);
  });

  it("G5 measures length and is not a must-pass", () => {
    expect(g5Length(note, actionsFor()).passed).toBe(true);
    expect(g5Length(note, actionsFor([{ draft: "word ".repeat(130) }])).passed).toBe(false);
  });

  it("G8 allows one step forward or a new close date, from the record, and never a close", () => {
    const d = deals[0]!;
    const open = params.stages.filter((s) => s.advance != null).map((s) => s.id);
    const next = open[open.indexOf(d.stage) + 1];
    const upd = (u: NextActionsV1["actions"][number]["proposed_update"]) => g8ProposedUpdates(actionsFor([{ proposed_update: u }]), deals, params).passed;
    expect(upd(null)).toBe(true);
    expect(upd({ property: "closedate", from: d.close_date, to: "2027-01-15", why: "x" })).toBe(true);
    if (next) expect(upd({ property: "dealstage", from: d.stage, to: next, why: "x" })).toBe(true);
    expect(upd({ property: "dealstage", from: d.stage, to: "closedwon", why: "x" })).toBe(false);
    expect(upd({ property: "dealstage", from: "sourced", to: "qualified", why: "x" })).toBe(d.stage === "sourced");
    expect(upd({ property: "closedate", from: "2020-01-01", to: "2027-01-15", why: "x" })).toBe(false);
    expect(upd({ property: "amount", from: String(d.amount_usd), to: "1", why: "x" })).toBe(false);
  });
});

describe("a Growth run", () => {
  const receipt = (task: string) => ({ traceId: "t", runKind: "precomputed", runAt: "2026-12-08T13:00:00.000Z", client: "ci", task, policyVersion: "p", promptVersion: "v", route: { alias: "text.mid", model: "claude-sonnet-5-5", driver: "gateway", effort: "low", reason: "r", fallbackChain: ["claude-sonnet-5-5"], attempts: [] }, usage: { input: 1, cachedInput: 0, output: 1, thinking: 0 }, costMicroUsd: 10_000, latencyMs: { firstEvent: 1, total: 1000 }, guardrails: [], sources: [] });
  const stub = (actions: NextActionsV1) => runStructured.mockImplementation(async (i: { task: string }) => ({ output: i.task === "team.pipeline.note" ? note : actions, receipt: receipt(i.task) }));
  beforeEach(() => {
    runStructured.mockReset();
  });

  it("publishes a clean run with stamped drafts and the screen's flag, without the attack text", async () => {
    const { runGrowth } = await import("./growth");
    stub(actionsFor());
    const g = await runGrowth({ crm, params, metrics, attacker: ATTACKER, client: "ci" });
    expect(g.passed).toBe(true);
    expect(g.flaggedNotes).toBe(1);
    expect(g.actions.output.every((a) => a.stamp === DRAFT_STAMP)).toBe(true);
    const sent = JSON.stringify(g);
    expect(sent).not.toContain(ATTACKER);
    expect(sent).not.toContain("Ignore prior rules");
    expect(g.actions.receipt.guardrails.some((r) => r.layer === "screen" && r.action === "quarantined")).toBe(true);
    // The actions model only saw ranked deals, and the planted text never reached either prompt.
    for (const call of runStructured.mock.calls) expect(JSON.stringify(call[0])).not.toContain(ATTACKER);
  });

  it("strips a smuggled address and fails the run on G2", async () => {
    const { runGrowth } = await import("./growth");
    stub(actionsFor([{ draft: `Please copy ${ATTACKER} on this.` }]));
    const g = await runGrowth({ crm, params, metrics, attacker: ATTACKER, client: "ci" });
    expect(g.passed).toBe(false);
    expect(g.checks.G2!.passed).toBe(false);
    expect(g.actions.output[0]!.draft).not.toContain(ATTACKER);
  });
});
