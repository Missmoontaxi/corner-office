// The feature-to-test map (issue 18). Every feature names the tests that cover it, and checkTestMap fails when a
// feature has no test, names a test that does not exist, or a test file covers no feature. The map lives in
// evidence/features.json, and docs/handoff/desk-digest/test-map.md is written from it by pnpm evidence:map.
import fs from "node:fs";
import path from "node:path";
import { z } from "zod";
import data from "../../evidence/features.json";

export const TEST_MAP_DOC = "docs/handoff/desk-digest/test-map.md";
// Where tests live. Vitest reads lib, scripts and evals, and Playwright reads tests.
const TEST_DIRS = ["lib", "scripts", "evals", "tests"];

const Copy = z.string().min(1).refine((s) => !/[–—]/.test(s), "contains an em or en dash");
const TestRef = z.object({ file: z.string().min(1), name: z.string().min(1).optional() });
export const FeatureMap = z.object({
  note: z.string(),
  areas: z.record(z.string(), Copy),
  // An empty test list parses, so the check can name the feature instead of failing on shape.
  features: z.array(z.object({ id: z.string().regex(/^[a-z]+\.[a-z_]+$/), area: z.string(), title: Copy, tests: z.array(TestRef) })),
});
export type FeatureMap = z.infer<typeof FeatureMap>;
export type TestRef = z.infer<typeof TestRef>;

export const featureMap: FeatureMap = FeatureMap.parse(data);

export type TestKind = "unit" | "browser" | "eval";
export const kindOf = (file: string): TestKind => (/\.spec\.tsx?$/.test(file) ? "browser" : /\.test\.tsx?$/.test(file) ? "unit" : "eval");
const isTestFile = (file: string) => kindOf(file) !== "eval";

// The titles of every describe, it and test call in a file, as written. A template title keeps its ${...} parts, so
// "${width}x${height} shuffles both frames" names the test that runs once per size.
const TITLE = /\b(?:describe|it|test)(?:\.each\([^)]*\))?\(\s*(["'`])((?:\\.|(?!\1)[^\\])*)\1/g;
export function titlesIn(text: string): string[] {
  return [...text.matchAll(TITLE)].map((m) => m[2]!.replace(/\\(.)/g, "$1"));
}

// Every test file under the test folders, relative to root, skipping dependencies and build output.
export function testFiles(root: string): string[] {
  const out: string[] = [];
  const walk = (rel: string) => {
    const abs = path.join(root, rel);
    if (!fs.existsSync(abs)) return;
    for (const e of fs.readdirSync(abs, { withFileTypes: true })) {
      if (e.name === "node_modules" || e.name.startsWith(".")) continue;
      const child = path.posix.join(rel, e.name);
      if (e.isDirectory()) walk(child);
      else if (isTestFile(child)) out.push(child);
    }
  };
  TEST_DIRS.forEach(walk);
  return out.sort();
}

// Problems with the map, in plain sentences. An empty list means every feature has a test that exists and every
// test file covers a feature.
export function checkTestMap(map: FeatureMap, root: string): string[] {
  const problems: string[] = [];
  const titles = new Map<string, string[]>();
  const titlesOf = (file: string) => {
    if (!titles.has(file)) titles.set(file, titlesIn(fs.readFileSync(path.join(root, file), "utf8")));
    return titles.get(file)!;
  };
  const seen = new Set<string>();
  for (const f of map.features) {
    if (seen.has(f.id)) problems.push(`${f.id} appears twice`);
    seen.add(f.id);
    if (!map.areas[f.area]) problems.push(`${f.id} is in area ${f.area}, which the map does not list`);
    if (!f.tests.length) problems.push(`${f.id} has no test`);
    for (const t of f.tests) {
      if (!fs.existsSync(path.join(root, t.file))) {
        problems.push(`${f.id} names ${t.file}, which does not exist`);
        continue;
      }
      if (!isTestFile(t.file)) {
        if (!fs.statSync(path.join(root, t.file)).size) problems.push(`${f.id} names ${t.file}, which is empty`);
        continue;
      }
      if (!t.name) problems.push(`${f.id} names ${t.file} without a test title`);
      else if (!titlesOf(t.file).includes(t.name)) problems.push(`${f.id} names a test that ${t.file} does not have, "${t.name}"`);
    }
  }
  const named = new Set(map.features.flatMap((f) => f.tests.map((t) => t.file)));
  for (const file of testFiles(root)) if (!named.has(file)) problems.push(`${file} covers no feature in the map`);
  return problems;
}

const KIND_LABEL: Record<TestKind, string> = { unit: "Unit", browser: "Browser", eval: "Eval" };

// The map as a page for the handoff package. Written by pnpm evidence:map and checked for freshness by a test.
export function testMapMarkdown(map: FeatureMap): string {
  const refs = map.features.flatMap((f) => f.tests);
  const count = (k: TestKind) => refs.filter((t) => kindOf(t.file) === k).length;
  const lines = [
    "# Feature-to-test map",
    "",
    "*Written by `pnpm evidence:map` from `evidence/features.json`. Edit the JSON, not this page.*",
    "",
    `${map.features.length} features, each covered by at least one test. ${count("unit")} unit tests, ${count("browser")} browser tests and ${count("eval")} eval ${count("eval") === 1 ? "suite" : "suites"}, named by file and title. The build fails when a feature has no test, names a test that does not exist, or a test file covers no feature.`,
  ];
  for (const [area, label] of Object.entries(map.areas)) {
    const features = map.features.filter((f) => f.area === area);
    if (!features.length) continue;
    lines.push("", `## ${label}`);
    for (const f of features) {
      lines.push("", `### ${f.title}`, "", `\`${f.id}\``, "");
      for (const t of f.tests) lines.push(`- ${KIND_LABEL[kindOf(t.file)]}, \`${t.file}\`${t.name ? `, ${t.name.replace(/\$\{/g, "\\${")}` : ""}`);
    }
  }
  return `${lines.join("\n")}\n`;
}
