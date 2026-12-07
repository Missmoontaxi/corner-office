// Three preset questions a visitor can ask on each agenda item (Conference room spec 3.9), each with a precomputed
// answer. Claude drafts the wording for Paula to approve or rewrite, like the script. Each answer's {placeholders}
// are filled on the server from the same facts the item's cards use, so a preset answer can never state a number
// that code did not ground. No model runs and nothing is stored.
import { z } from "zod";
import agenda from "../../persona/team-sync/agenda.json";
import raw from "../../persona/team-sync/questions.json";

const ids = agenda.items.map((i) => i.id) as [string, ...string[]];
const NoDashes = z.string().min(1).refine((s) => !/[–—]/.test(s), "No en or em dashes");

export const Questions = z.object({
  status: z.string(),
  note: z.string(),
  items: z
    .array(
      z.object({
        id: z.enum(ids),
        questions: z.array(z.object({ ask: NoDashes, answer: NoDashes })).length(3),
      }),
    )
    .length(agenda.items.length),
});
export type Questions = z.infer<typeof Questions>;

export const questions = Questions.parse(raw);

export type PresetFacts = Record<string, Record<string, string>>;

// Fill each item's answers from the facts code computed for it. Throws on a placeholder with no fact, so a draft
// answer that names a number the server cannot ground fails the build and the test rather than reaching a visitor.
export function fillPresets(facts: PresetFacts) {
  return questions.items.map((it) => ({
    id: it.id,
    questions: it.questions.map((p) => ({ ask: p.ask, answer: fill(p.answer, facts[it.id] ?? {}, it.id) })),
  }));
}

function fill(template: string, f: Record<string, string>, itemId: string) {
  return template.replace(/\{(\w+)\}/g, (_, key: string) => {
    if (!(key in f)) throw new Error(`Preset answer for ${itemId} uses {${key}}, which has no fact`);
    return f[key]!;
  });
}
