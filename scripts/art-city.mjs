// The City view. Puts a Manhattan skyline into the window panes of Paula's locked painting and nowhere else.
// The panes and what stands in front of them (monitor, lamp, calendar, as boxes or traced outlines) come from
// scene/manifest.json. With Paula's repaint in art/source (manifest windows.city.file) its pixels inside the
// panes are used. Until then, or with --standin, a flat placeholder skyline drawn here stands in so the switch can be tried.
// Then it checks that not one pixel changed outside the mask, and writes the composite next to the master,
// outside git, for scripts/art-build.mjs.
// Usage: node scripts/art-city.mjs [--standin]
import fs from "node:fs";
import path from "node:path";
import sharp from "sharp";

const m = JSON.parse(fs.readFileSync("scene/manifest.json", "utf8"));
const dir = path.join("..", "art", "source");
const master = path.join(dir, m.source.file);
const W = m.source.width;
const H = m.source.height;
const X = (p) => ((p / 100) * W).toFixed(1);
const Y = (p) => ((p / 100) * H).toFixed(1);

// White where the City shows, black everywhere else. Edges are left hard so the outside check is exact.
const maskSvg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" shape-rendering="crispEdges">
  <rect width="100%" height="100%" fill="black"/>
  ${m.windows.panes.map((p) => `<polygon fill="white" points="${p.points.map(([x, y]) => `${X(x)},${Y(y)}`).join(" ")}"/>`).join("\n  ")}
  ${m.windows.keep
    .map((k) =>
      k.points
        ? `<polygon fill="black" points="${k.points.map(([x, y]) => `${X(x)},${Y(y)}`).join(" ")}"/>`
        : `<rect fill="black" x="${X(k.x0)}" y="${Y(k.y0)}" width="${X(k.x1 - k.x0)}" height="${Y(k.y1 - k.y0)}"/>`,
    )
    .join("\n  ")}
</svg>`;

// A deterministic placeholder. Hazy sky, three rows of towers in stone and glass, and an autumn park canopy in
// front, all flat shapes so nobody mistakes it for finished art.
function standinSvg() {
  let seed = 7;
  const rand = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const rows = [
    { base: 0.62, min: 0.14, max: 0.3, colors: ["#b8c2cb", "#c4c9cc", "#aeb9c2"] },
    { base: 0.66, min: 0.1, max: 0.24, colors: ["#9fa7ab", "#b09c86", "#8f9ca6", "#a99780"] },
    { base: 0.7, min: 0.06, max: 0.18, colors: ["#8a7a6a", "#7d8b96", "#96826b", "#6f7c86"] },
  ];
  let shapes = "";
  for (const r of rows) {
    let x = -20;
    while (x < W) {
      const w = W * (0.018 + rand() * 0.03);
      const h = H * (r.min + rand() * (r.max - r.min));
      const top = H * r.base - h;
      const c = r.colors[Math.floor(rand() * r.colors.length)];
      shapes += `<rect x="${x.toFixed(0)}" y="${top.toFixed(0)}" width="${w.toFixed(0)}" height="${(H - top).toFixed(0)}" fill="${c}"/>`;
      x += w + W * rand() * 0.004;
    }
  }
  let canopy = "";
  const leaves = ["#c8642a", "#d98b2f", "#b5562a", "#9a7a2e", "#c9a04a", "#7d6a2c"];
  for (let i = 0; i < 520; i++) {
    const cx = rand() * W;
    const cy = H * (0.64 + rand() * 0.4);
    const rx = W * (0.012 + rand() * 0.02);
    canopy += `<ellipse cx="${cx.toFixed(0)}" cy="${cy.toFixed(0)}" rx="${rx.toFixed(0)}" ry="${(rx * 0.8).toFixed(0)}" fill="${leaves[i % leaves.length]}"/>`;
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}">
  <defs><linearGradient id="sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#9fb8cc"/><stop offset="0.55" stop-color="#e6e2d8"/><stop offset="1" stop-color="#efe3cf"/></linearGradient></defs>
  <rect width="100%" height="100%" fill="url(#sky)"/>${shapes}${canopy}</svg>`;
}

const repaint = m.windows.city.file ? path.join(dir, m.windows.city.file) : null;
const useStandin = process.argv.includes("--standin") || !repaint || !fs.existsSync(repaint);
const plate = useStandin ? sharp(Buffer.from(standinSvg())) : sharp(repaint).resize(W, H, { fit: "fill" });
console.log(useStandin ? "Using the stand-in skyline" : `Using ${repaint}`);

const mask = await sharp(Buffer.from(maskSvg)).greyscale().raw().toBuffer();
const plateRaw = await plate.removeAlpha().raw().toBuffer();
const base = await sharp(master).removeAlpha().raw().toBuffer();
if (base.length !== W * H * 3) throw new Error(`${master} is not ${W}x${H}`);

// Pick each pixel from the plate where the mask is white, otherwise keep the master exactly.
const out = Buffer.from(base);
let inside = 0;
for (let i = 0; i < W * H; i++) {
  if (mask[i] < 128) continue;
  inside++;
  out[i * 3] = plateRaw[i * 3];
  out[i * 3 + 1] = plateRaw[i * 3 + 1];
  out[i * 3 + 2] = plateRaw[i * 3 + 2];
}
let changed = 0;
for (let i = 0; i < W * H; i++) {
  if (mask[i] >= 128) continue;
  if (out[i * 3] !== base[i * 3] || out[i * 3 + 1] !== base[i * 3 + 1] || out[i * 3 + 2] !== base[i * 3 + 2]) changed++;
}
if (changed) throw new Error(`${changed} pixels changed outside the window panes`);

const file = path.join(dir, m.source.file.replace(/\.png$/, `-city-composite.png`));
await sharp(out, { raw: { width: W, height: H, channels: 3 } }).png().toFile(file);
console.log(`Wrote ${file}. ${((inside / (W * H)) * 100).toFixed(1)} percent of the painting is window, 0 pixels changed outside it.`);
