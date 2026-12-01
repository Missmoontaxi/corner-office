// Renders the conference room gray-box from rooms/conference/graybox-manifest.json, in the office's shipped
// format. A wide master with the phone crop at x 24.5 to 76, so Paula paints one wide image and phones show the
// center, exactly as in the office. Object boxes are percent of the phone crop. Checks the lock checklist's
// layout rules (size, gaps, live zone) before drawing.
// Usage: node scripts/graybox-room.mjs <outDir>   (writes labeled and unlabeled PNGs)
import fs from "node:fs";
import path from "node:path";
import sharp from "sharp";

const m = JSON.parse(fs.readFileSync("rooms/conference/graybox-manifest.json", "utf8"));
const W = m.wide.width, H = m.wide.height;
const c = m.phone_crop;
// Crop percent to wide pixels, and wide percent to wide pixels.
const X = (p) => (W * (c.x0 + (p / 100) * (c.x1 - c.x0))) / 100;
const WX = (p) => (W * p) / 100;
const Y = (p) => (H * p) / 100;
const toCrop = (wp) => ((wp - c.x0) / (c.x1 - c.x0)) * 100;
const vp = m.vanishing_point;
const sd = m.set_dressing;
const fw = sd.far_wall;
const t = sd.table;

// Layout rules from the lock checklist, checked on the live objects.
const live = m.objects.filter((o) => o.live);
const problems = [];
for (const o of live) {
  if (o.x1 - o.x0 < m.rules.min_live_width) problems.push(`${o.id} is ${(o.x1 - o.x0).toFixed(1)} wide, under ${m.rules.min_live_width}`);
  if (o.x0 < 0 || o.x1 > 100) problems.push(`${o.id} leaves the phone crop`);
  if (o.y0 < m.rules.live_y_min || o.y1 > m.rules.live_y_max) problems.push(`${o.id} is outside the live zone`);
}
for (let i = 0; i < live.length; i++)
  for (let j = i + 1; j < live.length; j++) {
    const a = live[i], b = live[j];
    const gx = Math.max(b.x0 - a.x1, a.x0 - b.x1), gy = Math.max(b.y0 - a.y1, a.y0 - b.y1);
    if (Math.max(gx, gy) < m.rules.min_gap) problems.push(`${a.id} and ${b.id} are closer than ${m.rules.min_gap}`);
  }
if (problems.length) {
  console.error(problems.join("\n"));
  process.exit(1);
}
console.log(`Layout rules pass for ${live.length} live objects.`);

const rect = (x0, y0, x1, y1, fill, extra = "") => `<rect x="${x0}" y="${y0}" width="${x1 - x0}" height="${y1 - y0}" fill="${fill}" ${extra}/>`;
const box = (o, fill, extra = "") => rect(X(o.x0), Y(o.y0), X(o.x1), Y(o.y1), fill, extra);
const poly = (pts, fill, extra = "") => `<polygon points="${pts.map(([x, y]) => `${x},${y}`).join(" ")}" fill="${fill}" ${extra}/>`;
const line = (x1, y1, x2, y2, w = 6, stroke = "#3a3a3a") => `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${stroke}" stroke-width="${w}"/>`;

// A point on the line from the vanishing point through (wx, wy) in wide percent, continued to wide x = edge.
const vpw = { x: c.x0 + (vp.x / 100) * (c.x1 - c.x0), y: vp.y };
const toEdge = (wx, wy, edge) => vpw.y + ((wy - vpw.y) * (edge - vpw.x)) / (wx - vpw.x);

function svg(labeled) {
  let s = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">`;
  s += rect(0, 0, W, H, "#bcbcbc"); // ceiling
  s += rect(0, Y(fw.y1), W, H, "#858585"); // floor

  // Left side wall, steel-framed glass running toward you. Right side wall, a solid interior wall.
  const lTop = toEdge(fw.wide_x0, fw.y0, 0), lBot = toEdge(fw.wide_x0, fw.y1, 0);
  s += poly([[0, Y(lTop)], [WX(fw.wide_x0), Y(fw.y0)], [WX(fw.wide_x0), Y(fw.y1)], [0, Y(lBot)]], "#cdd3d8");
  for (const wx of [4, 9]) s += line(WX(wx), Y(toEdge(fw.wide_x0, fw.y0, wx)), WX(wx), Y(toEdge(fw.wide_x0, fw.y1, wx)), 10);
  s += line(0, Y(lTop), WX(fw.wide_x0), Y(fw.y0), 10) + line(0, Y(lBot), WX(fw.wide_x0), Y(fw.y1), 10);
  const rTop = toEdge(fw.wide_x1, fw.y0, 100), rBot = toEdge(fw.wide_x1, fw.y1, 100);
  s += poly([[WX(fw.wide_x1), Y(fw.y0)], [W, Y(rTop)], [W, Y(rBot)], [WX(fw.wide_x1), Y(fw.y1)]], "#9a948c");

  // Far wall, steel-framed glass with even bays and a transom, matching the office's grid.
  s += rect(WX(fw.wide_x0), Y(fw.y0), WX(fw.wide_x1), Y(fw.y1), "#d3d8dc");
  const bays = 10;
  for (let i = 1; i < bays; i++) {
    const wx = fw.wide_x0 + ((fw.wide_x1 - fw.wide_x0) * i) / bays;
    s += line(WX(wx), Y(fw.y0), WX(wx), Y(fw.y1));
  }
  s += line(WX(fw.wide_x0), Y(fw.y0 + 4), WX(fw.wide_x1), Y(fw.y0 + 4));
  s += rect(WX(fw.wide_x0), Y(fw.y0), WX(fw.wide_x1), Y(fw.y1), "none", 'stroke="#3a3a3a" stroke-width="12"');

  // Pendant light on two cables.
  const p = sd.pendant;
  s += line(X(p.x0 + 4), 0, X(p.x0 + 4), Y(p.y0), 3) + line(X(p.x1 - 4), 0, X(p.x1 - 4), Y(p.y0), 3);
  s += rect(X(p.x0), Y(p.y0), X(p.x1), Y(p.y1), "#4a4a4a", 'rx="8"');

  // Chairs pushed in along both sides, smaller toward the far end.
  for (const [x0, x1, y0, y1] of [[13, 23, 51, 58], [77, 87, 51, 58], [-14, 1, 58, 72], [99, 114, 58, 72], [-48, -26, 70, 92], [126, 148, 70, 92]])
    s += rect(X(x0), Y(y0), X(x1), Y(y1), "#5e5e5e", 'rx="10"');

  // The long table, its sides running to the vanishing point, and its near edge.
  const k = t.far_half_width / (t.far_y - vp.y);
  const hw = (y) => k * (y - vp.y);
  s += poly([[X(vp.x - hw(t.far_y)), Y(t.far_y)], [X(vp.x + hw(t.far_y)), Y(t.far_y)], [X(vp.x + hw(t.near_y)), Y(t.near_y)], [X(vp.x - hw(t.near_y)), Y(t.near_y)]], "#727272");
  s += rect(X(vp.x - hw(t.near_y)), Y(t.near_y), X(vp.x + hw(t.near_y)), H, "#4f4f4f");
  s += line(X(vp.x - hw(t.far_y)), Y(t.far_y), X(vp.x + hw(t.far_y)), Y(t.far_y), 4, "#5a5a5a");

  // The display on its slim stand, the whiteboard on legs, the door bay.
  const ds = sd.display_stand;
  s += rect(X(ds.x0), Y(ds.y0), X(ds.x1), Y(ds.y1), "#3f3f3f") + rect(X(ds.x0 - 4), Y(ds.y1 - 0.8), X(ds.x1 + 4), Y(ds.y1), "#3f3f3f");
  const by = (id) => m.objects.find((o) => o.id === id);
  const d = by("display");
  s += box(d, "#1c1c1c", 'rx="6"') + rect(X(d.x0 + 0.8), Y(d.y0 + 1.4), X(d.x1 - 0.8), Y(d.y1 - 1.4), "#2b2b2b");
  const wb = by("whiteboard");
  s += line(X(wb.x0 + 2), Y(wb.y1 - 6), X(wb.x0 + 2), Y(wb.y1), 8) + line(X(wb.x1 - 2), Y(wb.y1 - 6), X(wb.x1 - 2), Y(wb.y1), 8);
  s += rect(X(wb.x0), Y(wb.y0), X(wb.x1), Y(wb.y1 - 6), "#ececec", 'stroke="#6a6a6a" stroke-width="8"');
  s += rect(X(wb.x0 + 2), Y(wb.y0 + 3), X(wb.x0 + 8), Y(wb.y0 + 8), "none", 'stroke="#9a9a9a" stroke-width="5"');
  s += rect(X(wb.x0 + 9), Y(wb.y0 + 11), X(wb.x1 - 2), Y(wb.y0 + 16), "none", 'stroke="#9a9a9a" stroke-width="5"');
  s += line(X(wb.x0 + 5), Y(wb.y0 + 8), X(wb.x0 + 9), Y(wb.y0 + 13), 5, "#9a9a9a");
  const dr = by("door");
  s += box(dr, "#eef1f3") + box(dr, "none", 'stroke="#3a3a3a" stroke-width="14"');
  s += line(X(dr.x0 + 2), Y((dr.y0 + dr.y1) / 2), X(dr.x0 + 2), Y((dr.y0 + dr.y1) / 2 + 4), 8, "#555");

  // Table objects.
  const sp = by("speakerphone");
  s += poly([[X(sp.x0 + 2), Y(sp.y1)], [X(sp.x1 - 2), Y(sp.y1)], [X(sp.x1), Y(sp.y0 + 2)], [X((sp.x0 + sp.x1) / 2), Y(sp.y0)], [X(sp.x0), Y(sp.y0 + 2)]], "#333");
  const pb = by("pastry_box");
  s += rect(X(pb.x0), Y(pb.y0 + 2.5), X(pb.x1), Y(pb.y1), "#d9cdb8") + poly([[X(pb.x0), Y(pb.y0 + 2.5)], [X(pb.x1), Y(pb.y0 + 2.5)], [X(pb.x1 - 1), Y(pb.y0)], [X(pb.x0 + 1), Y(pb.y0)]], "#e6dcc8");
  const sn = by("sticky_notes");
  for (const [dx, dy] of [[0, 2], [6, 0], [11, 4], [3, 7]]) s += rect(X(sn.x0 + dx), Y(sn.y0 + dy), X(sn.x0 + dx + 6.5), Y(sn.y0 + dy + 4.5), "#dcdcdc", 'stroke="#9a9a9a" stroke-width="3"');
  const ol = by("open_laptop");
  s += rect(X(ol.x0 + 2), Y(ol.y0), X(ol.x1 - 2), Y(ol.y0 + 8), "#2b2b2b", 'stroke="#555" stroke-width="6"');
  s += poly([[X(ol.x0 + 2), Y(ol.y0 + 8)], [X(ol.x1 - 2), Y(ol.y0 + 8)], [X(ol.x1), Y(ol.y1)], [X(ol.x0), Y(ol.y1)]], "#a3a3a3");
  const ag = by("agenda");
  s += poly([[X(ag.x0 + 2), Y(ag.y0)], [X(ag.x1 - 2), Y(ag.y0)], [X(ag.x1), Y(ag.y1)], [X(ag.x0), Y(ag.y1)]], "#f2f2f2");
  for (let i = 0; i < 4; i++) s += line(X(ag.x0 + 5), Y(ag.y0 + 2.5 + i * 2.2), X(ag.x1 - 8 - (i % 2) * 5), Y(ag.y0 + 2.5 + i * 2.2), 5, "#c6c6c6");
  const cl = by("closed_laptop_a");
  s += box(cl, "#a7a7a7", 'rx="6"');
  const cf = by("carafe");
  s += rect(X(cf.x0), Y(cf.y0), X(cf.x0 + 2.4), Y(cf.y1), "#c9d1d6", 'rx="10"') + rect(X(cf.x0 + 3.2), Y(cf.y0 + 2.2), X(cf.x0 + 4.6), Y(cf.y1), "#d6dde1") + rect(X(cf.x0 + 5), Y(cf.y0 + 2.2), X(cf.x1), Y(cf.y1), "#d6dde1");

  if (labeled) {
    for (const o of m.objects) {
      const col = o.live ? "#d24" : "#888";
      s += box(o, "none", `stroke="${col}" stroke-width="5" stroke-dasharray="16 9"`);
      s += `<text x="${X((o.x0 + o.x1) / 2)}" y="${Y((o.y0 + o.y1) / 2) + 14}" font-family="Helvetica" font-size="38" text-anchor="middle" fill="${col}">${o.id.replace(/_/g, " ")}</text>`;
    }
    s += line(X(0), 0, X(0), H, 6, "#27f") + line(X(100), 0, X(100), H, 6, "#27f");
    s += line(X(0), Y(m.rules.live_y_min), X(100), Y(m.rules.live_y_min), 3, "#27f") + line(X(0), Y(m.rules.live_y_max), X(100), Y(m.rules.live_y_max), 3, "#27f");
    s += `<text x="${X(50)}" y="${Y(3)}" font-family="Helvetica" font-size="40" text-anchor="middle" fill="#27f">phone crop (x ${c.x0} to ${c.x1}), live objects between the dotted lines</text>`;
    s += `<text x="${WX(12)}" y="${Y(97)}" font-family="Helvetica" font-size="36" text-anchor="middle" fill="#27f">desktop only</text>`;
    s += `<text x="${WX(88)}" y="${Y(97)}" font-family="Helvetica" font-size="36" text-anchor="middle" fill="#27f">desktop only</text>`;
  }
  return s + "</svg>";
}

const out = process.argv[2] ?? ".";
fs.mkdirSync(out, { recursive: true });
for (const [name, labeled] of [["room-graybox-v1-upload.png", false], ["room-graybox-v1-labeled.png", true]]) {
  await sharp(Buffer.from(svg(labeled))).png().toFile(path.join(out, name));
  console.log("wrote", path.join(out, name));
}
