"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useSyncExternalStore } from "react";
import type { Rect } from "@/lib/scene/layout";
import { ROOM_LABELS, room, roomManifest } from "@/lib/room/scene";
import type { MeetingData } from "@/lib/room/meeting";
import type { RoomExtras } from "@/lib/room/room-extras";
import type { RoomRun } from "@/lib/team/runs";
import { modelName } from "@/lib/desk/shared";
import { Dialog, CloseButton } from "../desk/Dialog";
import { ActionItems, FollowUp, Minutes } from "./parts";
import Meeting, { meetingDay } from "./Meeting";

function subscribe(onChange: () => void) {
  window.addEventListener("resize", onChange);
  return () => window.removeEventListener("resize", onChange);
}
const readSize = () => `${window.innerWidth}x${window.innerHeight}`;

const px = (r: Rect) => ({ left: r.left, top: r.top, width: r.width, height: r.height });
const BASE = `/rooms/conference/conference`;
const art = (w: number, ext: string) => `${BASE}-phone-${roomManifest.version}-${w}.${ext}`;
const WIDE_ART = `${BASE}-wide-${roomManifest.version}.webp`;

// The conference room on Paula's painting, laid out by the office's own rules from the room's manifest (#15).
// The display and the printed agenda open the meeting (#29). The speakerphone and sticky notes open the chief of
// staff's minutes and action items, the whiteboard shows the roadmap and the pastry box the easter egg (#31). The
// door goes back to the office. The open laptop's run sheet lands with the Engine Room rows.
const OPENS_MEETING = new Set(["display", "agenda"]);

type PanelId = "speakerphone" | "sticky_notes" | "whiteboard" | "pastry_box" | "open_laptop";
const PANELS: Record<PanelId, { label: string; title: string; does: string }> = {
  speakerphone: { label: "Speakerphone, read the minutes", title: "Minutes", does: "Read the minutes" },
  sticky_notes: { label: "Sticky notes, the action items", title: "Action items", does: "The action items" },
  whiteboard: { label: "Whiteboard, this quarter's roadmap", title: "Roadmap", does: "This quarter's roadmap" },
  pastry_box: { label: "Pastry box", title: "Pastry box", does: "The room's easter egg" },
  open_laptop: { label: "Open laptop, the run sheet", title: "Run sheet", does: "The run sheet" },
};
const isPanel = (id: string): id is PanelId => id in PANELS;

export default function RoomScene({ meeting, extras, runs }: { meeting: MeetingData; extras: RoomExtras; runs: RoomRun[] }) {
  const router = useRouter();
  const size = useSyncExternalStore(subscribe, readSize, () => "");
  const [said, setSaid] = useState("");
  const [open, setOpen] = useState(false);
  const [panel, setPanel] = useState<PanelId | null>(null);
  const [labels, setLabels] = useState(false);
  const [listOpen, setListOpen] = useState(false);
  if (!size) return null;
  const [w, h] = size.split("x").map(Number) as [number, number];
  const l = room.layoutScene(w, h);
  const wide = l.frame === "wide";
  const op = room.toCanvas(roomManifest.openings.screen, l.frame);
  const screen: Rect = { left: l.scene.left + (op.x0 / 100) * l.scene.width, top: l.scene.top + (op.y0 / 100) * l.scene.height, width: ((op.x1 - op.x0) / 100) * l.scene.width, height: ((op.y1 - op.y0) / 100) * l.scene.height };
  const minutes = meeting.items.reduce((n, i) => n + i.minutes, 0) + meeting.wrapUpMinutes;

  // What each object does. The overlay buttons and the "In the room" list both run this, so they never drift.
  const activate = (id: string) => {
    if (OPENS_MEETING.has(id)) setOpen(true);
    else if (isPanel(id)) setPanel(id);
    else if (id === "door") router.push("/");
    else setSaid(`${ROOM_LABELS[id] ?? id}. Wired when the room opens.`);
  };
  const doesLabel = (id: string) =>
    OPENS_MEETING.has(id) ? "Start the sync" : isPanel(id) ? PANELS[id].does : id === "door" ? "Back to the office" : "Wired when the room opens";
  const ariaLabel = (id: string) =>
    OPENS_MEETING.has(id) ? `${ROOM_LABELS[id] ?? id}, start the sync` : isPanel(id) ? PANELS[id].label : id === "door" ? "Door back to the office" : (ROOM_LABELS[id] ?? id);

  return (
    <div className="fixed inset-0 overflow-hidden bg-neutral-900 text-white" data-testid="viewport">
      <picture key={l.frame}>
        {wide ? null : <source type="image/avif" srcSet={`${art(750, "avif")} 750w, ${art(1080, "avif")} 1080w, ${art(1170, "avif")} 1170w`} sizes="100vw" />}
        <img
          src={wide ? WIDE_ART : art(1170, "webp")}
          srcSet={wide ? undefined : `${art(750, "webp")} 750w, ${art(1080, "webp")} 1080w, ${art(1170, "webp")} 1170w`}
          sizes={wide ? undefined : "100vw"}
          alt="A conference room seen from the head of a long walnut table, with a dark wall display, a whiteboard and floor-to-ceiling windows onto an autumn forest, and a frosted door to the hallway"
          className="absolute"
          style={px(l.scene)}
          data-testid="scene"
        />
      </picture>
      <div className="pointer-events-none absolute" style={px(l.safeFrame)} data-testid="safe-frame" />
      {/* The sleeping display. Sizes use the screen's own width (cqw), so the lines scale with the painted display. */}
      <div aria-hidden className="pointer-events-none absolute flex flex-col items-center justify-center overflow-hidden text-center [container-type:inline-size]" style={px(screen)} data-testid="display-asleep">
        <div className="flex w-full flex-col items-center gap-[3cqw] px-[4cqw]">
          <span className="block text-[clamp(0.7rem,8cqw,1.6rem)] leading-none font-semibold tracking-tight">Team sync</span>
          <span className="block text-[clamp(0.4rem,4.2cqw,0.85rem)] whitespace-nowrap text-white/70">
            {meetingDay(meeting.asOf)}, {meeting.slot.time} · {meeting.items.length} items, {minutes} minutes
          </span>
          <span className="rounded-full bg-amber-200/20 px-[4cqw] py-[1.2cqw] text-[clamp(0.4rem,4.2cqw,0.85rem)] font-semibold whitespace-nowrap text-amber-50 ring-1 ring-amber-100/40">Start the sync</span>
        </div>
      </div>
      {l.hits.map((t) => (
        <div key={t.id} className="pointer-events-none absolute" style={px(t.object)} data-testid={`obj-${t.id}`} />
      ))}
      {l.hits.map((t) => (
        <button
          key={t.id}
          type="button"
          aria-label={ariaLabel(t.id)}
          aria-haspopup={OPENS_MEETING.has(t.id) || isPanel(t.id) ? "dialog" : undefined}
          data-testid={`hit-${t.id}`}
          onClick={() => activate(t.id)}
          className={`absolute rounded border-2 border-dashed focus-visible:bg-amber-300/10 focus-visible:outline-4 focus-visible:outline-sky-300 ${labels ? "border-amber-300/70 bg-amber-300/5" : "border-transparent hover:border-amber-300/60 hover:bg-amber-300/10 focus-visible:border-amber-300/70"}`}
          style={px(t.hit)}
        >
          {labels ? (
            <span className="pointer-events-none absolute top-0 left-0 max-w-full truncate rounded-br bg-black/80 px-1.5 py-0.5 text-[10px] leading-tight font-semibold text-amber-50 ring-1 ring-amber-100/30">
              {ROOM_LABELS[t.id] ?? t.id}
            </span>
          ) : null}
        </button>
      ))}
      <div className="absolute flex items-center justify-between gap-2 bg-black/55 px-4" style={px(l.topBar)} data-testid="top-bar">
        <div className="flex min-w-0 items-center gap-3">
          <p className="text-lg font-semibold">Team sync</p>
          <p className="hidden rounded-full bg-amber-200/15 px-3 py-1 text-xs font-semibold text-amber-100 ring-1 ring-amber-200/30 sm:inline-block">Owner preview</p>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          <button
            type="button"
            onClick={() => setListOpen(true)}
            className="inline-flex min-h-9 items-center rounded-lg bg-white/10 px-3 text-sm font-medium hover:bg-white/15 focus-visible:outline-2 focus-visible:outline-sky-300"
          >
            In the room
          </button>
          <button
            type="button"
            aria-pressed={labels}
            onClick={() => setLabels((v) => !v)}
            className={`inline-flex min-h-9 items-center rounded-lg px-3 text-sm font-medium focus-visible:outline-2 focus-visible:outline-sky-300 ${labels ? "bg-amber-200/25 text-amber-50 ring-1 ring-amber-100/40" : "bg-white/10 hover:bg-white/15"}`}
          >
            Labels
          </button>
        </div>
      </div>
      <div className="absolute flex items-center justify-between gap-3 bg-black/55 px-4" style={px(l.dock)} data-testid="dock">
        <Link href="/" className="inline-flex min-h-11 items-center rounded-lg bg-white/10 px-4 text-sm font-medium hover:bg-white/15 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-200">
          Back to Alex&apos;s office
        </Link>
        <p aria-live="polite" className="min-w-0 truncate text-sm text-white/80">{said}</p>
      </div>

      <Dialog open={open} onClose={() => setOpen(false)} label="Team sync" className="h-[100dvh] w-[100vw] sm:h-[92dvh] sm:w-[min(860px,96vw)] sm:rounded-2xl">
        <Meeting d={meeting} onClose={() => setOpen(false)} />
      </Dialog>
      <Dialog open={!!panel} onClose={() => setPanel(null)} label={panel ? PANELS[panel].title : ""} className="h-[100dvh] w-[100vw] sm:h-auto sm:max-h-[92dvh] sm:w-[min(640px,96vw)] sm:rounded-2xl">
        {panel ? <HotspotPanel id={panel} meeting={meeting} extras={extras} runs={runs} onClose={() => setPanel(null)} /> : null}
      </Dialog>
      <Dialog open={listOpen} onClose={() => setListOpen(false)} label="In the room" className="h-[100dvh] w-[100vw] sm:h-auto sm:max-h-[92dvh] sm:w-[min(520px,96vw)] sm:rounded-2xl">
        <div className="flex h-full flex-col bg-neutral-900 text-white">
          <header className="flex items-center justify-between gap-3 border-b border-white/10 px-4 py-3">
            <p className="text-lg font-semibold">In the room</p>
            <CloseButton onClose={() => setListOpen(false)} />
          </header>
          <ul className="min-h-0 flex-1 divide-y divide-white/10 overflow-y-auto px-4 text-sm">
            {l.hits.map((t) => (
              <li key={t.id}>
                <button
                  type="button"
                  onClick={() => {
                    setListOpen(false);
                    activate(t.id);
                  }}
                  className="flex min-h-12 w-full items-center justify-between gap-3 py-2 text-left hover:bg-white/5 focus-visible:outline-2 focus-visible:outline-sky-300"
                >
                  <span className="font-medium">{ROOM_LABELS[t.id] ?? t.id}</span>
                  <span className="text-white/60">{doesLabel(t.id)}</span>
                </button>
              </li>
            ))}
          </ul>
        </div>
      </Dialog>
    </div>
  );
}

// A focused view opened from a table object or the whiteboard. The agent panels wait on the chief of staff's first
// run; the roadmap and the easter egg are seeded, so they show at once.
function HotspotPanel({ id, meeting, extras, runs, onClose }: { id: PanelId; meeting: MeetingData; extras: RoomExtras; runs: RoomRun[]; onClose: () => void }) {
  const title = (itemId: string) => meeting.items.find((i) => i.id === itemId)?.title ?? itemId;
  const c = meeting.cos;
  const draft = extras.status.startsWith("draft");
  return (
    <div className="flex h-full flex-col bg-neutral-900 text-white">
      <header className="flex items-center justify-between gap-3 border-b border-white/10 px-4 py-3">
        <p className="text-lg font-semibold">{PANELS[id].title}</p>
        <CloseButton onClose={onClose} />
      </header>
      <div className="min-h-0 flex-1 space-y-3 overflow-y-auto px-4 py-4">
        {id === "whiteboard" ? (
          <Roadmap r={extras.roadmap} titleOf={title} draft={draft} />
        ) : id === "open_laptop" ? (
          <RunSheet runs={runs} meeting={meeting} extras={extras} />
        ) : id === "pastry_box" ? (
          <EasterEgg lines={extras.easterEgg.lines} />
        ) : c ? (
          id === "speakerphone" ? (
            <Minutes c={c} titleOf={title} />
          ) : (
            <>
              <ActionItems c={c} titleOf={title} />
              <FollowUp c={c} />
            </>
          )
        ) : (
          <p className="rounded-xl border border-dashed border-white/20 p-4 text-sm text-white/65">
            {id === "speakerphone" ? "The chief of staff's minutes arrive with its first run." : "The chief of staff's action items and follow-up draft arrive with its first run."}
          </p>
        )}
      </div>
    </div>
  );
}

function Roadmap({ r, titleOf, draft }: { r: RoomExtras["roadmap"]; titleOf: (id: string) => string; draft: boolean }) {
  return (
    <>
      <div className="flex items-baseline justify-between gap-3">
        <p className="text-sm text-white/70">{r.quarter}</p>
        <p className="text-xs text-white/50">{draft ? "Draft, no model used" : "No model used"}</p>
      </div>
      <div className="grid gap-3 sm:grid-cols-3">
        {r.columns.map((col) => {
          const items = r.items.filter((i) => i.column === col.id);
          return (
            <div key={col.id} className="rounded-xl bg-white/[0.06] p-3">
              <h3 className="mb-2 text-xs font-semibold tracking-wide text-white/60 uppercase">{col.label}</h3>
              <ul className="space-y-2">
                {items.length ? (
                  items.map((i) => (
                    <li key={i.item} className="rounded-lg bg-black/20 p-2.5">
                      <p className="text-sm font-semibold">{titleOf(i.item)}</p>
                      <p className="mt-0.5 text-xs text-white/70">{i.note}</p>
                    </li>
                  ))
                ) : (
                  <li className="text-xs text-white/40">Nothing here this quarter.</li>
                )}
              </ul>
            </div>
          );
        })}
      </div>
    </>
  );
}

const usd = (micro: number) => `$${(micro / 1e6).toFixed(3)}`;

function RunSheet({ runs, meeting, extras }: { runs: RoomRun[]; meeting: MeetingData; extras: RoomExtras }) {
  const scripts = [
    { name: "Team decisions and lines", status: meeting.script.status },
    { name: "Preset answers", status: meeting.presets.status },
    { name: "Whiteboard roadmap", status: extras.status },
  ];
  return (
    <>
      <p className="text-sm text-white/70">Which agents and scripts prepared this sync, from the app&apos;s own traces.</p>
      <ul className="space-y-2">
        {runs.length ? (
          runs.map((r) => (
            <li key={r.id} className="rounded-lg bg-white/[0.06] p-3">
              <div className="flex items-baseline justify-between gap-3">
                <p className="font-semibold">{r.name}</p>
                <p className="shrink-0 text-xs text-white/60 tabular-nums">{usd(r.costMicroUsd)}, {r.seconds.toFixed(0)}s</p>
              </div>
              <p className="mt-0.5 text-xs text-white/55">{modelName(r.model)}. {r.task}.</p>
              <p className="mt-1 text-sm">{r.passed ? "Must-pass checks pass" : "Must-pass checks fail"}. {r.checks.passed} of {r.checks.total} code checks. {r.guardrail}</p>
            </li>
          ))
        ) : (
          <li className="rounded-lg border border-dashed border-white/20 p-3 text-sm text-white/65">The agents&apos; runs arrive with the chief of staff&apos;s first run.</li>
        )}
        {scripts.map((s) => (
          <li key={s.name} className="flex items-baseline justify-between gap-3 rounded-lg bg-black/20 p-3">
            <p className="font-medium">{s.name}</p>
            <p className="shrink-0 text-xs text-white/55">{s.status.startsWith("draft") ? "No model, draft" : "No model"}</p>
          </li>
        ))}
      </ul>
      <Link
        href="/?open=engine"
        className="inline-flex min-h-11 items-center rounded-lg bg-white/10 px-4 text-sm font-medium hover:bg-white/15 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-300"
      >
        Open the Engine Room
      </Link>
    </>
  );
}

function EasterEgg({ lines }: { lines: string[] }) {
  const [i] = useState(() => Math.floor(Math.random() * lines.length));
  return (
    <div className="grid min-h-40 place-items-center rounded-xl border border-dashed border-white/15 p-6 text-center">
      <p className="text-base text-white/80">{lines[i] ?? lines[0]}</p>
    </div>
  );
}
