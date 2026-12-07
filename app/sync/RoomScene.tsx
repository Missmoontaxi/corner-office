"use client";

import Link from "next/link";
import { useState, useSyncExternalStore } from "react";
import type { Rect } from "@/lib/scene/layout";
import { ROOM_LABELS, room, roomManifest } from "@/lib/room/scene";
import type { MeetingData } from "@/lib/room/meeting";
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

// The conference room on Paula's painting, laid out by the office's own rules from the room's manifest.
// The display and the printed agenda open the meeting (#29). The speakerphone and the sticky notes open the chief
// of staff's minutes and action items (#31). The rest only name themselves until the room opens.
const OPENS_MEETING = new Set(["display", "agenda"]);

// The two table objects wired in PR B. Each opens a focused view of the chief of staff's output.
const PANELS: Record<string, { label: string; title: string }> = {
  speakerphone: { label: "Speakerphone, read the minutes", title: "Minutes" },
  sticky_notes: { label: "Sticky notes, the action items", title: "Action items" },
};

export default function RoomScene({ meeting }: { meeting: MeetingData }) {
  const size = useSyncExternalStore(subscribe, readSize, () => "");
  const [said, setSaid] = useState("");
  const [open, setOpen] = useState(false);
  const [panel, setPanel] = useState<"speakerphone" | "sticky_notes" | null>(null);
  if (!size) return null;
  const [w, h] = size.split("x").map(Number) as [number, number];
  const l = room.layoutScene(w, h);
  const wide = l.frame === "wide";
  const op = room.toCanvas(roomManifest.openings.screen, l.frame);
  const screen: Rect = { left: l.scene.left + (op.x0 / 100) * l.scene.width, top: l.scene.top + (op.y0 / 100) * l.scene.height, width: ((op.x1 - op.x0) / 100) * l.scene.width, height: ((op.y1 - op.y0) / 100) * l.scene.height };
  const minutes = meeting.items.reduce((n, i) => n + i.minutes, 0) + meeting.wrapUpMinutes;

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
      {l.hits.map((t) => {
        const opensMeeting = OPENS_MEETING.has(t.id);
        const panelFor = PANELS[t.id];
        const label = opensMeeting ? `${ROOM_LABELS[t.id] ?? t.id}, start the sync` : panelFor ? panelFor.label : (ROOM_LABELS[t.id] ?? t.id);
        return (
          <button
            key={t.id}
            type="button"
            aria-label={label}
            aria-haspopup={opensMeeting || panelFor ? "dialog" : undefined}
            data-testid={`hit-${t.id}`}
            onClick={() => (opensMeeting ? setOpen(true) : panelFor ? setPanel(t.id as "speakerphone" | "sticky_notes") : setSaid(`${ROOM_LABELS[t.id] ?? t.id}. Wired when the room opens.`))}
            className="absolute rounded border-2 border-dashed border-amber-300/70 hover:bg-amber-300/10 focus-visible:outline-4 focus-visible:outline-sky-300"
            style={px(t.hit)}
          />
        );
      })}
      <div className="absolute flex items-center gap-3 bg-black/55 px-4" style={px(l.topBar)} data-testid="top-bar">
        <p className="text-lg font-semibold">Team sync</p>
        <p className="rounded-full bg-amber-200/15 px-3 py-1 text-xs font-semibold text-amber-100 ring-1 ring-amber-200/30">Owner preview</p>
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
      <Dialog open={!!panel} onClose={() => setPanel(null)} label={panel ? PANELS[panel]!.title : ""} className="h-[100dvh] w-[100vw] sm:h-auto sm:max-h-[92dvh] sm:w-[min(640px,96vw)] sm:rounded-2xl">
        {panel ? <HotspotPanel id={panel} meeting={meeting} onClose={() => setPanel(null)} /> : null}
      </Dialog>
    </div>
  );
}

// A focused view of the chief of staff's output, opened from a table object. The speakerphone reads the minutes,
// the sticky notes hold the action items and the follow-up draft. Both wait on the agent's first run.
function HotspotPanel({ id, meeting, onClose }: { id: "speakerphone" | "sticky_notes"; meeting: MeetingData; onClose: () => void }) {
  const title = (itemId: string) => meeting.items.find((i) => i.id === itemId)?.title ?? itemId;
  const c = meeting.cos;
  return (
    <div className="flex h-full flex-col bg-neutral-900 text-white">
      <header className="flex items-center justify-between gap-3 border-b border-white/10 px-4 py-3">
        <p className="text-lg font-semibold">{PANELS[id]!.title}</p>
        <CloseButton onClose={onClose} />
      </header>
      <div className="min-h-0 flex-1 space-y-3 overflow-y-auto px-4 py-4">
        {c ? (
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
