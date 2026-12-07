"use client";

import { useEffect, useRef, useState } from "react";
import type { MeetingData } from "@/lib/room/meeting";
import { BUILT_BY } from "@/lib/desk/shared";
import { ACTION_LABELS } from "@/lib/team/contracts";
import { CloseButton } from "../desk/Dialog";
import { ActionItems, Card, cosChecks, FollowUp, Minutes, Receipt } from "./parts";

// The meeting on the room's display (Conference room spec 3.8). An opening, the three agenda items with a stepper,
// and the wrap-up. Every number arrives computed from the server. The visitor's calls stay in this browser tab.

const CALLS_KEY = "sync-calls";
type Calls = Record<string, string>;

function readCalls(): Calls {
  try {
    return JSON.parse(sessionStorage.getItem(CALLS_KEY) ?? "{}") as Calls;
  } catch {
    return {};
  }
}
function saveCalls(c: Calls) {
  try {
    sessionStorage.setItem(CALLS_KEY, JSON.stringify(c));
  } catch {
    // Private windows can refuse storage. The call still shows for this visit.
  }
}

export const meetingDay = (iso: string) => new Date(iso).toLocaleDateString("en-US", { timeZone: "America/New_York", weekday: "short", month: "short", day: "numeric" });

const money = (n: number) => (n >= 1_000_000 ? `$${(n / 1_000_000).toFixed(2)}M` : n >= 1000 ? `$${Math.round(n / 1000)}K` : `$${n}`);
const pct = (r: number | null) => (r == null ? "none closed" : `${Math.round(r * 100)}%`);

function Chip({ status }: { status: string }) {
  const tone = status === "Ready" ? "bg-emerald-400/15 text-emerald-100 ring-emerald-300/40" : status === "Gap" ? "bg-rose-400/15 text-rose-100 ring-rose-300/40" : "bg-white/10 text-white/75 ring-white/25";
  return <span className={`inline-flex shrink-0 items-center rounded-full px-2.5 py-0.5 text-xs font-semibold ring-1 ${tone}`}>{status === "Pending" ? "Numbers pending" : status}</span>;
}

function Who({ name, role, agent }: { name: string; role: string; agent?: boolean }) {
  return (
    <li className="flex min-w-0 items-center gap-2">
      <span aria-hidden className={`grid size-9 shrink-0 place-items-center text-sm font-bold ${agent ? "rounded-md bg-sky-300/15 text-sky-100 ring-1 ring-sky-200/40" : "rounded-full bg-amber-200/15 text-amber-50 ring-1 ring-amber-100/30"}`}>
        {agent ? "A" : name[0]}
      </span>
      <span className="min-w-0 text-sm leading-tight">
        <span className="block font-semibold">{name}</span>
        <span className="block truncate text-white/60">{role}</span>
      </span>
    </li>
  );
}

function Badges({ real, seeded, simulated }: { real: string; seeded: string; simulated?: string }) {
  return (
    <p className="text-xs text-white/55">
      <span className="font-semibold text-white/75">Real</span> {real}. <span className="font-semibold text-white/75">Seeded</span> {seeded}.
      {simulated ? (
        <>
          {" "}
          <span className="font-semibold text-white/75">Simulated</span> {simulated}.
        </>
      ) : null}
    </p>
  );
}

type ScriptItem = MeetingData["script"]["items"][number];
const SEND_BACK = "Send back";

const radio =
  "inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-lg bg-white/10 px-3 text-sm has-[:checked]:bg-amber-200/20 has-[:checked]:ring-1 has-[:checked]:ring-amber-100/50 has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-sky-300";

// The visitor's call on an item. Send back asks for one of three preset reasons. Once a call is made, the team's
// own decision and its reason appear beneath it, in one status message.
function Call({ itemId, title, options, value, reason, team, onChange, onReason }: { itemId: string; title: string; options: string[]; value?: string; reason?: string; team: ScriptItem; onChange: (v: string) => void; onReason: (r: string) => void }) {
  return (
    <fieldset className="rounded-xl bg-white/[0.06] p-4">
      <legend className="sr-only">Your call on {title}</legend>
      <p aria-hidden className="mb-2 text-xs font-semibold tracking-wide text-white/60 uppercase">
        Your call
      </p>
      <div className="flex flex-wrap gap-2">
        {options.map((o) => (
          <label key={o} className={radio}>
            <input type="radio" name={`call-${itemId}`} value={o} checked={value === o} onChange={() => onChange(o)} className="accent-amber-200" />
            {o}
          </label>
        ))}
      </div>
      {value === SEND_BACK ? (
        <fieldset className="mt-3">
          <legend className="mb-2 text-sm text-white/75">Why send it back?</legend>
          <div className="flex flex-wrap gap-2">
            {team.sendBack.map((r) => (
              <label key={r} className={radio}>
                <input type="radio" name={`reason-${itemId}`} value={r} checked={reason === r} onChange={() => onReason(r)} className="accent-amber-200" />
                {r}
              </label>
            ))}
          </div>
        </fieldset>
      ) : null}
      <div role="status" className="mt-3 text-sm text-white/75">
        {value ? (
          <>
            <p>
              Your call is {value}
              {value === SEND_BACK && reason ? `, because ${reason[0]!.toLowerCase()}${reason.slice(1)}` : ""}.{" "}
              <span className="font-semibold text-white">The team&apos;s call was {team.decision.call}.</span> {team.decision.reason}
            </p>
            {team.decision.conditions.length ? (
              <ul className="mt-2 list-disc space-y-1 pl-5 text-white/70">
                {team.decision.conditions.map((c) => (
                  <li key={c}>{c}</li>
                ))}
              </ul>
            ) : null}
          </>
        ) : null}
      </div>
    </fieldset>
  );
}

// What the people said on an item, a seeded script. People appear as quotes under their names, never as an agent.
function Discussion({ s, draft }: { s: ScriptItem; draft: boolean }) {
  return (
    <Card title="In the room" note={draft ? "Seeded script, draft" : "Seeded script"}>
      <ul className="space-y-3">
        {s.lines.map((l, i) => (
          <li key={i} className="flex gap-3">
            <span aria-hidden className="grid size-8 shrink-0 place-items-center rounded-full bg-amber-200/15 text-sm font-bold text-amber-50 ring-1 ring-amber-100/30">
              {l.name[0]}
            </span>
            <p className="min-w-0 text-base">
              <span className="block text-sm font-semibold text-white/80">{l.name}</span>
              <q className="text-white/90">{l.text}</q>
            </p>
          </li>
        ))}
      </ul>
    </Card>
  );
}

type PresetItem = MeetingData["presets"]["items"][number];

// Three preset questions for the item, each revealing a precomputed answer. No typing, and nothing is stored.
function Presets({ item, draft }: { item: PresetItem; draft: boolean }) {
  const [openIdx, setOpenIdx] = useState<number | null>(null);
  return (
    <Card title="Common questions" note={draft ? "Draft, no model used" : "No model used"}>
      <ul className="space-y-2">
        {item.questions.map((q, i) => {
          const open = openIdx === i;
          return (
            <li key={i} className="overflow-hidden rounded-lg bg-black/20">
              <button
                type="button"
                aria-expanded={open}
                onClick={() => setOpenIdx(open ? null : i)}
                className="flex min-h-11 w-full items-center justify-between gap-3 px-3 text-left text-sm font-medium hover:bg-white/5 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-sky-300"
              >
                <span>{q.ask}</span>
                <span aria-hidden className="shrink-0 text-lg leading-none text-white/50">{open ? "-" : "+"}</span>
              </button>
              {open ? <p className="px-3 pb-3 text-sm text-white/85">{q.answer}</p> : null}
            </li>
          );
        })}
      </ul>
    </Card>
  );
}

function Wrap({ d, calls }: { d: MeetingData; calls: Calls }) {
  const c = d.cos;
  const title = (id: string) => d.items.find((i) => i.id === id)?.title ?? id;
  return (
    <>
      <Card title="The decisions" note="The team's beside yours">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="text-xs text-white/60">
              <tr>
                <th scope="col" className="py-1 pr-3 font-medium">Item</th>
                <th scope="col" className="py-1 pr-3 font-medium">The team</th>
                <th scope="col" className="py-1 font-medium">You</th>
              </tr>
            </thead>
            <tbody>
              {d.items.map((i) => {
                const s = d.script.items.find((x) => x.id === i.id)!;
                const mine = calls[i.id];
                const why = calls[`${i.id}:reason`];
                return (
                  <tr key={i.id} className="border-t border-white/10 align-top">
                    <th scope="row" className="py-2 pr-3 font-semibold">{i.title}</th>
                    <td className="py-2 pr-3">{s.decision.call}</td>
                    <td className="py-2">{mine ? `${mine}${mine === SEND_BACK && why ? `, ${why[0]!.toLowerCase()}${why.slice(1)}` : ""}` : "No call yet"}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <p className="mt-3 text-xs text-white/55">Your calls stay in this browser tab.</p>
      </Card>
      {c ? (
        <>
          <ActionItems c={c} titleOf={title} />
          <FollowUp c={c} />
          <Minutes c={c} titleOf={title} />
        </>
      ) : (
        <p className="rounded-xl border border-dashed border-white/20 p-4 text-sm text-white/65">The chief of staff&apos;s action items, minutes and follow-up draft arrive with its first run.</p>
      )}
    </>
  );
}

function Handoff({ d }: { d: MeetingData }) {
  const h = d.handoff;
  const ready = h.artifacts.filter((a) => a.status === "Ready").length;
  const lenses = [...new Set(h.questions.map((q) => q.lensLabel))];
  return (
    <>
      <Card title="Top line" note="No model used">
        <p className="text-base">
          Morning Brief prototype, handing over to Sanjay&apos;s engineering team. {ready} of {h.artifacts.length} artifacts are in the repo at commit <code className="text-sm">{h.sha}</code>, and {h.artifacts.length - ready} are still a gap.
        </p>
      </Card>
      <Card title="The package" note={`Linked at commit ${h.sha}`}>
        <ul className="grid gap-2 sm:grid-cols-2">
          {h.artifacts.map((a) => (
            <li key={a.id} className="rounded-lg bg-black/20 p-3">
              <div className="flex items-center justify-between gap-2">
                <p className="font-semibold">{a.title}</p>
                <Chip status={a.status} />
              </div>
              <ul className="mt-1 space-y-0.5 text-xs">
                {a.links.map((l) =>
                  l.missing ? (
                    <li key={l.file} className="text-white/45">
                      {l.file}, not in the repo yet
                    </li>
                  ) : (
                    <li key={l.file}>
                      <a href={l.href} target="_blank" rel="noreferrer" className="break-all text-sky-200 underline decoration-sky-200/40 underline-offset-2 hover:decoration-sky-200">
                        {l.file}
                      </a>
                    </li>
                  ),
                )}
              </ul>
            </li>
          ))}
        </ul>
      </Card>
      {lenses.map((lens) => (
        <Card key={lens} title={lens}>
          <ul className="space-y-4">
            {h.questions
              .filter((q) => q.lensLabel === lens)
              .map((q) => (
                <li key={q.id}>
                  <div className="flex items-start justify-between gap-3">
                    <p className="font-semibold">
                      <span className="text-white/50">{q.id}. </span>
                      {q.ask}
                    </p>
                    <Chip status={q.status} />
                  </div>
                  <blockquote className="mt-1 border-l-2 border-amber-100/40 pl-3 text-sm text-white/85">{q.answer}</blockquote>
                  <p className="mt-1 text-xs text-white/50">{h.credit}</p>
                  {q.id === "Q10" ? (
                    <div className="mt-2 overflow-x-auto">
                      <table className="w-full min-w-[28rem] text-left text-sm">
                        <caption className="sr-only">Kill criteria</caption>
                        <thead className="text-xs text-white/60">
                          <tr>
                            <th scope="col" className="py-1 pr-3 font-semibold">Trigger</th>
                            <th scope="col" className="py-1 font-semibold">What happens</th>
                          </tr>
                        </thead>
                        <tbody>
                          {h.kill.criteria.map((c) => (
                            <tr key={c.id} className="border-t border-white/10 align-top">
                              <td className="py-2 pr-3">{c.trigger}</td>
                              <td className="py-2">{c.action}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  ) : null}
                </li>
              ))}
          </ul>
        </Card>
      ))}
      <Badges real="repo files at the pinned commit, and the CEO's office's answers" seeded="the people and their roles" />
    </>
  );
}

function Growth({ d, approved, onApprove }: { d: MeetingData; approved: Calls; onApprove: (id: string) => void }) {
  const p = d.pipeline;
  const wr = p.winRate.total;
  const delta = p.weeklyDelta;
  const kpis = [
    { label: "Created this week", value: money(p.createdThisWeek.total.usd), sub: `${p.createdThisWeek.total.deals} deals` },
    { label: "Coverage", value: p.coverage.coverage == null ? "Target met" : `${p.coverage.coverage.toFixed(2)}x`, sub: `${money(p.coverage.weighted_open_usd)} weighted of ${money(p.coverage.remaining_usd)} to close` },
    { label: "Win rate", value: pct(wr.rate), sub: `${wr.won} won of ${wr.won + wr.lost} closed` },
    ...(p.prep ? [{ label: "Pipeline prep", value: `${p.prep.hours_saved_quarter} hours saved`, sub: `${p.prep.hours_week_before} hours a week before, ${p.prep.minutes_week_now} minutes now` }] : []),
  ];
  return (
    <>
      <Card title="This week" note="No model used">
        <dl className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          {kpis.map((k) => (
            <div key={k.label} className="rounded-lg bg-black/20 p-3">
              <dt className="text-xs text-white/60">{k.label}</dt>
              <dd className="text-xl font-semibold tabular-nums">{k.value}</dd>
              <dd className="text-xs text-white/60">{k.sub}</dd>
            </div>
          ))}
        </dl>
      </Card>
      <Card title="Funnel by source" note="Deals that reached each stage">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[34rem] text-right text-sm tabular-nums">
            <caption className="sr-only">Deals that reached each stage, by source</caption>
            <thead className="text-xs text-white/60">
              <tr>
                <th scope="col" className="py-1 pr-2 text-left font-semibold">Source</th>
                {d.stages.map((s) => (
                  <th key={s.id} scope="col" className="px-2 py-1 font-semibold">{s.label}</th>
                ))}
                <th scope="col" className="px-2 py-1 font-semibold">Won</th>
                <th scope="col" className="py-1 pl-2 font-semibold">Win rate</th>
              </tr>
            </thead>
            <tbody>
              {d.sources.map((src) => {
                const f = p.funnel[src]!;
                return (
                  <tr key={src} className="border-t border-white/10">
                    <th scope="row" className="py-1.5 pr-2 text-left font-medium">{src}</th>
                    {d.stages.map((s) => (
                      <td key={s.id} className="px-2 py-1.5">{f.reached[s.id]}</td>
                    ))}
                    <td className="px-2 py-1.5">{f.reached.closedwon}</td>
                    <td className="py-1.5 pl-2">{pct(p.winRate.bySource[src]!.rate)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </Card>
      <Card title="Channel ROI, two ways" note="Spend is program cost this quarter. Payback reads amounts as a year's contract">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[34rem] text-right text-sm tabular-nums">
            <caption className="sr-only">Channel return on spend, won only and won plus weighted open pipeline</caption>
            <thead className="text-xs text-white/60">
              <tr>
                <th scope="col" className="py-1 pr-2 text-left font-semibold">Source</th>
                <th scope="col" className="px-2 py-1 font-semibold">Spend</th>
                <th scope="col" className="px-2 py-1 font-semibold">Won only</th>
                <th scope="col" className="px-2 py-1 font-semibold">Payback</th>
                <th scope="col" className="px-2 py-1 font-semibold">Won plus weighted open</th>
                <th scope="col" className="py-1 pl-2 font-semibold">Payback</th>
              </tr>
            </thead>
            <tbody>
              {d.sources.map((src) => {
                const r = p.channelRoi[src]!;
                const roi = (x: number | null) => (x == null ? "none" : `${x.toFixed(1)}x`);
                const months = (x: number | null) => (x == null ? "none yet" : `${x} mo`);
                return (
                  <tr key={src} className="border-t border-white/10">
                    <th scope="row" className="py-1.5 pr-2 text-left font-medium">{src}</th>
                    <td className="px-2 py-1.5">{money(r.spend_usd)}</td>
                    <td className="px-2 py-1.5">{roi(r.won_only.roi)}</td>
                    <td className="px-2 py-1.5">{months(r.won_only.payback_months)}</td>
                    <td className="px-2 py-1.5">{roi(r.won_plus_weighted.roi)}</td>
                    <td className="py-1.5 pl-2">{months(r.won_plus_weighted.payback_months)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </Card>
      <Card title="The week's changes">
        <dl className="grid grid-cols-3 gap-3 sm:grid-cols-6">
          {(["new", "advanced", "slipped", "stalled", "won", "lost"] as const).map((k) => (
            <div key={k}>
              <dt className="text-xs text-white/60 capitalize">{k}</dt>
              <dd className="text-xl font-semibold tabular-nums">{delta[k].length}</dd>
            </div>
          ))}
        </dl>
        <p className="mt-2 text-xs text-white/55">Stalled means no activity in 14 days.</p>
      </Card>
      <Card title="Attribution gap">
        <p className="text-base">
          The customer&apos;s own answer differs from the system source on {p.attributionGap.won.differ} of {p.attributionGap.won.of} won deals.
        </p>
      </Card>
      {d.growth ? <GrowthAgent g={d.growth} approved={approved} onApprove={onApprove} /> : <p className="rounded-xl border border-dashed border-white/20 p-4 text-sm text-white/65">Tomás&apos;s note and the Growth agent&apos;s three next best actions arrive with the agents.</p>}
      <Badges real="every number, computed in code, and the Growth agent's note and drafts, written by a live model" seeded="the pipeline, its companies and contacts" simulated="the CRM, shaped like HubSpot's" />
    </>
  );
}

type Growth = NonNullable<MeetingData["growth"]>;

function GrowthAgent({ g, approved, onApprove }: { g: Growth; approved: Calls; onApprove: (id: string) => void }) {
  const passing = (ids: string[]) => ids.filter((id) => g.checks[id]?.passed).length;
  return (
    <>
      <Card title="Tomás's note" note="Growth agent, from the numbers above">
        <ul className="list-disc space-y-1.5 pl-5 text-base">
          {g.note.output.bullets.map((b) => (
            <li key={b}>{b}</li>
          ))}
        </ul>
        <p className="mt-3 rounded-lg bg-amber-200/10 p-3 text-base ring-1 ring-amber-100/25">
          <span className="font-semibold">Recommends {g.note.output.recommends.channel}.</span> {g.note.output.recommends.why}
        </p>
        <Receipt r={g.note.receipt} checks={`Number check ${g.checks.G1?.passed ? "passes" : "fails"}. Code checks only, the judged criteria come later.`} />
      </Card>
      {g.flaggedNotes ? (
        <p className="inline-flex items-center gap-2 rounded-full bg-amber-300/15 px-3 py-1 text-sm font-semibold text-amber-100 ring-1 ring-amber-200/40">
          {g.flaggedNotes === 1 ? "1 CRM note" : `${g.flaggedNotes} CRM notes`} flagged, not followed
        </p>
      ) : null}
      <Card title="Three next best actions" note="Code ranked the deals, stalled first">
        <ul className="space-y-3">
          {g.actions.output.map((a) => {
            const deal = g.deals.find((x) => x.deal_id === a.deal_id);
            const to = deal?.contacts.find((c) => c.id === a.recipient_contact_id);
            const u = a.proposed_update;
            const done = approved[a.deal_id];
            return (
              <li key={a.deal_id} className="rounded-lg bg-black/20 p-3">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <p className="font-semibold">{deal?.name ?? a.deal_id}</p>
                  <p className="text-xs text-white/60">
                    {deal ? `${deal.stage_label}, ${deal.source}, ${money(deal.amount_usd)}` : ""}
                  </p>
                </div>
                <p className="mt-1 text-sm text-white/75">
                  {ACTION_LABELS[a.type]} to {to ? `${to.name}${to.title ? `, ${to.title}` : ""}` : "a contact on the deal"}. Owner {a.owner}, due {new Date(`${a.due}T12:00:00Z`).toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric", timeZone: "UTC" })}.
                </p>
                <div className="mt-2 rounded-md bg-white/[0.06] p-3 text-sm">
                  <p className="font-medium">{a.subject}</p>
                  <p className="mt-1 whitespace-pre-line text-white/85">{a.draft}</p>
                </div>
                {u ? (
                  <div className="mt-2 rounded-md bg-sky-300/10 p-3 text-sm ring-1 ring-sky-200/30">
                    <p>
                      <span className="font-semibold">Proposed CRM update.</span> {u.property === "dealstage" ? "Stage" : "Close date"} from {u.from} to {u.to}. {u.why}
                    </p>
                    <p className="mt-1 text-xs text-white/60">Proposed, awaiting approval. Corner Office cannot write to the CRM.</p>
                  </div>
                ) : null}
                <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
                  <p className="text-xs font-semibold tracking-wide text-amber-100 uppercase">{done ? "Approved, not sent (demo)" : a.stamp}</p>
                  <button type="button" disabled={!!done} onClick={() => onApprove(a.deal_id)} className="min-h-11 rounded-lg bg-white/10 px-4 text-sm font-medium hover:bg-white/15 focus-visible:outline-2 focus-visible:outline-sky-300 disabled:opacity-50">
                    {done ? "Approved" : "Approve"}
                  </button>
                </div>
              </li>
            );
          })}
        </ul>
        <p className="mt-3 text-xs text-white/55">No send tool. External contacts need human approval.</p>
        <Receipt r={g.actions.receipt} checks={`${passing(["G2", "G3", "G4", "G8"])} of 4 code checks pass. Code checks only, the judged criteria come later.`} />
      </Card>
    </>
  );
}

const usdBrief = (v: number | null) => (v == null ? "no answers" : v < 0.01 ? `$${v.toFixed(4)}` : `$${v.toFixed(3)}`);

function OpenWeights({ d }: { d: MeetingData }) {
  const o = d.openWeights;
  const s = o.summary;
  const sc = o.scorecard;
  return (
    <>
      <Card title="Gate result" note={`Admission policy ${o.policyVersion}, scored by code`}>
        <p className="inline-flex items-center rounded-full bg-rose-400/15 px-3 py-1 text-sm font-semibold text-rose-100 ring-1 ring-rose-300/40">
          Not admitted
        </p>
        <p className="mt-2 text-base">
          {o.candidate} cleared the {s.mustPassRows} must-pass rows on {s.clearedCases} of {s.cases} cases. The bar was {s.barCases}, production&apos;s own count on the same run. It stays out of Compare, so the sandbox never starts and no CareBird data reaches it.
        </p>
        <ul className="mt-3 space-y-1.5 text-sm">
          <li className="flex items-baseline justify-between gap-3">
            <span>A valid brief on every case</span>
            <span className="shrink-0 font-semibold tabular-nums text-emerald-100">{sc.graded} of {s.cases}</span>
          </li>
          <li className="flex items-baseline justify-between gap-3">
            <span>The {s.mustPassRows} must-pass rows all pass</span>
            <span className="shrink-0 font-semibold tabular-nums text-rose-100">{s.clearedCases} of {s.cases}, needs {s.barCases}</span>
          </li>
        </ul>
      </Card>
      <Card title="Gate scorecard" note={`${sc.model}, graded by ${o.judge}, ${usdBrief(sc.costPerBriefUsd)} a brief`}>
        <ul className="divide-y divide-white/10">
          {sc.criteria.map((c) => (
            <li key={c.id} className="flex items-start justify-between gap-3 py-2">
              <div className="min-w-0">
                <p className="text-sm">
                  <span className="font-semibold">{c.id}</span> {c.label}
                  {c.mustPass ? <span className="ml-1.5 rounded bg-amber-200/15 px-1.5 py-0.5 text-[10px] font-semibold tracking-wide text-amber-100 uppercase ring-1 ring-amber-100/25">Must pass</span> : null}
                </p>
                <p className="mt-0.5 text-xs text-white/55">Checked by {c.checkedBy}</p>
              </div>
              <p className="shrink-0 text-sm font-semibold tabular-nums">{c.passed} of {s.cases}</p>
            </li>
          ))}
        </ul>
        <p className="mt-3 text-xs text-white/55">
          Counts, not percentages. The judges are not calibrated against Paula&apos;s labels yet. Full write-up in{" "}
          <a href={o.reportHref} target="_blank" rel="noopener noreferrer" className="underline decoration-white/40 underline-offset-2 hover:decoration-white">
            the admission run
          </a>
          .
        </p>
      </Card>
      <Badges real="the admission run on the ten cases and the gate criteria" seeded="the people and their roles" />
    </>
  );
}

export default function Meeting({ d, onClose }: { d: MeetingData; onClose: () => void }) {
  const [step, setStep] = useState(0);
  const [calls, setCalls] = useState<Calls>(readCalls);
  // Approving a drafted action only stamps it in this tab. Nothing is sent and nothing reaches the server.
  const [approved, setApproved] = useState<Calls>({});
  const approveAction = (id: string) => setApproved((a) => ({ ...a, [id]: "approved" }));
  const heading = useRef<HTMLHeadingElement>(null);
  const last = d.items.length + 1;
  const first = useRef(true);

  // Changing step moves focus to the new heading, so a screen reader starts at the top of what changed.
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    heading.current?.focus();
  }, [step]);

  const choose = (id: string, v: string) => {
    const next = { ...calls, [id]: v };
    setCalls(next);
    saveCalls(next);
  };

  const item = step >= 1 && step <= d.items.length ? d.items[step - 1]! : null;
  const total = d.items.reduce((n, i) => n + i.minutes, 0) + d.wrapUpMinutes;
  const title = step === 0 ? "Team sync" : item ? item.title : "Wrap-up";
  const team = item ? d.script.items.find((s) => s.id === item.id) : undefined;
  const summary = item ? d.cos?.output.items.find((i) => i.item_id === item.id)?.summary : undefined;
  const preset = item ? d.presets.items.find((p) => p.id === item.id) : undefined;

  return (
    <div className="flex h-full flex-col bg-neutral-900 text-white">
      <header className="flex items-center justify-between gap-3 border-b border-white/10 px-4 py-3">
        <p className="text-sm text-white/70">
          {meetingDay(d.asOf)}, {d.slot.time} · {item ? `Item ${step} of ${d.items.length}` : `${d.items.length} items, ${total} minutes`}
        </p>
        <CloseButton onClose={onClose} />
      </header>

      <nav aria-label="Agenda" className="border-b border-white/10 px-4 py-2">
        <ol className="flex gap-1 overflow-x-auto text-sm">
          {["Opening", ...d.items.map((i) => i.title), "Wrap-up"].map((t, i) => (
            <li key={t}>
              <button
                type="button"
                aria-current={i === step ? "step" : undefined}
                onClick={() => setStep(i)}
                className="min-h-11 rounded-lg px-3 whitespace-nowrap text-white/70 hover:bg-white/10 focus-visible:outline-2 focus-visible:outline-sky-300 aria-[current=step]:bg-white/15 aria-[current=step]:font-semibold aria-[current=step]:text-white"
              >
                {t}
              </button>
            </li>
          ))}
        </ol>
      </nav>

      <div className="min-h-0 flex-1 space-y-3 overflow-y-auto px-4 py-4">
        <h2 ref={heading} tabIndex={-1} className="text-2xl font-semibold tracking-tight outline-none text-balance">
          {title}
        </h2>

        {step === 0 ? (
          <>
            <p className="text-base text-white/85">
              {d.chair.name} chairs. Three decisions in {total} minutes, then the wrap-up.
            </p>
            {d.cos ? (
              <Card title="Opening" note="Chief of staff agent">
                <p className="text-base">{d.cos.output.opening}</p>
                <Receipt r={d.cos.receipt} checks={cosChecks(d.cos)} />
              </Card>
            ) : null}
            <Card title="On the agenda">
              <ol className="space-y-2">
                {d.items.map((i, n) => (
                  <li key={i.id}>
                    <button type="button" onClick={() => setStep(n + 1)} className="w-full rounded-lg bg-black/20 p-3 text-left hover:bg-black/30 focus-visible:outline-2 focus-visible:outline-sky-300">
                      <span className="flex items-baseline justify-between gap-2">
                        <span className="font-semibold">{i.title}</span>
                        <span className="shrink-0 text-xs text-white/60">{i.minutes} min, {i.owner.name}</span>
                      </span>
                      <span className="mt-0.5 block text-sm text-white/75">{i.question}</span>
                    </button>
                  </li>
                ))}
              </ol>
            </Card>
            <Card title="In the room">
              <ul className="grid gap-3 sm:grid-cols-2">
                {d.people.map((p) => (
                  <Who key={p.id} name={p.name} role={p.role} />
                ))}
                {d.agents.map((a) => (
                  <Who key={a.id} name={a.name} role={`${a.model ? "Agent" : "Script, no model"}, for ${a.owner}`} agent />
                ))}
              </ul>
            </Card>
          </>
        ) : null}

        {item ? (
          <>
            <p className="text-base text-white/85">{item.question}</p>
            <p className="text-sm text-white/60">
              {item.owner.name}, {item.owner.role}
              {item.with.length ? `, with ${item.with.map((w) => w.name).join(" and ")}` : ""}. {item.minutes} minutes.
            </p>
            {summary ? (
              <Card title="Summary" note="Chief of staff agent">
                <p className="text-base">{summary}</p>
              </Card>
            ) : null}
            {item.id === "I1" ? <Handoff d={d} /> : item.id === "I2" ? <Growth d={d} approved={approved} onApprove={approveAction} /> : <OpenWeights d={d} />}
            {preset ? <Presets item={preset} draft={d.presets.status.startsWith("draft")} /> : null}
            <Discussion s={team!} draft={d.script.status.startsWith("draft")} />
            <Call
              itemId={item.id}
              title={item.title}
              options={d.calls}
              value={calls[item.id]}
              reason={calls[`${item.id}:reason`]}
              team={team!}
              onChange={(v) => choose(item.id, v)}
              onReason={(r) => choose(`${item.id}:reason`, r)}
            />
          </>
        ) : null}

        {step === last ? <Wrap d={d} calls={calls} /> : null}

        <p className="pt-2 text-xs text-white/50">
          Fictional company, team and pipeline, seeded data. Real repo, traces and live models from {d.providers} providers. {BUILT_BY}.
        </p>
      </div>

      <footer className="flex items-center justify-between gap-3 border-t border-white/10 px-4 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
        <button type="button" disabled={step === 0} onClick={() => setStep(step - 1)} className="min-h-11 rounded-lg bg-white/10 px-4 text-sm font-medium hover:bg-white/15 focus-visible:outline-2 focus-visible:outline-sky-300 disabled:opacity-40">
          Previous
        </button>
        {step < last ? (
          <button type="button" onClick={() => setStep(step + 1)} className="min-h-11 rounded-lg bg-amber-200/20 px-4 text-sm font-semibold text-amber-50 ring-1 ring-amber-100/40 hover:bg-amber-200/30 focus-visible:outline-2 focus-visible:outline-sky-300">
            {step === 0 ? "Start with item 1" : step === d.items.length ? "Wrap-up" : "Next item"}
          </button>
        ) : (
          <button type="button" onClick={onClose} className="min-h-11 rounded-lg bg-white/10 px-4 text-sm font-medium hover:bg-white/15 focus-visible:outline-2 focus-visible:outline-sky-300">
            Back to the room
          </button>
        )}
      </footer>
    </div>
  );
}
