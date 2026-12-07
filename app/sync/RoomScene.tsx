"use client";

import Link from "next/link";
import { useState, useSyncExternalStore } from "react";
import type { Rect } from "@/lib/scene/layout";
import { ROOM_LABELS, room, roomManifest } from "@/lib/room/scene";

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
// Each live object is a real button now. Taps only name the object until the meeting is wired in #29 and #31.
export default function RoomScene() {
  const size = useSyncExternalStore(subscribe, readSize, () => "");
  const [said, setSaid] = useState("");
  if (!size) return null;
  const [w, h] = size.split("x").map(Number) as [number, number];
  const l = room.layoutScene(w, h);
  const wide = l.frame === "wide";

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
      {l.hits.map((t) => (
        <div key={t.id} className="pointer-events-none absolute" style={px(t.object)} data-testid={`obj-${t.id}`} />
      ))}
      {l.hits.map((t) => (
        <button
          key={t.id}
          type="button"
          aria-label={ROOM_LABELS[t.id] ?? t.id}
          data-testid={`hit-${t.id}`}
          onClick={() => setSaid(`${ROOM_LABELS[t.id] ?? t.id}. Wired when the meeting opens.`)}
          className="absolute rounded border-2 border-dashed border-amber-300/70 hover:bg-amber-300/10 focus-visible:outline-4 focus-visible:outline-sky-300"
          style={px(t.hit)}
        />
      ))}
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
    </div>
  );
}
