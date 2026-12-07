// The chief of staff agent (Conference room spec 3.8). One run writes the opening, each item's summary and minutes,
// the action items and a follow-up note to the team, from the agenda, the seeded discussion and the facts code
// computed. Code checks it before anything publishes, and code stamps the follow-up. There is no send tool.
import fs from "node:fs";
import path from "node:path";
import { z } from "zod";
import { Receipt } from "../engine/contracts";
import { runStructured } from "../engine/run";
import { SyncCosV1 } from "./contracts";
import { COS_MUST_PASS, COS_STAMP, c1NumbersGrounded, c2People, c3Dates, c4Addresses, c5Decisions, c6Style, c7Length } from "./cos-checks";
import type { CosInput } from "./cos-input";

export const COS_PROMPT_VERSION = "team-sync-cos.v1";

const prompt = (v: string) => fs.readFileSync(path.join(process.cwd(), "prompts", `${v}.md`), "utf8");

const Check = z.object({ passed: z.boolean(), detail: z.string() });
export const CosRun = z.object({
  runAt: z.string(),
  output: SyncCosV1,
  stamp: z.literal(COS_STAMP),
  receipt: Receipt,
  checks: z.record(z.string(), Check),
  passed: z.boolean(),
});
export type CosRun = z.infer<typeof CosRun>;

export function cosChecks(output: SyncCosV1, input: CosInput, attacker: string, stamp?: string) {
  return {
    C1: c1NumbersGrounded(output, input),
    C2: c2People(output, input),
    C3: c3Dates(output, input),
    C4: c4Addresses(output, attacker),
    C5: c5Decisions(output, input),
    C6: c6Style(output, stamp),
    C7: c7Length(output),
  };
}

export async function runCos(args: { input: CosInput; attacker: string; client: Receipt["client"] }): Promise<CosRun> {
  const { input } = args;
  // Stable instructions first, the data last inside a fence.
  const r = await runStructured({
    task: "team.sync.cos",
    system: prompt(COS_PROMPT_VERSION),
    prompt: `Write this week's sync paperwork. The sync is ${input.meeting.date} at ${input.meeting.time}.\n\n<sync>\n${JSON.stringify(input, null, 1)}\n</sync>`,
    schema: SyncCosV1,
    promptVersion: COS_PROMPT_VERSION,
    client: args.client,
    runKind: "precomputed",
    sources: [{ kind: "metrics", id: "sync-facts" }],
  });
  const checks = cosChecks(r.output, input, args.attacker, COS_STAMP);
  const passed = COS_MUST_PASS.every((id) => checks[id as keyof typeof checks].passed);
  return CosRun.parse({ runAt: r.receipt.runAt, output: r.output, stamp: COS_STAMP, receipt: r.receipt, checks, passed });
}

export const COS_RECORDING = path.join("recordings", "sync-cos-show-day.json");

// The committed run the room shows until the Tuesday precompute publishes a fresh one. Null until the first run.
export function loadCosRecording(root = process.cwd()): CosRun | null {
  const file = path.join(root, COS_RECORDING);
  if (!fs.existsSync(file)) return null;
  const parsed = CosRun.safeParse(JSON.parse(fs.readFileSync(file, "utf8")));
  return parsed.success ? parsed.data : null;
}
