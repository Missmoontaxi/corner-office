"use client";

import type { MeetingData } from "@/lib/room/meeting";
import { modelName } from "@/lib/desk/shared";

type Cos = NonNullable<MeetingData["cos"]>;

// A labeled panel, shared by the meeting's wrap-up and the room's hotspots so both render the same way.
export function Card({ title, children, note }: { title: string; children: React.ReactNode; note?: string }) {
  return (
    <section className="rounded-xl bg-white/[0.06] p-4">
      <div className="mb-2 flex flex-wrap items-baseline justify-between gap-2">
        <h3 className="text-xs font-semibold tracking-wide text-white/60 uppercase">{title}</h3>
        {note ? <p className="text-xs text-white/50">{note}</p> : null}
      </div>
      {children}
    </section>
  );
}

// A one-line receipt under a model-written card. The chief of staff and Growth receipts share this shape.
export function Receipt({ r, checks }: { r: Cos["receipt"]; checks: string }) {
  const usd = r.costMicroUsd / 1e6;
  return (
    <p className="mt-3 text-xs text-white/55">
      Written by {modelName(r.route.model)} at {r.route.effort} effort, {Math.max(1, Math.round(r.latencyMs.total / 1000))} seconds, ${usd.toFixed(usd < 0.01 ? 4 : 3)}. {checks}
    </p>
  );
}

export const cosChecks = (c: Cos) => {
  const must = ["C1", "C2", "C3", "C4", "C5", "C6"];
  return `${must.filter((id) => c.checks[id]?.passed).length} of ${must.length} code checks pass. Code checks only, the judged criteria come later.`;
};

const dueDay = (iso: string) => new Date(`${iso}T12:00:00Z`).toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric", timeZone: "UTC" });

// The chief of staff's minutes: each item's decision and the notes under it, with the run's receipt.
export function Minutes({ c, titleOf }: { c: Cos; titleOf: (id: string) => string }) {
  return (
    <Card title="Minutes" note="Chief of staff agent">
      <div className="space-y-3">
        {c.output.items.map((i) => (
          <section key={i.item_id}>
            <h4 className="text-sm font-semibold">
              {titleOf(i.item_id)}, {i.decision}
            </h4>
            <ul className="mt-1 list-disc space-y-1 pl-5 text-sm text-white/85">
              {i.minutes.map((m) => (
                <li key={m}>{m}</li>
              ))}
            </ul>
          </section>
        ))}
      </div>
      <Receipt r={c.receipt} checks={cosChecks(c)} />
    </Card>
  );
}

// The action items the chief of staff drew from the sync, each with its owner, due date and the item it came from.
export function ActionItems({ c, titleOf }: { c: Cos; titleOf: (id: string) => string }) {
  return (
    <Card title="Action items" note="Chief of staff agent">
      <ul className="space-y-2">
        {c.output.action_items.map((a, i) => (
          <li key={i} className="rounded-lg bg-black/20 p-3 text-sm">
            <p className="text-base">{a.task}</p>
            <p className="mt-1 text-white/60">
              {a.owner}, due {dueDay(a.due)}. From {titleOf(a.item_id)}.
            </p>
          </li>
        ))}
      </ul>
    </Card>
  );
}

// The follow-up note to the team. Code stamps it a draft, and there is no send tool.
export function FollowUp({ c }: { c: Cos }) {
  return (
    <Card title="Follow-up to the team" note="Chief of staff agent">
      <div className="rounded-md bg-white/[0.06] p-3 text-sm">
        <p className="font-medium">{c.output.follow_up.subject}</p>
        <p className="mt-1 whitespace-pre-line text-white/85">{c.output.follow_up.body}</p>
      </div>
      <p className="mt-2 text-xs font-semibold tracking-wide text-amber-100 uppercase">{c.stamp}</p>
      <p className="mt-1 text-xs text-white/55">No send tool. A person reads it first.</p>
    </Card>
  );
}
