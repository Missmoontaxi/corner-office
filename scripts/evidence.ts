// pnpm evidence builds the evidence bundle for a release from the reports CI wrote, then writes bundle.json and
// bundle.md to --out (default evidence-out). The release workflow attaches both to the GitHub Release for every merge
// to main. A report that is missing reads as "did not run", and --strict exits 1 unless every check passed.
//   pnpm evidence --unit unit.json --browser browser.json --gitleaks gitleaks.json --gitleaks-version 8.30.1 [--confidential f,p,q,h] [--out dir] [--strict]
//   pnpm evidence --scan-only   runs only the confidentiality scan and prints four counts as key=value lines
// In CI the scan runs in its own job, the only one that holds the DENYLIST secret, and hands the bundle job its four
// counts through --confidential. GitHub masks a secret's every line anywhere in a job's log, so "Every" in a job that
// held the secret would print as "***ry" and give away a private term. The bundle job never holds it.
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { PUBLIC_TERMS, describe, privateTerms, scan } from "./confidential.mjs";
import { EXCLUDED, browserRun, bundleMarkdown, evalResults, gitleaksFindings, unitRun, verdict, type Bundle } from "../lib/evidence/bundle";
import { checkTestMap, featureMap } from "../lib/evidence/test-map";

const root = process.cwd();
const arg = (name: string) => {
  const i = process.argv.indexOf(`--${name}`);
  return i > 0 ? process.argv[i + 1] : undefined;
};
const readJson = (file?: string): unknown => (file && fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, "utf8")) : null);
const out = arg("out") ?? "evidence-out";
const repo = process.env.GITHUB_SERVER_URL && process.env.GITHUB_REPOSITORY ? `${process.env.GITHUB_SERVER_URL}/${process.env.GITHUB_REPOSITORY}` : "https://github.com/Missmoontaxi/corner-office";

// The confidentiality scan over every tracked text file, the same matcher the pre-commit hook and seed check use.
// A hit is described by file, line and the term's position in its list, never the term.
const TEXT = /\.(json|ya?ml|md|mdx|ts|tsx|mjs|js|css|html|txt|csv)$/i;
function confidentialScan() {
  const tracked = execFileSync("git", ["ls-files", "-z"], { encoding: "utf8" })
    .split("\0")
    .filter((f) => f && TEXT.test(f) && f !== "scripts/confidential.mjs" && fs.existsSync(f));
  const priv = privateTerms();
  const hits = scan(
    tracked.map((f) => [f, fs.readFileSync(f, "utf8")] as [string, string]),
    { privateTerms: priv },
  );
  for (const h of hits) console.error(describe(h));
  return { files: tracked.length, publicTerms: PUBLIC_TERMS.length, privateTerms: priv.length, hits: hits.length };
}

if (process.argv.includes("--scan-only")) {
  const c = confidentialScan();
  console.log(`files=${c.files}\npublic=${c.publicTerms}\nprivate=${c.privateTerms}\nhits=${c.hits}`);
  process.exit(0);
}

// Counts handed over from the scan job, else the scan runs here (locally).
const given = arg("confidential")?.split(",").map(Number);
const confidential = given && given.length === 4 && given.every((n) => Number.isInteger(n) && n >= 0) ? { files: given[0]!, publicTerms: given[1]!, privateTerms: given[2]!, hits: given[3]! } : confidentialScan();

const leaks = gitleaksFindings(readJson(arg("gitleaks")));
const testMapProblems = checkTestMap(featureMap, root);
const partial: Omit<Bundle, "verdict"> = {
  kind: "evidence-bundle",
  version: 1,
  commit: process.env.GITHUB_SHA ?? execFileSync("git", ["rev-parse", "HEAD"], { encoding: "utf8" }).trim(),
  builtAt: new Date().toISOString(),
  tests: { unit: unitRun(readJson(arg("unit")), root), browser: browserRun(readJson(arg("browser")), root) },
  scans: {
    gitleaks: { ran: leaks != null, version: arg("gitleaks-version") ?? "unknown", findings: leaks ?? 0 },
    confidential,
  },
  evals: evalResults(readJson("recordings/scorecard.json"), readJson("recordings/admission-show-day.json")),
  testMap: { features: featureMap.features.length, tests: featureMap.features.reduce((n, f) => n + f.tests.length, 0), problems: testMapProblems },
  excluded: EXCLUDED,
};
const bundle: Bundle = { ...partial, verdict: verdict(partial) };

fs.mkdirSync(out, { recursive: true });
fs.writeFileSync(path.join(out, "bundle.json"), `${JSON.stringify(bundle, null, 2)}\n`);
fs.writeFileSync(path.join(out, "bundle.md"), bundleMarkdown(bundle, repo));
console.log(`Wrote ${out}/bundle.json and bundle.md for ${bundle.commit.slice(0, 7)}. ${bundle.verdict.passed ? "Every check passed." : bundle.verdict.problems.join(". ") + "."}`);
if (process.argv.includes("--strict") && !bundle.verdict.passed) process.exit(1);
