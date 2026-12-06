// Builds the optimized phone scene from a room's master painting (kept outside git in ../art). The office is the
// default. The conference room passes its own manifest, whose source is the gray-box until the painting locks.
// Crops the phone view, repeats the desk front edge in a band under it for the dock, and writes AVIF and WebP
// at each width. Fails if any file is over its budget, so an unoptimized upscale can never ship.
// With the City composite from scripts/art-city.mjs beside the master, it builds the City set the same way,
// under the same budgets, with "-city" in each name.
// Usage: node scripts/art-build.mjs [manifest]   (default scene/manifest.json)
import fs from "node:fs";
import path from "node:path";
import sharp from "sharp";

const m = JSON.parse(fs.readFileSync(process.argv[2] ?? "scene/manifest.json", "utf8"));
const src = path.join(m.source.dir ?? path.join("..", "art", "source"), m.source.file);
const out = m.out ?? path.join("public", "art");
const slug = m.slug ?? "office";
// Budgets from the Desk Addendum, in KB. WebP is the fallback and gets 1.5 times the AVIF budget.
const AVIF_BUDGET = { 750: 60, 1080: 100, 1170: 120 };

let over = 0;
fs.mkdirSync(out, { recursive: true });

async function build(file, suffix) {
  const { width: W, height: H } = await sharp(file).metadata();
  if (W !== m.source.width || H !== m.source.height) throw new Error(`${file} is ${W}x${H}, manifest says ${m.source.width}x${m.source.height}`);

  const left = Math.round((m.phone.crop_x0 / 100) * W);
  const cropW = Math.round(((m.phone.crop_x1 - m.phone.crop_x0) / 100) * W);
  const phone = await sharp(file)
    .extract({ left, top: 0, width: cropW, height: H })
    .extend({ bottom: m.phone.extend_bottom_px ?? 0, extendWith: "copy" })
    .toBuffer();

  for (const [w, kb] of Object.entries(AVIF_BUDGET)) {
    const resized = sharp(phone).resize({ width: Number(w) });
    for (const [ext, buf, budget] of [
      ["avif", await resized.clone().avif({ quality: 50, effort: 6 }).toBuffer(), kb],
      ["webp", await resized.clone().webp({ quality: 72 }).toBuffer(), Math.round(kb * 1.5)],
    ]) {
      const outFile = path.join(out, `${slug}-phone-${m.version}${suffix}-${w}.${ext}`);
      fs.writeFileSync(outFile, buf);
      const size = Math.round(buf.length / 1024);
      const ok = size <= budget;
      if (!ok) over++;
      console.log(`${ok ? "ok  " : "OVER"} ${outFile} ${size}KB (budget ${budget}KB)`);
    }
  }
  // The full painting for desktop and the home page. Next's image optimizer serves smaller sizes from it.
  const WIDE_BUDGET = 400;
  const wide = await sharp(file).webp({ quality: 80 }).toBuffer();
  const wideFile = path.join(out, `${slug}-wide-${m.version}${suffix}.webp`);
  fs.writeFileSync(wideFile, wide);
  const wideKb = Math.round(wide.length / 1024);
  if (wideKb > WIDE_BUDGET) over++;
  console.log(`${wideKb <= WIDE_BUDGET ? "ok  " : "OVER"} ${wideFile} ${wideKb}KB (budget ${WIDE_BUDGET}KB)`);
}

await build(src, "");
const city = src.replace(/\.png$/, "-city-composite.png");
if (fs.existsSync(city)) await build(city, "-city");
else console.log(`No ${city}, so no City set. Run node scripts/art-city.mjs first.`);

if (over) {
  console.error(`${over} file(s) over budget`);
  process.exit(1);
}
