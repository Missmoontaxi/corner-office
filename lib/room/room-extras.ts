// The whiteboard roadmap and the pastry-box easter egg (Conference room spec 15), a seeded draft Paula approves.
// The room reads these on the server and passes them to the scene. The roadmap places the three agenda items on
// this quarter's board; a loader check keeps every placed item and column honest. No model writes either.
import { z } from "zod";
import agenda from "../../persona/team-sync/agenda.json";
import raw from "../../persona/team-sync/room-extras.json";

const ids = agenda.items.map((i) => i.id) as [string, ...string[]];
const NoDashes = z.string().min(1).refine((s) => !/[–—]/.test(s), "No en or em dashes");

const Roadmap = z
  .object({
    quarter: NoDashes,
    columns: z.array(z.object({ id: z.string(), label: NoDashes })).min(1),
    items: z.array(z.object({ item: z.enum(ids), column: z.string(), note: NoDashes })).length(agenda.items.length),
  })
  .superRefine((r, ctx) => {
    const cols = new Set(r.columns.map((c) => c.id));
    for (const it of r.items) if (!cols.has(it.column)) ctx.addIssue({ code: "custom", message: `Roadmap item ${it.item} names column ${it.column}, which has no column` });
    if (new Set(r.items.map((i) => i.item)).size !== agenda.items.length) ctx.addIssue({ code: "custom", message: "The roadmap must place each agenda item exactly once" });
  });

export const RoomExtras = z.object({
  status: z.string(),
  note: z.string(),
  roadmap: Roadmap,
  easterEgg: z.object({ title: NoDashes, lines: z.array(NoDashes).min(1) }),
});
export type RoomExtras = z.infer<typeof RoomExtras>;

// The JSON uses snake_case for the easter egg, as the other seed files do. Map it before parsing.
export const roomExtras = RoomExtras.parse({ ...raw, easterEgg: (raw as { easter_egg: unknown }).easter_egg });
