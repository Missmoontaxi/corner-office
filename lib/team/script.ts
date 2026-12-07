// The people's lines and the team's decisions (persona/team-sync/script.json), a seeded script Paula approves.
// The schema keeps it to the room's cast and calls. Its numbers are checked against code in script.test.ts.
import { z } from "zod";
import agenda from "../../persona/team-sync/agenda.json";
import roster from "../../persona/team-sync/roster.json";
import raw from "../../persona/team-sync/script.json";

const attending = new Set(roster.people.map((p) => p.cast));
const calls = agenda.calls as [string, ...string[]];
const NoDashes = z.string().min(1).refine((s) => !/[\u2013\u2014]/.test(s), "No en or em dashes");

export const Script = z.object({
  status: z.string(),
  note: z.string(),
  items: z
    .array(
      z.object({
        id: z.enum(agenda.items.map((i) => i.id) as [string, ...string[]]),
        lines: z.array(z.object({ cast: z.string().refine((c) => attending.has(c), "Speaker is not in the room"), text: NoDashes })).min(2),
        decision: z.object({ call: z.enum(calls), reason: NoDashes, conditions: z.array(NoDashes) }),
        send_back_reasons: z.array(NoDashes).length(3),
      }),
    )
    .length(agenda.items.length),
});
export type Script = z.infer<typeof Script>;

export const script = Script.parse(raw);
export const scriptItem = (id: string) => script.items.find((i) => i.id === id)!;
