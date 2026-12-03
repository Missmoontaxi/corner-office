import { describe, expect, it } from "vitest";
import wall from "../../scene/wall.json";
import { DEEP_LINK_NAMES } from "./shared";
import { hang, type WallPiece } from "./wall";

const pieces = wall.pieces as WallPiece[];
const seeded = (seed: number) => () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
const byId = Object.fromEntries(pieces.map((p) => [p.id, p]));

describe("the wall", () => {
  it("hangs two different pieces and never a top-only piece below", () => {
    for (let s = 1; s < 500; s++) {
      const h = hang(pieces, seeded(s));
      expect(h.frame_large).not.toBe(h.frame_small);
      expect(byId[h.frame_small]!.top_only).toBeFalsy();
    }
  });

  it("uses every piece over many visits", () => {
    const seen = new Set<string>();
    for (let s = 1; s < 500; s++) Object.values(hang(pieces, seeded(s))).forEach((id) => seen.add(id));
    expect([...seen].sort()).toEqual(pieces.map((p) => p.id).sort());
  });

  it("changes both frames on a shuffle", () => {
    for (let s = 1; s < 500; s++) {
      const now = hang(pieces, seeded(s));
      const next = hang(pieces, seeded(s + 1000), { now });
      expect(next.frame_large).not.toBe(now.frame_large);
      expect(next.frame_small).not.toBe(now.frame_small);
    }
  });

  it("hangs a linked piece in its home frame", () => {
    for (const p of pieces) {
      const h = hang(pieces, seeded(7), { pin: p.id });
      expect(h[p.top_only ? "frame_large" : (p.frame as "frame_large" | "frame_small")]).toBe(p.id);
      expect(h.frame_large).not.toBe(h.frame_small);
    }
  });

  it("gives every piece its own link", () => {
    for (const p of pieces) expect(DEEP_LINK_NAMES).toContain(p.id);
  });

  it("has a frame copy and a full copy for every piece, and every placard field", async () => {
    const fs = await import("node:fs");
    for (const p of wall.pieces) {
      for (const k of ["frame", "full"]) for (const ext of ["avif", "webp"]) expect(fs.existsSync(`public/art/wall/${p.id}-${k}.${ext}`)).toBe(true);
      for (const f of ["title", "alt", "credit", "made", "curation"] as const) expect(p[f]).toBeTruthy();
    }
  });
});
