// Agenda item 1's questions, answers and kill criteria (Conference room spec 5.2 to 5.4). The words are Paula's and
// live in persona/team-sync/handoff.json. This file only checks their shape and hands them to the room, so a broken
// edit fails the build instead of reaching a visitor.
import { z } from "zod";
import data from "../../persona/team-sync/handoff.json";

const LENSES = ["dependency_management", "error_handling", "test_coverage", "observability", "on_call", "maintenance"] as const;
const Lens = z.enum(LENSES);
// Room copy never carries an em or en dash.
const Copy = z.string().min(1).refine((s) => !/[\u2013\u2014]/.test(s), "contains an em or en dash");

export const Handoff = z
  .object({
    status: z.string(),
    note: z.string(),
    credit: Copy,
    lenses: z.record(Lens, Copy),
    artifacts: z.array(z.object({ id: z.string(), title: Copy, lens: Lens, files: z.array(z.string().min(1)).min(1) })).length(8),
    questions: z
      .array(
        z.object({
          id: z.string().regex(/^Q\d+$/),
          lens: Lens,
          artifacts: z.array(z.string()).min(1),
          metrics: z.array(z.string().regex(/^[a-z0-9_]+$/)).min(1),
          ask: Copy.refine((s) => s.endsWith("?"), "a question ends in a question mark"),
          answer: Copy,
        }),
      )
      .length(10),
    kill: z.object({
      summary: Copy,
      cost_ceiling_usd_per_brief: z.number().positive(),
      pilot_weeks: z.number().int().positive(),
      criteria: z.array(z.object({ id: z.string(), trigger: Copy, action: Copy })).min(2).max(3),
    }),
  })
  .superRefine((h, ctx) => {
    const ids = new Set(h.artifacts.map((a) => a.id));
    h.questions.forEach((q, i) => {
      if (q.id !== `Q${i + 1}`) ctx.addIssue({ code: "custom", message: `question ${i + 1} is ${q.id}` });
      for (const a of q.artifacts) if (!ids.has(a)) ctx.addIssue({ code: "custom", message: `${q.id} names missing artifact ${a}` });
    });
    for (const l of LENSES) if (!h.questions.some((q) => q.lens === l)) ctx.addIssue({ code: "custom", message: `no question in lens ${l}` });
  });
export type Handoff = z.infer<typeof Handoff>;

export const handoff: Handoff = Handoff.parse(data);

// Sentences in an answer, for the two-or-three-sentence guide. Paula's Q9 runs longer on purpose, so this informs
// the layout and never fails the build.
export const sentences = (s: string) => s.split(/(?<=[.?!])\s+/).filter(Boolean).length;
