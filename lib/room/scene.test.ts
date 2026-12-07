// The room manifest keeps the approved lock checklist's layout rules (Conference room spec 3.6, rows 1 to 3) and
// names every art asset with its size and status (#15).
import fs from "node:fs";
import { describe, expect, it } from "vitest";
import { room, roomManifest as m, ROOM_LABELS } from "./scene";

const live = m.objects.filter((o) => o.live !== "set dressing");
const crop = m.phone.crop_x1 - m.phone.crop_x0;

describe("room manifest", () => {
  it("has the eight live objects, each with a label", () => {
    expect(live.map((o) => o.id).sort()).toEqual(Object.keys(ROOM_LABELS).sort());
  });

  it("keeps every live object inside the phone crop and the live zone, at least 13.7 percent of the crop wide", () => {
    for (const o of live) {
      expect(o.box.x0, o.id).toBeGreaterThanOrEqual(m.phone.crop_x0);
      expect(o.box.x1, o.id).toBeLessThanOrEqual(m.phone.crop_x1);
      expect(o.box.y0, o.id).toBeGreaterThanOrEqual(12);
      expect(o.box.y1, o.id).toBeLessThanOrEqual(m.zones.dock_band.y0);
      expect(((o.box.x1 - o.box.x0) / crop) * 100, o.id).toBeGreaterThanOrEqual(13.7 - 0.05);
    }
  });

  it("keeps the display's corners within 2 percent of the gray-box's (lock checklist row 1)", () => {
    const g = JSON.parse(fs.readFileSync("rooms/conference/graybox-manifest.json", "utf8"));
    const b = g.objects.find((x: { id: string }) => x.id === "display");
    const d = m.objects.find((o) => o.id === "display")!.box;
    const wide = (p: number) => m.phone.crop_x0 + (p / 100) * crop;
    expect(Math.abs(d.x0 - wide(b.x0))).toBeLessThanOrEqual(2);
    expect(Math.abs(d.x1 - wide(b.x1))).toBeLessThanOrEqual(2);
    expect(Math.abs(d.y0 - b.y0)).toBeLessThanOrEqual(2);
    expect(Math.abs(d.y1 - b.y1)).toBeLessThanOrEqual(2);
  });

  it("keeps live objects at least 2 percent of the crop apart", () => {
    const gap = (a: (typeof live)[number]["box"], b: (typeof live)[number]["box"]) =>
      Math.max(((b.x0 - a.x1) / crop) * 100, ((a.x0 - b.x1) / crop) * 100, b.y0 - a.y1, a.y0 - b.y1);
    for (let i = 0; i < live.length; i++)
      for (let j = i + 1; j < live.length; j++) expect(gap(live[i]!.box, live[j]!.box), `${live[i]!.id} and ${live[j]!.id}`).toBeGreaterThanOrEqual(2 - 0.05);
  });

  it("names every asset with its size and status, and the built gray-box files exist", () => {
    for (const a of m.assets.masters) expect(a.size && a.status, a.id).toBeTruthy();
    for (const set of m.assets.built) {
      expect(set.status, set.set).toBeTruthy();
      for (const f of set.files) {
        expect(f.size, f.file).toMatch(/^\d+ by \d+$/);
        if (set.status === "built") expect(fs.existsSync(f.file), f.file).toBe(true);
      }
    }
  });

  it("lays out a phone with every live object tappable", () => {
    expect(room.layoutScene(390, 844).hits).toHaveLength(8);
  });
});
