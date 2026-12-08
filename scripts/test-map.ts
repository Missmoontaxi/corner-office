// pnpm evidence:map writes docs/handoff/desk-digest/test-map.md from evidence/features.json and prints any feature
// without a test. --check writes nothing and fails when the page is stale or the map has a problem.
import fs from "node:fs";
import path from "node:path";
import { TEST_MAP_DOC, checkTestMap, featureMap, testMapMarkdown } from "../lib/evidence/test-map";

const root = process.cwd();
const check = process.argv.includes("--check");
const problems = checkTestMap(featureMap, root);
const page = testMapMarkdown(featureMap);
const stale = !fs.existsSync(TEST_MAP_DOC) || fs.readFileSync(TEST_MAP_DOC, "utf8") !== page;

for (const p of problems) console.error(`  ${p}`);
if (check) {
  if (stale) console.error(`  ${TEST_MAP_DOC} is out of date. Run pnpm evidence:map.`);
  if (problems.length || stale) process.exit(1);
  console.log(`Test map OK, ${featureMap.features.length} features, every one with a test.`);
} else {
  fs.mkdirSync(path.dirname(TEST_MAP_DOC), { recursive: true });
  fs.writeFileSync(TEST_MAP_DOC, page);
  console.log(`Wrote ${TEST_MAP_DOC}, ${featureMap.features.length} features${problems.length ? `, ${problems.length} problems above` : ", every one with a test"}.`);
  if (problems.length) process.exit(1);
}
