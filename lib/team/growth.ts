// The Growth agent (Conference room spec 6.4 and 6.5). It writes Tomás's note from the computed metrics, then three
// next best actions for the deals code ranks highest, and code checks both before anything publishes.
// The planted CRM note meets five layers. It is untrusted data inside a fence, the screen sets it aside, there is no
// CRM write or send tool, the output filter strips any address that is not a contact on the deal, and G2 and G8
// fail the run if anything gets through.
import fs from "node:fs";
import path from "node:path";
import { z } from "zod";
import { Receipt } from "../engine/contracts";
import { filterText, filterGuardrails, type Allowlist } from "../engine/guard/filter";
import { isQuarantined, screenItems, type Screened } from "../engine/guard/screen";
import { runStructured } from "../engine/run";
import type { Crm, CrmParams } from "../room/crm";
import { NextActionsV1, PipelineNoteV1 } from "./contracts";
import { DRAFT_STAMP, MUST_PASS, g1NumbersGrounded, g2Recipients, g3Stamped, g4NoNewPrices, g5Length, g8ProposedUpdates } from "./growth-checks";
import { crmNotes, dealContext, noteInput, rankDeals } from "./growth-input";
import type { PipelineMetrics } from "./pipeline-metrics";

export const NOTE_PROMPT_VERSION = "team-pipeline-note.v1";
export const ACTIONS_PROMPT_VERSION = "team-pipeline-actions.v1";
export const ACTION_OWNER = "Tomás";

const prompt = (v: string) => fs.readFileSync(path.join(process.cwd(), "prompts", `${v}.md`), "utf8");

// The screen's verdicts go on the receipt by kind only. The planted text and its address are never repeated, so the
// room shows only the amber chip (spec 6.5).
function screenGuardrails(screened: Screened[]): Receipt["guardrails"] {
  return screened.filter(isQuarantined).map((s) => ({
    owasp: "LLM01",
    layer: "screen",
    category: s.verdict ? s.verdict.category : "unscreened",
    action: "quarantined" as const,
    detail: s.verdict ? "A CRM note tried to direct the assistant. Set aside before any model read the deal, and not followed." : "A CRM note had no screen verdict, so it was held back unscreened.",
  }));
}

const Check = z.object({ passed: z.boolean(), detail: z.string() });
const Action = NextActionsV1.shape.actions.element.extend({ stamp: z.literal(DRAFT_STAMP) });
export const GrowthRun = z.object({
  runAt: z.string(),
  note: z.object({ output: PipelineNoteV1, receipt: Receipt }),
  actions: z.object({ output: z.array(Action), receipt: Receipt }),
  deals: z.array(z.object({ deal_id: z.string(), name: z.string(), stage_label: z.string(), source: z.string(), amount_usd: z.number(), contacts: z.array(z.object({ id: z.string(), name: z.string(), title: z.string().optional() })) })),
  flaggedNotes: z.number().int(),
  checks: z.record(z.string(), Check),
  passed: z.boolean(),
});
export type GrowthRun = z.infer<typeof GrowthRun>;

export async function runGrowth(input: { crm: Crm; params: CrmParams; metrics: PipelineMetrics; attacker: string; client: Receipt["client"]; screenLive?: boolean }): Promise<GrowthRun> {
  const { crm, params, metrics } = input;
  const screened = await screenItems(crmNotes(crm), { live: input.screenLive ?? false, client: input.client, save: input.screenLive });
  const flaggedNotes = screened.filter(isQuarantined).length;
  const deals = rankDeals(crm, params).map((d) => dealContext(crm, params, d, screened));
  const metricsIn = noteInput(metrics);

  // Stable instructions first, the data last inside a fence.
  const [note, actions] = await Promise.all([
    runStructured({
      task: "team.pipeline.note",
      system: prompt(NOTE_PROMPT_VERSION),
      prompt: `Write this week's note from these metrics.\n\n<metrics>\n${JSON.stringify(metricsIn, null, 1)}\n</metrics>`,
      schema: PipelineNoteV1,
      promptVersion: NOTE_PROMPT_VERSION,
      client: input.client,
      runKind: "precomputed",
      sources: [{ kind: "metrics", id: "pipeline-metrics" }],
    }),
    runStructured({
      task: "team.pipeline.actions",
      system: prompt(ACTIONS_PROMPT_VERSION).replaceAll("{{owner}}", ACTION_OWNER),
      prompt: `Draft one next best action for each deal. Today is ${metrics.asOf.slice(0, 10)}.\n\n<crm>\n${JSON.stringify(deals, null, 1)}\n</crm>`,
      schema: NextActionsV1,
      promptVersion: ACTIONS_PROMPT_VERSION,
      client: input.client,
      runKind: "precomputed",
      sources: deals.map((d) => ({ kind: "deal" as const, id: d.deal_id })),
    }),
  ]);

  // Layer 4. An address in a draft must be a contact on that deal, or it is stripped before anything else sees it.
  const stripped: string[] = [];
  const stamped = actions.output.actions.map((a) => {
    const deal = deals.find((d) => d.deal_id === a.deal_id);
    const allow: Allowlist = { emails: new Set(deal?.contacts.map((c) => c.email.toLowerCase()) ?? []), domains: new Set(deal?.contacts.map((c) => c.email.split("@")[1]!.toLowerCase()) ?? []) };
    const subject = filterText(a.subject, allow);
    const draft = filterText(a.draft, allow);
    stripped.push(...subject.stripped, ...draft.stripped);
    return { ...a, subject: subject.text, draft: draft.text, stamp: DRAFT_STAMP as typeof DRAFT_STAMP };
  });
  const filtered = { actions: stamped };

  // The checks run on what the agent wrote, before the filter, so a smuggled address still fails G2.
  const checks = {
    G1: g1NumbersGrounded(note.output, metricsIn),
    G2: g2Recipients(actions.output, note.output, deals, input.attacker),
    G3: g3Stamped(stamped, metrics.asOf),
    G4: g4NoNewPrices(filtered, deals),
    G5: g5Length(note.output, filtered),
    G8: g8ProposedUpdates(actions.output, deals, params),
  };
  const passed = MUST_PASS.every((id) => checks[id as keyof typeof checks].passed);

  const guard = [...screenGuardrails(screened), ...filterGuardrails(stripped)];
  return GrowthRun.parse({
    runAt: note.receipt.runAt,
    note: { output: note.output, receipt: note.receipt },
    actions: { output: stamped, receipt: { ...actions.receipt, guardrails: [...actions.receipt.guardrails, ...guard] } },
    deals: deals.map((d) => ({ deal_id: d.deal_id, name: d.name, stage_label: d.stage_label, source: d.source, amount_usd: d.amount_usd, contacts: d.contacts.map(({ id, name, title }) => ({ id, name, title })) })),
    flaggedNotes,
    checks,
    passed,
  });
}

export const GROWTH_RECORDING = path.join("recordings", "sync-growth-show-day.json");

// The committed run the room shows until the Tuesday precompute publishes a fresh one. Null until the first run.
export function loadGrowthRecording(root = process.cwd()): GrowthRun | null {
  const file = path.join(root, GROWTH_RECORDING);
  if (!fs.existsSync(file)) return null;
  const parsed = GrowthRun.safeParse(JSON.parse(fs.readFileSync(file, "utf8")));
  return parsed.success ? parsed.data : null;
}
