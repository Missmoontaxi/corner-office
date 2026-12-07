// What the chief of staff agent reads (Conference room spec 3.8). The agenda, who is in the room, the seeded
// discussion and the team's decisions, and the facts code computed for each item. It never reads a CRM note, a
// contact or a draft email, so nothing untrusted reaches it.
import type { MeetingData } from "../room/meeting";
import { noteInput } from "./growth-input";
import { ACTION_LABELS } from "./contracts";
import { ADMISSION } from "./open-weights";
import { script } from "./script";

const DAY = 86_400_000;

// The show week runs Monday to Sunday around the sync. Every date the agent writes must fall inside it.
export function showWeek(asOf: string) {
  const d = new Date(`${asOf.slice(0, 10)}T12:00:00Z`);
  const monday = new Date(d.getTime() - ((d.getUTCDay() + 6) % 7) * DAY);
  const iso = (t: Date) => t.toISOString().slice(0, 10);
  return { from: iso(monday), to: iso(new Date(monday.getTime() + 6 * DAY)) };
}

type Parts = Pick<MeetingData, "asOf" | "slot" | "wrapUpMinutes" | "chair" | "people" | "items" | "handoff" | "pipeline" | "growth">;

export function cosInput(d: Parts) {
  const name = (cast: string) => d.people.find((p) => p.id === cast)?.name ?? cast;
  const gaps = d.handoff.artifacts.filter((a) => a.status === "Gap");
  return {
    meeting: {
      date: d.asOf.slice(0, 10),
      time: d.slot.time,
      minutes: d.items.reduce((n, i) => n + i.minutes, 0) + d.wrapUpMinutes,
      wrap_up_minutes: d.wrapUpMinutes,
      chair: d.chair.name,
      show_week: showWeek(d.asOf),
    },
    attendees: d.people.map((p) => ({ name: p.name, role: p.role })),
    agenda: d.items.map((i) => ({ item_id: i.id, title: i.title, minutes: i.minutes, question: i.question, owner: i.owner.name, with: i.with.map((w) => w.name) })),
    discussion: script.items.map((s) => ({
      item_id: s.id,
      lines: s.lines.map((l) => ({ speaker: name(l.cast), text: l.text })),
      team_decision: { call: s.decision.call, reason: s.decision.reason, conditions: s.decision.conditions, condition_count: s.decision.conditions.length },
    })),
    facts: {
      handoff: {
        artifacts: d.handoff.artifacts.length,
        ready: d.handoff.artifacts.length - gaps.length,
        gaps: gaps.length,
        gap_artifacts: gaps.map((a) => a.title),
        questions: d.handoff.questions.length,
        cost_ceiling_usd_per_brief: d.handoff.kill.cost_ceiling_usd_per_brief,
        pilot_weeks: d.handoff.kill.pilot_weeks,
      },
      pipeline: noteInput(d.pipeline),
      growth: d.growth
        ? {
            recommends: d.growth.note.output.recommends,
            actions: d.growth.actions.output.map((a) => ({ deal: d.growth!.deals.find((x) => x.deal_id === a.deal_id)?.name ?? a.deal_id, action: ACTION_LABELS[a.type], owner: a.owner, due: a.due })),
            crm_notes_set_aside: d.growth.flaggedNotes,
          }
        : null,
      open_weights: { ...ADMISSION },
    },
  };
}
export type CosInput = ReturnType<typeof cosInput>;
