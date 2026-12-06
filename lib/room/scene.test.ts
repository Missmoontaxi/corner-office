// The room manifest keeps the approved lock checklist's layout rules (Conference room spec 3.6, rows 2 and 3) and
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

  it("matches the gray-box it stands in for", () => {
    const g = JSON.parse(fs.readFileSync("rooms/conference/graybox-manifest.json", "utf8"));
    for (const o of live) {
      const b = g.objects.find((x: { id: string }) => x.id === o.id);
      expect(o.box.x0, o.id).toBeCloseTo(m.phone.crop_x0 + (b.x0 / 100) * crop, 1);
      expect(o.box.y0, o.id).toBe(b.y0);
    }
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
