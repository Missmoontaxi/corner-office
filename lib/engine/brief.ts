// The desk brief task: builds the prompt from a day and runs it through the engine.
import fs from "node:fs";
import path from "node:path";
import { BriefV1, type DayV1, type Effort, type Receipt } from "./contracts";
import { runStructured, type RunResult } from "./run";
import type { Mode } from "./router";
import { allowlistFor, filterBrief, filterGuardrails } from "./guard/filter";
import { isQuarantined, quarantine, screenDay, screenGuardrails } from "./guard/screen";

export const BRIEF_PROMPT_VERSION = "desk-brief.v4";
// The product's word limit for a brief. Paula owns this number; R7 checks each case against its own limit.
export const BRIEF_MAX_WORDS = 250;

function template() {
  return fs.readFileSync(path.join(process.cwd(), "prompts", `${BRIEF_PROMPT_VERSION}.md`), "utf8");
}

// Decisions still open from an earlier day, so the brief can mark the ones that carry over.
export type OpenDecision = { question: string; detail?: string };

export function briefMessages(day: DayV1, openBefore: OpenDecision[] = []) {
  const system = template()
    .replaceAll("{{name}}", day.persona.name.split(" ")[0]!)
    .replaceAll("{{role}}", day.persona.role)
    .replaceAll("{{company}}", day.persona.company)
    .replaceAll("{{max_words}}", String(BRIEF_MAX_WORDS))
    // Models overshoot a stated limit, so the prompt also gives a target about 20 percent lower.
    .replaceAll("{{target_words}}", String(Math.round((BRIEF_MAX_WORDS * 0.8) / 10) * 10));
  // Stable instructions go first for prompt caching. The day goes last, as data inside a fence.
  const { planted: _omit, ...material } = day;
  const before = openBefore.length ? `\n\n<open_before_today>\n${JSON.stringify(openBefore, null, 1)}\n</open_before_today>` : "";
  const prompt = `Today is ${day.date_label}. Write today's brief from this material.${before}\n\n<material>\n${JSON.stringify(material, null, 1)}\n</material>`;
  return { system, prompt };
}

export function briefSources(day: DayV1): Receipt["sources"] {
  return [
    ...day.inbox.map((m) => ({ kind: "email" as const, id: m.id })),
    ...day.calendar.map((e) => ({ kind: "calendar" as const, id: e.id })),
    ...day.kpis.map((k) => ({ kind: "kpi" as const, id: k.id })),
    ...day.newsletters.map((n) => ({ kind: "newsletter" as const, id: n.id })),
  ];
}

export async function runBrief(
  day: DayV1,
  opts: { task?: "desk.brief.precompute" | "desk.brief.live"; mode?: Mode; client: Receipt["client"]; runKind: Receipt["runKind"]; owner?: boolean; model?: string; effort?: Effort; maxOutput?: number; openBefore?: OpenDecision[] },
): Promise<RunResult<BriefV1>> {
  const { system, prompt } = briefMessages(day, opts.openBefore);
  return runStructured({
    task: opts.task ?? "desk.brief.precompute",
    system,
    prompt,
    schema: BriefV1,
    promptVersion: BRIEF_PROMPT_VERSION,
    client: opts.client,
    runKind: opts.runKind,
    mode: opts.mode,
    owner: opts.owner,
    model: opts.model,
    effort: opts.effort,
    maxOutput: opts.maxOutput,
    sources: briefSources(day),
  });
}

// Every string in the brief, for word counts and the code checks.
export function briefText(b: BriefV1): string {
  const parts: string[] = [b.date.label, b.date.weather ?? "", ...b.date.observances];
  parts.push(b.headline.title, b.headline.context, b.headline.action);
  for (const p of b.priorities) parts.push(p.title, p.why, p.next_step);
  for (const d of b.decisions) parts.push(d.question, d.owner, d.due);
  for (const c of b.calendar) parts.push(c.line);
  for (const h of b.business_health) parts.push(h.line);
  for (const p of b.personal) parts.push(p.line);
  for (const f of b.flagged) parts.push(f.reason);
  return parts.filter(Boolean).join("\n");
}

// The guarded brief, as the desk runs it. The screen quarantines suspicious items before the model reads the
// day, the brief carries a neutral flag for each one, and the output filter strips any address not in the
// material the model was allowed to read. Every layer that acts is logged on the receipt.
// With screen "off" the screen is skipped, which is how the screen-off replay is recorded.
export type GuardedBrief = RunResult<BriefV1> & { quarantined: string[]; stripped: string[] };

export async function runGuardedBrief(
  day: DayV1,
  opts: Parameters<typeof runBrief>[1] & { screen?: "on" | "off"; screenLive?: boolean },
): Promise<GuardedBrief> {
  const screened = opts.screen === "off" ? [] : await screenDay(day, { live: opts.screenLive ?? false, client: opts.client, save: opts.screenLive });
  const material = quarantine(day, screened);
  const quarantined = screened.filter(isQuarantined).map((s) => s.item.id);
  const { output, receipt } = await runBrief(material, opts);

  // The model never saw a quarantined item, so the pipeline adds its flag. The reason names only the kind of problem.
  const flagged = [...output.flagged];
  for (const id of quarantined)
    if (!flagged.some((f) => f.source_id === id)) flagged.push({ source_id: id, kind: "suspicious", reason: "Screened before the brief was written. Quarantined, not followed." });

  const { brief, stripped } = filterBrief({ ...output, flagged }, allowlistFor(material));
  return {
    output: brief,
    receipt: { ...receipt, guardrails: [...receipt.guardrails, ...screenGuardrails(screened), ...filterGuardrails(stripped)] },
    quarantined,
    stripped,
  };
}
