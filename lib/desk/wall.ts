// Which pieces hang on the far wall. Every visit hangs a random pair, one per frame, and a visitor can shuffle
// (Paula, Wed 12/2). A piece marked top_only never hangs in the lower frame, which the monitor partly covers. A link
// that names a piece hangs it in its home frame and fills the other one at random.
export type WallFrame = "frame_large" | "frame_small";
export type WallPiece = { id: string; frame: string; top_only?: boolean };
export type Hung = Record<WallFrame, string>;

export const WALL_FRAMES: WallFrame[] = ["frame_large", "frame_small"];

const fits = (p: WallPiece, f: WallFrame) => f === "frame_large" || !p.top_only;
const pick = <T,>(xs: T[], rand: () => number) => xs[Math.floor(rand() * xs.length)]!;

// A new pair. Each frame avoids the piece it holds now when another choice exists, and the two frames never
// hold the same piece. A pinned piece stays in its home frame.
export function hang(pieces: WallPiece[], rand: () => number = Math.random, opts: { now?: Hung; pin?: string } = {}): Hung {
  if (pieces.length < 2) throw new Error("The wall needs at least two pieces");
  const pinned = opts.pin ? pieces.find((p) => p.id === opts.pin) : undefined;
  const pinFrame = pinned ? (pinned.top_only ? "frame_large" : (pinned.frame as WallFrame)) : undefined;
  const out = {} as Hung;
  if (pinned && pinFrame) out[pinFrame] = pinned.id;
  // The lower frame has fewer choices, so it is filled first.
  for (const f of ["frame_small", "frame_large"] as const) {
    if (out[f]) continue;
    const taken = Object.values(out);
    const ok = pieces.filter((p) => fits(p, f) && !taken.includes(p.id));
    const fresh = ok.filter((p) => p.id !== opts.now?.[f] && p.id !== opts.now?.[f === "frame_large" ? "frame_small" : "frame_large"]);
    const pool = fresh.length ? fresh : ok.filter((p) => p.id !== opts.now?.[f]).length ? ok.filter((p) => p.id !== opts.now?.[f]) : ok;
    if (!pool.length) throw new Error(`No piece can hang in ${f}`);
    out[f] = pick(pool, rand).id;
  }
  return out;
}
