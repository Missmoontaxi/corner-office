"use client";

import Link from "next/link";
import { useEffect, useState, useSyncExternalStore } from "react";
import manifest from "@/scene/manifest.json";
import wall from "@/scene/wall.json";
import { layoutScene, toCanvas, MIN_HIT, TOP_BAR_HEIGHT, type Frame, type Rect } from "@/lib/scene/layout";
import type { DeskData } from "@/lib/desk/data";
import { BUILT_BY, CAREBIRD_URL, COFFEE, coffeeComparison, type DeepLink } from "@/lib/desk/shared";
import { headlineFont } from "../fonts";
import { AskView } from "./Ask";
import { BriefView } from "./Brief";
import { CloseButton, Dialog } from "./Dialog";
import { CompareView } from "./Compare";
import { CalendarDoc, KpiDoc } from "./Documents";
import { EngineRoom } from "./EngineRoom";
import { readViewCookie, resolveView, VIEW_ALT, viewCookie, type View } from "@/lib/desk/view";
import { useWeather } from "./useWeather";
import { hang, WALL_FRAMES, type Hung, type WallFrame, type WallPiece } from "@/lib/desk/wall";

function subscribe(onChange: () => void) {
  window.addEventListener("resize", onChange);
  return () => window.removeEventListener("resize", onChange);
}
const readSize = () => `${window.innerWidth}x${window.innerHeight}`;
const px = (r: Rect) => ({ left: r.left, top: r.top, width: r.width, height: r.height });
const suffix = (v: View) => (v === "city" ? "-city" : "");
const art = (w: number, ext: string, v: View = "country") => `/art/office-phone-${manifest.version}${suffix(v)}-${w}.${ext}`;
// The whole painting for desktops and landscape tablets, 2960 by 1648.
const wideArt = (v: View = "country") => `/art/office-wide-${manifest.version}${suffix(v)}.webp`;
const WIDE_ART = wideArt();

type Tab = "brief" | "ask" | "calendar" | "kpis" | "compare";
type Open = null | { kind: "monitor"; tab: Tab } | { kind: "engine" } | { kind: "list" } | { kind: "coffee" } | { kind: "art"; frame: WallFrame };

// What each live object does, in the order "What's on the desk" lists them (Paula's names, Tue 10/27).
// Anything not listed is set dressing, painted but not a button. The mouse opens the brief too but is not listed.
const ACTIONS: Record<string, { name: string; label: string; open: Open }> = {
  monitor: { name: "Monitor", label: "Open today\u2019s brief", open: { kind: "monitor", tab: "brief" } },
  calendar: { name: "Calendar", label: "Alex\u2019s calendar", open: { kind: "monitor", tab: "calendar" } },
  letter_tray: { name: "Letter Tray", label: "CareBird by the numbers", open: { kind: "monitor", tab: "kpis" } },
  keyboard: { name: "Keyboard", label: "Ask one of today\u2019s questions", open: { kind: "monitor", tab: "ask" } },
  coffee: { name: "Coffee", label: "What this morning\u2019s AI cost", open: { kind: "coffee" } },
  drawer_pull: { name: "Drawer Pull", label: "Open Engine Room", open: { kind: "engine" } },
  frame_large: { name: "Top Frame", label: "Rotating Art", open: { kind: "art", frame: "frame_large" } },
  frame_small: { name: "Bottom Frame", label: "Rotating Art", open: { kind: "art", frame: "frame_small" } },
  mouse: { name: "Mouse", label: "Open today\u2019s brief", open: { kind: "monitor", tab: "brief" } },
};

// The door to the conference room (#32). It is a hotspot on the whole painting and on the phone crop, which shows
// most of it (Paula, Tue 12/15), and phones can also reach the room from "What's on the desk".
const DOOR = { name: "Conference Room", label: "Join the weekly team sync", href: "/sync" };

const reduceMotion = () => typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

function useNewYorkTime() {
  const [now, setNow] = useState<string>("");
  useEffect(() => {
    const tick = () => setNow(new Date().toLocaleTimeString("en-US", { timeZone: "America/New_York", hour: "numeric", minute: "2-digit" }));
    tick();
    const id = setInterval(tick, 30_000);
    return () => clearInterval(id);
  }, []);
  return now;
}

// The entry cue (a friend's note, Fri 10/30). The sleeping monitor wakes for about a second and a half, then
// asks to be opened, with a bright pulsing dot. Paula dropped the "Start here" label Fri 10/30 as duplicative, and
// asked for "Tap to open" on every device the same day.
function useWake() {
  // The scene renders only on the client (its size comes from the window), so this reads the browser directly.
  const [awake, setAwake] = useState(reduceMotion);
  useEffect(() => {
    if (awake) return;
    const id = setTimeout(() => setAwake(true), 1500);
    return () => clearTimeout(id);
  }, [awake]);
  return awake;
}

// The blank calendar page's corners, from the manifest, in screen pixels. The date is drawn on a 100 by 100 box
// mapped onto the page with an affine transform from three corners, so it tilts with the paper.
type Pt = { x: number; y: number };
function calendarPage(scene: Rect, frame: Frame) {
  const at = ([x, y]: number[]): Pt => {
    const b = toCanvas({ x0: x!, x1: x!, y0: y!, y1: y! }, frame);
    return { x: scene.left + (b.x0 / 100) * scene.width, y: scene.top + (b.y0 / 100) * scene.height };
  };
  const c = manifest.pages.calendar;
  return { tl: at(c.tl), tr: at(c.tr), bl: at(c.bl) };
}

// Today's date in New York, drawn on the painted page. The paper stays blank in the art, so it is never wrong.
function CalendarDate({ page }: { page: { tl: Pt; tr: Pt; bl: Pt } }) {
  const d = new Date();
  const part = (o: Intl.DateTimeFormatOptions) => d.toLocaleDateString("en-US", { timeZone: "America/New_York", ...o });
  const { tl, tr, bl } = page;
  const matrix = `matrix(${(tr.x - tl.x) / 100}, ${(tr.y - tl.y) / 100}, ${(bl.x - tl.x) / 100}, ${(bl.y - tl.y) / 100}, ${tl.x}, ${tl.y})`;
  return (
    <div aria-hidden className="pointer-events-none absolute top-0 left-0 size-[100px] origin-top-left select-none" style={{ transform: matrix }}>
      <div className="absolute inset-x-[4px] top-[10px] flex h-[19px] items-center justify-center rounded-[1px] bg-[#b23a2e] text-[11px] font-bold tracking-[0.18em] text-white">
        {part({ month: "short" }).toUpperCase()}
      </div>
      <div className={`${headlineFont.className} absolute inset-x-0 top-[30px] text-center text-[50px] leading-none font-semibold text-[#1d1b18] tabular-nums`}>
        {part({ day: "numeric" })}
      </div>
      <div className="absolute inset-x-0 top-[84px] text-center text-[9px] font-semibold tracking-[0.14em] text-[#1d1b18]/60 uppercase">
        {part({ weekday: "long" })}
      </div>
    </div>
  );
}

// What each deep link opens. Only the names in DEEP_LINK_NAMES exist, and nothing from the address is ever
// written into the page.
const PIECES = wall.pieces as (WallPiece & (typeof wall.pieces)[number])[];
const homeFrame = (p: WallPiece): WallFrame => (p.top_only ? "frame_large" : (p.frame as WallFrame));
const DEEP_LINKS = {
  brief: { kind: "monitor", tab: "brief" },
  ask: { kind: "monitor", tab: "ask" },
  calendar: { kind: "monitor", tab: "calendar" },
  numbers: { kind: "monitor", tab: "kpis" },
  compare: { kind: "monitor", tab: "compare" },
  engine: { kind: "engine" },
  coffee: { kind: "coffee" },
  // A link to a wall piece opens it in its home frame.
  ...(Object.fromEntries(PIECES.map((p) => [p.id, { kind: "art", frame: homeFrame(p) }])) as Record<string, Exclude<Open, null>>),
} as Record<DeepLink, Exclude<Open, null>>;

export function Desk({ data, initial }: { data: DeskData; initial?: string }) {
  const size = useSyncExternalStore(subscribe, readSize, () => "");
  const [open, setOpen] = useState<Open>(initial && initial in DEEP_LINKS ? DEEP_LINKS[initial as DeepLink] : null);
  const [zoom, setZoom] = useState(false);
  const [steam, setSteam] = useState(false);
  const time = useNewYorkTime();
  const awake = useWake();
  const [view, chooseView] = useWindowView();
  const [hung, shuffle] = useWall(initial);
  // The City image loads only once City is wanted, fades in after it decodes, and stays loaded after that.
  const [cityReady, setCityReady] = useState(false);
  const cityWanted = view === "city" || cityReady;

  const decisions = data.brief.decisions.length;
  const headline = `Today: ${decisions} Decision${decisions === 1 ? "" : "s"}`;
  const wx = useWeather(data.weather);
  const weatherLine = wx && wx.high != null && wx.low != null ? `${wx.emoji} ${wx.high}\u00b0/${wx.low}\u00b0` : "";

  // The wake zoom. The room scales toward the monitor for about 400ms, then the monitor opens. Instant under reduced motion.
  const go = (next: Open) => {
    if (next?.kind === "coffee") {
      setSteam(true);
      setTimeout(() => setSteam(false), 5000);
    }
    if (next?.kind === "monitor" && !reduceMotion()) {
      setZoom(true);
      setTimeout(() => {
        setOpen(next);
        setZoom(false);
      }, 400);
    } else setOpen(next);
  };
  const close = () => setOpen(null);
  // The Engine Room can hand off to Compare. Its dialog then closes on its own, and that close must not undo the hand-off.
  const leaveEngine = () => setOpen((o) => (o?.kind === "engine" ? null : o));

  if (!size) return <div className="fixed inset-0 bg-neutral-950" />;
  const [w, h] = size.split("x").map(Number) as [number, number];
  const l = layoutScene(w, h);
  const wide = l.frame === "wide";
  const monitor = l.hits.find((x) => x.id === "monitor")!.object;
  const origin = `${monitor.left + monitor.width / 2}px ${monitor.top + monitor.height * 0.4}px`;
  // Each wall piece sits in its frame's canvas opening, and the monitor's text on its painted glass, all measured
  // from the master painting.
  const openingOf = (frame: keyof typeof manifest.openings): Rect => {
    const op = toCanvas(manifest.openings[frame], l.frame);
    return { left: l.scene.left + (op.x0 / 100) * l.scene.width, top: l.scene.top + (op.y0 / 100) * l.scene.height, width: ((op.x1 - op.x0) / 100) * l.scene.width, height: ((op.y1 - op.y0) / 100) * l.scene.height };
  };
  const screen = openingOf("screen");
  // A frame partly behind the monitor shows its piece only where the frame is visible. The monitor covers the
  // frame's lower left corner, so the clip keeps everything above the monitor and the strip to its right.
  const clipBehind = (frame: keyof typeof manifest.openings, r: Rect) => {
    if (!("behind" in manifest.openings[frame])) return undefined;
    const right = Math.min(r.width, Math.max(0, monitor.left + monitor.width - r.left));
    const top = Math.min(r.height, Math.max(0, monitor.top - r.top));
    return `polygon(0 0, 100% 0, 100% 100%, ${right}px 100%, ${right}px ${top}px, 0 ${top}px)`;
  };
  const page = calendarPage(l.scene, l.frame);
  const piece = open?.kind === "art" ? PIECES.find((p) => p.id === hung[open.frame]) : undefined;

  // overflow-clip, not hidden, so focus moving into a dialog can never scroll the scene sideways.
  return (
    <div className="fixed inset-0 overflow-clip bg-neutral-950 text-white">
      <div
        className="absolute inset-0 motion-safe:animate-[settle_900ms_ease-out]"
        style={{ transformOrigin: origin, transform: zoom ? "scale(2.4)" : "scale(1)", transition: zoom ? "transform 400ms ease-in" : undefined }}
      >
        {/* Tall phones show more height than the painting has, and wide screens more width, so a soft copy of it fills the space. */}
        <img aria-hidden src={wide ? wideArt(view === "city" && cityReady ? "city" : "country") : art(750, "webp", view === "city" && cityReady ? "city" : "country")} alt="" className="absolute inset-0 h-full w-full scale-110 object-cover object-top opacity-60 blur-2xl select-none" draggable={false} />
        <div aria-hidden className="absolute inset-x-0 top-0 bg-gradient-to-b from-black/50 to-transparent" style={{ height: l.scene.top + 40 }} />
        <picture key={l.frame}>
          {wide ? null : <source type="image/avif" srcSet={`${art(750, "avif")} 750w, ${art(1080, "avif")} 1080w, ${art(1170, "avif")} 1170w`} sizes="100vw" />}
          <img
            src={wide ? WIDE_ART : art(1170, "webp")}
            srcSet={wide ? undefined : `${art(750, "webp")} 750w, ${art(1080, "webp")} 1080w, ${art(1170, "webp")} 1170w`}
            sizes={wide ? undefined : "100vw"}
            alt={VIEW_ALT[view]}
            className="absolute select-none"
            style={px(l.scene)}
            draggable={false}
          />
        </picture>
        {/* The City view is the same painting with only the window glass changed, so it lies exactly over the
            Country one and crossfades on opacity. */}
        {cityWanted ? (
          <picture key={`city-${l.frame}`}>
            {wide ? null : <source type="image/avif" srcSet={`${art(750, "avif", "city")} 750w, ${art(1080, "avif", "city")} 1080w, ${art(1170, "avif", "city")} 1170w`} sizes="100vw" />}
            <img
              src={wide ? wideArt("city") : art(1170, "webp", "city")}
              srcSet={wide ? undefined : `${art(750, "webp", "city")} 750w, ${art(1080, "webp", "city")} 1080w, ${art(1170, "webp", "city")} 1170w`}
              sizes={wide ? undefined : "100vw"}
              alt=""
              aria-hidden
              data-testid="city-art"
              onLoad={() => setCityReady(true)}
              // A cached image can finish before the load handler is attached, so check on mount as well.
              ref={(el) => {
                if (el?.complete && el.naturalWidth) setCityReady(true);
              }}
              className="pointer-events-none absolute transition-opacity duration-[400ms] select-none motion-reduce:transition-none"
              style={{ ...px(l.scene), opacity: view === "city" && cityReady ? 1 : 0 }}
              draggable={false}
            />
          </picture>
        ) : null}

        {/* Each frame's piece fades in when it is hung, so a shuffle crossfades over the painted frame. */}
        {WALL_FRAMES.map((frame) => {
          const id = hung[frame];
          const r = openingOf(frame);
          return (
            <picture key={`${frame}-${id}`}>
              <source type="image/avif" srcSet={`/art/wall/${id}-frame.avif`} />
              <img src={`/art/wall/${id}-frame.webp`} alt="" aria-hidden data-testid={`wall-${frame}`} data-piece={id} className="pointer-events-none absolute object-cover select-none motion-safe:animate-[hang_500ms_ease-out]" style={{ ...px(r), clipPath: clipBehind(frame, r) }} draggable={false} />
            </picture>
          );
        })}

        <CalendarDate page={page} />

        {/* The sleeping monitor. Sizes and gaps use the screen's own width (cqw), so the three lines scale with the painted monitor and stay centered. The top line never wraps. */}
        <div className="absolute flex flex-col items-center justify-center overflow-hidden rounded-sm text-center [container-type:inline-size]" style={px(screen)}>
          {awake ? (
            // The gaps sit on this inner column, since cqw on the container itself would measure the page instead.
            <div className="flex w-full flex-col items-center gap-[5cqw] px-[4cqw]">
              <span className="block w-full text-center text-[clamp(0.4rem,5.6cqw,0.9rem)] whitespace-nowrap text-white/60 tabular-nums">
                {time ? `${time} in New York` : ""}
                {time && weatherLine ? ` \u00b7 ${weatherLine}` : ""}
              </span>
              <span className={`${headlineFont.className} block w-full text-center text-[clamp(0.8rem,13cqw,1.6rem)] leading-none font-semibold tracking-tight`}>{headline}</span>
              <span className="inline-flex items-center gap-[3cqw] rounded-full bg-sky-300/20 px-[5cqw] py-[1.5cqw] text-[clamp(0.45rem,6.5cqw,0.85rem)] font-semibold whitespace-nowrap text-sky-100 ring-1 ring-sky-200/40">
                <span aria-hidden className="relative flex size-[clamp(0.4rem,4.5cqw,0.6rem)]">
                  <span className="absolute inset-0 rounded-full bg-lime-300 motion-safe:animate-ping" />
                  <span className="relative size-full rounded-full bg-lime-300 shadow-[0_0_8px_2px_rgba(190,242,100,0.85)]" />
                </span>
                Tap to open
              </span>
            </div>
          ) : (
            <span className="flex w-[70%] flex-col items-center gap-[3cqw] text-[clamp(0.4rem,5.6cqw,0.85rem)] tracking-wide text-white/60">
              Waking up
              <span className="h-[clamp(2px,1.6cqw,5px)] w-full overflow-hidden rounded-full bg-white/15">
                <span className="block h-full w-full origin-left animate-[wake_1.4s_ease-out_forwards] rounded-full bg-sky-200/80" />
              </span>
            </span>
          )}
        </div>

        {l.hits.map((t) => {
          if (t.id === "door")
            return (
              <Link
                key={t.id}
                href={DOOR.href}
                aria-label={`${DOOR.name}, ${DOOR.label}`}
                data-testid="hit-door"
                className="group absolute rounded-md focus-visible:outline-4 focus-visible:outline-sky-300 hover:bg-white/5"
                style={px(t.hit)}
              >
                {/* The door is easy to miss, so a hover or keyboard focus names where it goes (Paula, Mon 12/7). Phones
                    show only part of the door, where the label would run off the screen, so it is on the wide frame only. */}
                {wide ? (
                  <span
                    aria-hidden
                    data-testid="door-label"
                    className="pointer-events-none absolute top-1/3 left-1/2 -translate-x-1/2 rounded-full bg-black/75 px-3 py-1.5 text-sm font-medium whitespace-nowrap text-white opacity-0 shadow-lg ring-1 ring-white/20 transition-opacity duration-200 group-hover:opacity-100 group-focus-visible:opacity-100 motion-reduce:transition-none"
                  >
                    {DOOR.label}
                  </span>
                ) : null}
              </Link>
            );
          const a = ACTIONS[t.id];
          if (!a) return null;
          return (
            <button
              key={t.id}
              type="button"
              aria-label={`${a.name}, ${a.label}`}
              data-testid={`hit-${t.id}`}
              onClick={() => go(a.open)}
              className="absolute rounded-md focus-visible:outline-4 focus-visible:outline-sky-300 hover:bg-white/5"
              style={px(t.hit)}
            />
          );
        })}

        {steam ? (
          <div aria-hidden className="pointer-events-none absolute" style={px(l.hits.find((x) => x.id === "coffee")!.object)}>
            <div className="absolute -top-6 left-1/2 h-8 w-6 -translate-x-1/2 animate-[steam_5s_ease-out] rounded-full bg-white/30 blur-md" />
          </div>
        ) : null}
      </div>

      {/* The title and the line under it, with the window view switch top right. On a tall phone the painting
          sits lower than the top bar, so the block centers in the gap above the painting rather than hugging the
          top edge. Paula's wording for the line, Wed 12/2. */}
      <header
        className="absolute inset-x-0 top-0 flex flex-col justify-center bg-gradient-to-b from-black/75 via-black/40 to-transparent px-4 sm:px-6"
        style={{ height: wide ? l.topBar.height : Math.max(l.scene.top, TOP_BAR_HEIGHT) }}
      >
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h1 className={`${headlineFont.className} text-[2.1rem] leading-none font-bold tracking-tight text-white drop-shadow-[0_2px_8px_rgba(0,0,0,0.6)] sm:text-[2.6rem]`}>Corner Office</h1>
            <p className="mt-2 text-[0.8rem] leading-snug tracking-wide text-amber-100/85 drop-shadow sm:text-sm">
              An interactive AI demo <span className="hidden text-xs tracking-normal text-white/55 sm:inline">by Paula McMahon</span>
            </p>
          </div>
          {/* On phones the byline sits under the switch, small and muted, so the two sides balance (Paula, Wed 12/2). */}
          <div className="flex shrink-0 flex-col items-end">
            <WindowViewSwitch view={view} onChange={chooseView} />
            <span className="mt-1.5 pr-2 text-[0.62rem] leading-none text-white/50 drop-shadow sm:hidden">by Paula McMahon</span>
          </div>
        </div>
      </header>

      {/* The dock sits below the painting, near the thumb, with the phone's bottom inset added under it. On a
          screen too short for that, it sits on the painted desk-front band instead. */}
      <nav
        aria-label="Desk"
        className={`absolute inset-x-0 flex justify-center gap-1.5 px-3 max-[380px]:gap-1 max-[380px]:px-2 sm:gap-2 sm:px-4 ${l.dockMode === "below" ? "bottom-0 items-start pt-3 pb-[env(safe-area-inset-bottom)]" : "items-center bg-gradient-to-t from-black/70 to-transparent"}`}
        style={l.dockMode === "below" ? { height: `calc(${l.dock.height}px + env(safe-area-inset-bottom, 0px))` } : { top: l.dock.top, height: l.dock.height }}
      >
        <DockButton onClick={() => go({ kind: "monitor", tab: "brief" })}>Today’s Brief</DockButton>
        <DockButton onClick={() => go({ kind: "engine" })}>Engine Room</DockButton>
        <DockButton onClick={() => go({ kind: "list" })}>What’s on the desk</DockButton>
      </nav>

      <Dialog open={open?.kind === "monitor"} onClose={close} label="Monitor" className="h-[100dvh] w-[100vw] sm:h-[92dvh] sm:w-[min(760px,96vw)] sm:rounded-2xl">
        {open?.kind === "monitor" ? <Monitor data={data} tab={open.tab} setTab={(tab) => setOpen({ kind: "monitor", tab })} onClose={close} /> : null}
      </Dialog>

      <Dialog open={open?.kind === "engine"} onClose={leaveEngine} label="Engine Room" className="h-[100dvh] w-[100vw] sm:h-[92dvh] sm:w-[min(760px,96vw)] sm:rounded-2xl">
        <Frame title="Engine Room" onClose={close} honesty={data.honesty}>
          <EngineRoom data={data} onCompare={() => setOpen({ kind: "monitor", tab: "compare" })} />
        </Frame>
      </Dialog>

      <Dialog open={open?.kind === "art"} onClose={close} label={piece ? `${piece.title}, a painting by Paula McMahon` : "On the wall"} className="h-[100dvh] w-[100vw] sm:h-auto sm:max-h-[92dvh] sm:w-[min(560px,96vw)] sm:rounded-2xl">
        <Frame title="On the wall" onClose={close} honesty={data.honesty}>
          {piece ? <Placard piece={piece} onShuffle={shuffle} /> : null}
        </Frame>
      </Dialog>

      <Dialog open={open?.kind === "coffee"} onClose={close} label="Coffee" className="w-[min(420px,92vw)] rounded-2xl">
        <div className="space-y-2 bg-neutral-900 p-5 text-sm text-white">
          <h2 className="text-base font-semibold">This morning’s AI</h2>
          <p>
            ${(data.morningCostMicroUsd / 1e6).toFixed(2)} for the brief and {data.asks.length === 6 ? "six" : data.asks.length} answers, at list price.
          </p>
          <p>That’s {coffeeComparison(data.morningCostMicroUsd / 1e6)}.</p>
          <p className="text-xs text-white/50">
            Coffee at ${COFFEE.pricePerPound.toFixed(2)} a pound, U.S. average, {COFFEE.month} (U.S. BLS).
          </p>
          <div className="flex justify-end">
            <CloseButton onClose={close} />
          </div>
        </div>
      </Dialog>

      <Dialog open={open?.kind === "list"} onClose={close} label="What's on the desk" className="h-[100dvh] w-[100vw] sm:h-auto sm:max-h-[92dvh] sm:w-[min(520px,96vw)] sm:rounded-2xl">
        <Frame title="What's on the desk" onClose={close} honesty={data.honesty}>
          <ul className="divide-y divide-white/10 text-sm">
            {Object.entries(ACTIONS)
              .filter(([id]) => id !== "mouse")
              .map(([id, a]) => (
                <li key={id}>
                  <button type="button" onClick={() => setOpen(a.open)} className="flex min-h-12 w-full items-center justify-between gap-3 py-2 text-left hover:bg-white/5 focus-visible:outline-2 focus-visible:outline-sky-300">
                    <span className="font-medium">{a.name}</span>
                    <span className="text-white/60">{a.label}</span>
                  </button>
                </li>
              ))}
            <li>
              <Link href={DOOR.href} className="flex min-h-12 w-full items-center justify-between gap-3 py-2 text-left hover:bg-white/5 focus-visible:outline-2 focus-visible:outline-sky-300">
                <span className="font-medium">{DOOR.name}</span>
                <span className="text-white/60">{DOOR.label}</span>
              </Link>
            </li>
            <li>
              <button
                type="button"
                onClick={() => {
                  close();
                  shuffle();
                }}
                className="flex min-h-12 w-full items-center justify-between gap-3 py-2 text-left hover:bg-white/5 focus-visible:outline-2 focus-visible:outline-sky-300"
              >
                <span className="font-medium">Wall Art</span>
                <span className="text-white/60">Shuffle the wall</span>
              </button>
            </li>
          </ul>
        </Frame>
      </Dialog>
    </div>
  );
}

// The view starts from ?view= in the address, then the visitor's cookie, then a personal link's default.
// Choosing writes the cookie in the browser only.
// The first render is a blank placeholder until the screen size is known, so reading the address and cookie in
// the initializer cannot cause a hydration mismatch.
const chosenView = () => {
  if (typeof window === "undefined") return null;
  const url = new URLSearchParams(window.location.search).get("view");
  const cookie = readViewCookie(document.cookie);
  return url || cookie ? resolveView({ url, cookie }) : null;
};

function useWindowView(): [View, (v: View) => void] {
  const [view, setView] = useState<View>(() => chosenView() ?? "country");
  useEffect(() => {
    if (chosenView()) return;
    let live = true;
    fetch("/api/owner", { cache: "no-store" })
      .then((r) => r.json())
      .then((o: { link?: { view?: string } }) => live && setView(resolveView({ link: o.link?.view })))
      .catch(() => {});
    return () => {
      live = false;
    };
  }, []);
  const choose = (v: View) => {
    document.cookie = viewCookie(v);
    setView(v);
  };
  return [view, choose];
}

// A native two-option radio group, so Tab reaches it once and the arrow keys move between the options.
function WindowViewSwitch({ view, onChange, className = "" }: { view: View; onChange: (v: View) => void; className?: string }) {
  return (
    <fieldset className={`flex rounded-full bg-white/10 p-0.5 text-[0.75rem] backdrop-blur sm:text-sm ${className}`}>
      <legend className="sr-only">Window view</legend>
      {(["country", "city"] as const).map((v) => (
        <label key={v} className={`relative flex min-h-9 min-w-11 cursor-pointer items-center justify-center rounded-full px-2.5 font-medium before:absolute before:inset-x-0 before:-inset-y-1 before:content-[''] sm:min-h-11 sm:px-3 sm:before:hidden has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-sky-300 ${view === v ? "bg-white/25" : "text-white/70 hover:bg-white/10"}`}>
          <input type="radio" name="window-view" value={v} checked={view === v} onChange={() => onChange(v)} className="sr-only" />
          {v === "country" ? "Country" : "City"}
        </label>
      ))}
    </fieldset>
  );
}

// The wall's pair, chosen in the browser. The first render is a blank placeholder until the screen size is known,
// so a random pick here cannot cause a hydration mismatch. The next pair is chosen and fetched ahead, so a shuffle
// swaps at once.
function useWall(initial?: string): [Hung, () => void] {
  const pin = PIECES.some((p) => p.id === initial) ? initial : undefined;
  const [pair, setPair] = useState(() => {
    const now = hang(PIECES, Math.random, { pin });
    return { now, next: hang(PIECES, Math.random, { now }) };
  });
  useEffect(() => {
    for (const id of Object.values(pair.next)) {
      const img = new Image();
      img.src = `/art/wall/${id}-frame.avif`;
    }
  }, [pair.next]);
  const shuffle = () => setPair((p) => ({ now: p.next, next: hang(PIECES, Math.random, { now: p.next }) }));
  return [pair.now, shuffle];
}

function DockButton({ onClick, children }: { onClick: () => void; children: React.ReactNode }) {
  return (
    <button type="button" onClick={onClick} className="min-h-11 rounded-full bg-white/15 px-3 text-[0.8rem] font-medium whitespace-nowrap max-[380px]:px-2.5 max-[380px]:text-[0.75rem] backdrop-blur hover:bg-white/25 focus-visible:outline-2 focus-visible:outline-sky-300 sm:px-4 sm:text-sm">
      {children}
    </button>
  );
}

// Monitor mode. A thin bezel frames every document on every device.
function Frame({ title, onClose, honesty, tabs, children }: { title: React.ReactNode; onClose: () => void; honesty: string; tabs?: React.ReactNode; children: React.ReactNode }) {
  return (
    <div className="flex h-full max-h-[100dvh] flex-col border-[6px] border-neutral-800 bg-neutral-900 text-white sm:max-h-[92dvh] sm:rounded-2xl">
      <div className="flex items-center justify-between gap-2 border-b border-white/10 px-3 py-1">
        <span className="text-sm font-semibold">{title}</span>
        <CloseButton onClose={onClose} />
      </div>
      {tabs}
      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-4 [container-type:inline-size]">{children}</div>
      <p className="border-t border-white/10 px-4 py-2 text-[0.7rem] text-white/50">
        <WithCareBirdLink text={honesty} /> <em>{BUILT_BY}</em>
      </p>
    </div>
  );
}

function Monitor({ data, tab, setTab, onClose }: { data: DeskData; tab: Tab; setTab: (t: Tab) => void; onClose: () => void }) {
  const tabs: [Tab, string][] = [
    ["brief", "Brief"],
    ["ask", "Ask"],
    ["calendar", "Calendar"],
    ["kpis", "Numbers"],
    ["compare", "Compare"],
  ];
  return (
    <Frame
      title={<PersonaTitle persona={data.persona} />}
      onClose={onClose}
      honesty={data.honesty}
      tabs={
        <div role="tablist" aria-label="Monitor" className="flex gap-0.5 overflow-x-auto border-b sm:gap-1 border-white/10 px-2">
          {tabs.map(([id, label]) => (
            <button
              key={id}
              role="tab"
              type="button"
              aria-selected={tab === id}
              onClick={() => setTab(id)}
              className={`min-h-11 min-w-11 shrink-0 px-2 text-sm font-medium focus-visible:outline-2 sm:px-3 focus-visible:outline-sky-300 ${tab === id ? "border-b-2 border-sky-300 text-white" : "text-white/60"}`}
            >
              {label}
            </button>
          ))}
        </div>
      }
    >
      <div role="tabpanel">
        {tab === "brief" ? <BriefView data={data} /> : null}
        {tab === "calendar" ? <CalendarDoc data={data} /> : null}
        {tab === "kpis" ? <KpiDoc data={data} /> : null}
        {tab === "ask" ? <AskView data={data} /> : null}
        {tab === "compare" ? <CompareView data={data} /> : null}
      </div>
    </Frame>
  );
}

// The wall piece and its placard. The prompt stays in scene/wall.json for provenance and is not shown.
function Placard({ piece, onShuffle }: { piece: (typeof wall.pieces)[number]; onShuffle: () => void }) {
  return (
    <figure className="space-y-3">
      <picture>
        <source type="image/avif" srcSet={`/art/wall/${piece.id}-full.avif`} />
        <img src={`/art/wall/${piece.id}-full.webp`} alt={piece.alt} className="mx-auto max-h-[60dvh] w-auto rounded-sm border-[6px] border-[#2a2018] shadow-lg" />
      </picture>
      <figcaption className="mx-auto max-w-sm rounded-md bg-[#f7f3ea] p-4 text-sm text-[#1d1b18]">
        <div className="flex items-center justify-between gap-3">
          <p className="text-base font-semibold italic">{piece.title}</p>
          {/* A small pill that keeps a 44 point tap area through its ::before, so it never crowds the credit line. */}
          <button type="button" onClick={onShuffle} aria-label="Shuffle the wall" className="relative h-7 shrink-0 rounded-full border border-black/15 px-2.5 text-xs font-medium text-[#1d1b18] before:absolute before:-inset-x-1 before:-inset-y-2 before:content-[''] hover:bg-black/5 focus-visible:outline-2 focus-visible:outline-sky-600">
            Shuffle
          </button>
        </div>
        <p>{piece.credit}, {piece.made}</p>
        <p className="mt-2 text-xs text-black/60">{piece.curation}</p>
      </figcaption>
    </figure>
  );
}


// Alex's name and role, then the company with its mark. The CareBird bird sits on a brand-teal tile, since brand
// teal alone is too dark to read on the frame. Only in-world documents carry CareBird's look (ADR 0006). Phones
// drop the role so the line stays on one row beside Close.
function PersonaTitle({ persona }: { persona: DeskData["persona"] }) {
  return (
    <span className="flex items-center whitespace-nowrap">
      <span className="mr-1.5">{persona.name},</span>
      <span className="mr-1.5 hidden font-normal text-white/60 sm:inline">{persona.role},</span>
      <span aria-hidden className="inline-block h-[1.15rem] w-[1.15rem] flex-none rounded-[4px] bg-[#376B65] bg-[url(/brand/carebird/symbol-ivory.svg)] bg-[length:125%] bg-center bg-no-repeat" />
      <CareBirdLink name={persona.company} className="ml-1 font-normal text-white/80" />
    </span>
  );
}

// The word CareBird, linked to the company's site in a new tab. Underlined only on hover so it stays quiet.
function CareBirdLink({ name = "CareBird", className = "" }: { name?: string; className?: string }) {
  return (
    <a href={CAREBIRD_URL} target="_blank" rel="noopener" className={`underline-offset-2 hover:underline focus-visible:outline-2 focus-visible:outline-sky-300 ${className}`}>
      {name}
    </a>
  );
}

// The first CareBird in a line of copy becomes the link, the rest of the text stays as written.
function WithCareBirdLink({ text }: { text: string }) {
  const at = text.indexOf("CareBird");
  if (at < 0) return <>{text}</>;
  return (
    <>
      {text.slice(0, at)}
      <CareBirdLink className="text-white/70" />
      {text.slice(at + "CareBird".length)}
    </>
  );
}
