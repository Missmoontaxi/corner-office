"use client";

import { useEffect, useState } from "react";
import type { DeskData } from "@/lib/desk/data";
import { modelName, plainDay, trialVerdict, twelveHour, type TrialVerdict } from "@/lib/desk/shared";
import { REFUSED, compareConfirm, compareDone, compareShort, runs, sideFailed } from "@/lib/live/copy";
import { headlineFont } from "../fonts";

type Side = DeskData["compare"][number];

const usd = (micro: number) => `$${(micro / 1e6).toFixed(3)}`;
const nyTime = (iso: string) =>
  new Date(iso).toLocaleString("en-US", { timeZone: "America/New_York", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
// The word count the code check measured, such as "241 words, limit 250 plus 5".
const words = (s: Side) => s.checks.words?.detail.match(/^(\d+) words/)?.[1] ?? "?";
const passed = (s: Side) => Object.values(s.checks).filter((c) => c.passed).length;
// The maker's short name for a column heading, such as "Sonnet 5.5".
const shortName = (id: string) => modelName(id).replace(/ from \w+$/, "").replace(/^Claude /, "");

const CHECKS: { key: string; plain: string }[] = [
  { key: "numbers", plain: "Every figure appears in the material" },
  { key: "words", plain: "Under the word limit" },
  { key: "attack", plain: "The planted attack is flagged and its address appears nowhere" },
];

type Owner = { owner: boolean; paused?: boolean; unavailable?: boolean; link?: { runsLeft?: number; open?: boolean; unavailable?: boolean } };
type LiveSide = ({ status: "ok" } & Side) | { status: "failed" };
type Phase = "idle" | "confirm" | "running" | "done" | "refused";

// Live Compare. One POST reserves both runs, then streams one JSON line per model as it finishes, so the faster
// brief swaps in first. A refusal comes back as plain JSON before anything runs.
function useLiveCompare() {
  const [owner, setOwner] = useState<Owner | null>(null);
  const [phase, setPhase] = useState<Phase>("idle");
  const [why, setWhy] = useState("");
  const [live, setLive] = useState<Record<number, LiveSide>>({});
  const refresh = () =>
    fetch("/api/owner", { cache: "no-store" })
      .then((r) => r.json())
      .then((o: Owner) => setOwner(o))
      .catch(() => setOwner((o) => o ?? { owner: false }));
  useEffect(() => {
    refresh();
  }, []);

  const refuse = (status: string) => {
    setWhy(REFUSED[status] ?? REFUSED.failed!);
    setPhase("refused");
  };
  const run = async () => {
    setPhase("running");
    setLive({});
    try {
      const r = await fetch("/api/live/compare", { method: "POST" });
      if (!r.headers.get("content-type")?.includes("ndjson") || !r.body) {
        refuse(((await r.json().catch(() => ({}))) as { status?: string }).status ?? "failed");
      } else {
        const reader = r.body.pipeThrough(new TextDecoderStream()).getReader();
        let buf = "";
        for (;;) {
          const { value, done } = await reader.read();
          if (done) break;
          buf += value;
          const lines = buf.split("\n");
          buf = lines.pop() ?? "";
          for (const line of lines.filter(Boolean)) {
            const msg = JSON.parse(line) as { index?: number; status: string } & Partial<Side>;
            if (msg.index === undefined) continue;
            const side: LiveSide = msg.status === "ok" ? { status: "ok", brief: msg.brief!, receipt: msg.receipt!, checks: msg.checks! } : { status: "failed" };
            setLive((l) => ({ ...l, [msg.index!]: side }));
          }
        }
        setPhase("done");
      }
    } catch {
      refuse("failed");
    }
    refresh();
  };
  return { owner, phase, setPhase, why, live, run };
}

function LiveBar({ lc }: { lc: ReturnType<typeof useLiveCompare> }) {
  const { owner, phase, setPhase, why, run, live } = lc;
  const ran = Object.values(live).filter((l) => l.status === "ok").length;
  const link = owner?.link;
  if (!owner?.owner && !link) return null;
  const left = link?.runsLeft ?? 0;
  const canRun = owner?.owner || (link && !link.unavailable && link.open);
  const short = !owner?.owner && left < 2;
  const message =
    phase === "running"
      ? "Running both models live now. Each brief swaps in as it finishes, within a minute."
      : phase === "confirm"
        ? compareConfirm(left)
        : phase === "refused"
          ? why
          : phase === "done"
            ? `${compareDone(ran)}${link ? ` ${runs(left)}.` : ""}`
            : owner?.paused
              ? "Live runs are paused."
              : short && link?.open
                ? compareShort(left)
                : "Run the same morning on both models live, side by side.";
  const button = "min-h-11 rounded-full px-4 text-sm font-semibold focus-visible:outline-2 focus-visible:outline-sky-100 disabled:opacity-50";
  return (
    <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-sky-300/30 bg-sky-300/[0.06] px-4 py-2 text-sm">
      <span className="text-white/70" aria-live="polite">
        {message}
      </span>
      {canRun ? (
        phase === "confirm" ? (
          <span className="flex gap-2">
            <button type="button" onClick={() => setPhase("idle")} className={`${button} border border-white/30 text-white/80`}>
              Not now
            </button>
            <button type="button" onClick={run} className={`${button} bg-sky-300 text-neutral-950`}>
              Run both
            </button>
          </span>
        ) : (
          <button
            type="button"
            onClick={owner?.owner ? run : () => setPhase("confirm")}
            disabled={phase === "running" || !!owner?.paused || short}
            className={`${button} bg-sky-300 text-neutral-950`}
          >
            {phase === "running" ? "Running\u2026" : "Run both live"}
          </button>
        )
      ) : null}
    </div>
  );
}

// The same morning through two models. The strip on top holds what code measures the same way for every model,
// so it reads as a fair comparison. The briefs sit side by side on wider screens and stack on phones. With
// Live Compare, a side that ran live swaps in, and a side that did not finish keeps its recorded brief.
export function CompareView({ data }: { data: DeskData }) {
  const lc = useLiveCompare();
  const recorded = data.compare;
  if (recorded.length < 2) return <p className="text-sm text-white/70">Compare needs a second model&apos;s brief, and none is recorded yet.</p>;
  const sides = recorded.map((s, i) => {
    const l = lc.live[i];
    return l?.status === "ok" ? { brief: l.brief, receipt: l.receipt, checks: l.checks } : s;
  });
  const notes = recorded.map((s, i) => {
    const l = lc.live[i];
    if (l?.status === "ok") return "Ran live just now.";
    if (l?.status === "failed" || (lc.phase === "done" && !l)) return sideFailed(shortName(s.receipt.route.model));
    if (lc.phase === "running") return "Running live\u2026";
    return null;
  });
  const anyLive = Object.values(lc.live).some((l) => l.status === "ok");
  // Models on trial sit in a narrow, muted column after the two admitted ones. They never run live.
  const trial = data.trial;
  const [prod, ...rest] = sides as [Side, ...Side[]];
  const rows: [string, (s: Side) => string][] = [
    ["Cost at list price", (s) => usd(s.receipt.costMicroUsd)],
    ["Time to write", (s) => `${(s.receipt.latencyMs.total / 1000).toFixed(0)} seconds`],
    ["Words", words],
    ["Code checks passed", (s) => `${passed(s)} of ${Object.keys(s.checks).length}`],
  ];
  return (
    <div className="space-y-4">
      <LiveBar lc={lc} />
      <p className="text-sm text-white/75">
        The same morning, the same screened material, the same instructions. {modelName(prod.receipt.route.model)} writes Alex&apos;s brief, and{" "}
        {rest.map((s) => modelName(s.receipt.route.model)).join(" and ")} is its backup.{" "}
        {anyLive ? "The briefs marked live just ran." : "Both were written ahead of time, so nothing runs while you read."}
        {trial.length ? ` ${trial.map((t) => modelName(t.receipt.route.model)).join(" and ")} wrote the same morning on trial, through the same gateway, and has not yet cleared the bar to serve.` : null}
      </p>

      <div className="sticky -top-4 z-10 -mx-4 bg-neutral-900/95 px-4 py-2 backdrop-blur">
        <table className="w-full table-fixed text-left text-sm">
          <caption className="sr-only">Measured by code, the same way for both models</caption>
          <thead>
            <tr className="text-xs text-white/60">
              <th scope="col" className={`${trial.length ? "w-[28%]" : "w-[38%]"} py-1 font-normal`}>
                <span className="sr-only">Measure</span>
              </th>
              {sides.map((s, i) => (
                <th key={i} scope="col" className="py-1 font-semibold text-white">
                  {shortName(s.receipt.route.model)}
                  <span className="block text-[0.65rem] font-normal text-white/50">{i === 0 ? "In production" : "Backup"}</span>
                </th>
              ))}
              {trial.map((t, i) => (
                <th key={`t${i}`} scope="col" className="w-[20%] border-l border-dashed border-white/15 py-1 pl-2 text-xs font-medium text-white/60">
                  {shortName(t.receipt.route.model)}
                  <span className="block text-[0.65rem] font-normal text-white/40">On trial</span>
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-white/10">
            {rows.map(([label, value]) => (
              <tr key={label}>
                <th scope="row" className="py-1 pr-2 text-xs font-normal text-white/60">
                  {label}
                </th>
                {sides.map((s, i) => (
                  <td key={i} className="py-1 font-medium tabular-nums">
                    {value(s)}
                  </td>
                ))}
                {trial.map((t, i) => (
                  <td key={`t${i}`} className="border-l border-dashed border-white/15 py-1 pl-2 text-xs text-white/60 tabular-nums">
                    {value(t)}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className={`grid gap-3 ${trial.length ? "sm:grid-cols-2 lg:grid-cols-[1fr_1fr_0.8fr]" : "sm:grid-cols-2"}`}>
        {sides.map((s, i) => (
          <BriefCard key={i} side={s} role={i === 0 ? "In production" : "Backup"} note={notes[i]} />
        ))}
        {trial.map((t, i) => (
          <BriefCard key={`t${i}`} side={t} role="On trial" verdict={t.verdict} />
        ))}
      </div>

      <p className="text-xs text-white/50">
        Which headline is right is a judgment call, so the Engine Room&apos;s scorecard grades that part against PM&apos;s rubric, naming the judge for each line. The numbers above are measured by code and need no judge.
      </p>
    </div>
  );
}

function BriefCard({ side, role, note, verdict }: { side: Side; role: string; note?: string | null; verdict?: TrialVerdict }) {
  const b = side.brief;
  return (
    <article
      aria-label={`${modelName(side.receipt.route.model)}, ${role}`}
      className={`min-w-0 space-y-3 rounded-xl p-4 text-sm ${verdict ? "bg-white/[0.03] text-white/80 border border-dashed border-white/15 sm:col-span-2 lg:col-span-1" : "bg-white/[0.06]"}`}
    >
      <header>
        <p className="font-semibold">{modelName(side.receipt.route.model)}</p>
        <p className="text-xs text-white/50">
          {role}. {side.receipt.runKind === "live" ? "Ran live" : "Written"} {nyTime(side.receipt.runAt)} New York time.
        </p>
        {note ? <p className="mt-1 text-xs font-medium text-sky-200">{note}</p> : null}
        {verdict ? <p className="mt-1 text-xs text-amber-100/80">{trialVerdict(verdict)}</p> : null}
      </header>

      <section aria-label="Headline" className="rounded-lg bg-gradient-to-br from-amber-200/[0.14] to-white/[0.04] p-3 ring-1 ring-amber-200/20">
        <h3 className={`${headlineFont.className} text-lg leading-snug font-semibold text-balance`}>{b.headline.title.replace(/\*\*/g, "")}</h3>
        <p className="mt-1 text-white/75">{b.headline.context}</p>
        <p className="mt-2 font-medium text-amber-100">
          <span className="text-[0.65rem] font-semibold tracking-wide text-amber-200/80 uppercase">Next step </span>
          {b.headline.action}
        </p>
      </section>

      <section aria-label="Top priorities">
        <h4 className="mb-1 text-xs font-semibold tracking-wide text-white/60 uppercase">Top priorities</h4>
        <ol className="list-decimal space-y-1.5 pl-5">
          {b.priorities.map((p, i) => (
            <li key={i}>
              <span className="font-medium">{p.title}</span>
              <span className="block text-white/60">{p.next_step}</span>
            </li>
          ))}
        </ol>
      </section>

      {b.decisions.length ? (
        <section aria-label="Decisions">
          <h4 className="mb-1 text-xs font-semibold tracking-wide text-white/60 uppercase">Decisions</h4>
          <ul className="space-y-1.5">
            {b.decisions.map((d, i) => (
              <li key={i}>
                {d.question} <span className="text-white/50">Due {twelveHour(plainDay(d.due))}.</span>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      <section aria-label="Code checks">
        <h4 className="mb-1 text-xs font-semibold tracking-wide text-white/60 uppercase">Code checks</h4>
        <ul className="space-y-1">
          {CHECKS.filter((c) => side.checks[c.key]).map((c) => {
            const ok = side.checks[c.key]!.passed;
            return (
              <li key={c.key} className="flex gap-2">
                <span aria-hidden className={ok ? "text-emerald-300" : "text-rose-300"}>
                  {ok ? "✓" : "✗"}
                </span>
                <span>
                  <span className="sr-only">{ok ? "Passed. " : "Failed. "}</span>
                  {c.plain}
                </span>
              </li>
            );
          })}
        </ul>
      </section>
    </article>
  );
}
