// The evidence bundle (issue 18). Every release, which is every merge to main, carries one. It records what the
// release was checked against, the unit and browser tests, the secret and confidentiality scans, the latest eval run
// and the feature-to-test map, as counts and test titles. It never copies a repo file, so nothing from
// persona/team-sync/crm/** (which carries the planted note) or any seed text can reach it.
import { z } from "zod";

export const EXCLUDED = ["persona/team-sync/crm/**"];

export type TestRun = { ran: boolean; files: number; tests: number; passed: number; failed: number; skipped: number; failures: string[]; bySuite: { file: string; tests: number; passed: number }[] };
const NOT_RUN: TestRun = { ran: false, files: 0, tests: 0, passed: 0, failed: 0, skipped: 0, failures: [], bySuite: [] };

// Paths in a report are absolute on the runner. The bundle keeps them relative to the repo.
const relative = (file: string, root: string) => (file.startsWith(root) ? file.slice(root.length).replace(/^\/+/, "") : file);
const bySuite = (rows: { file: string; ok: boolean }[]) => {
  const m = new Map<string, { file: string; tests: number; passed: number }>();
  for (const r of rows) {
    const s = m.get(r.file) ?? { file: r.file, tests: 0, passed: 0 };
    s.tests += 1;
    if (r.ok) s.passed += 1;
    m.set(r.file, s);
  }
  return [...m.values()].sort((a, b) => a.file.localeCompare(b.file));
};

// Vitest's JSON reporter, which follows Jest's shape.
const VitestJson = z.object({
  testResults: z.array(z.object({ name: z.string(), assertionResults: z.array(z.object({ status: z.string(), fullName: z.string().optional(), title: z.string() })) })),
});
export function unitRun(report: unknown, root: string): TestRun {
  if (report == null) return NOT_RUN;
  const r = VitestJson.parse(report);
  const rows = r.testResults.flatMap((f) => f.assertionResults.map((a) => ({ file: relative(f.name, root), status: a.status, title: a.fullName ?? a.title })));
  const skipped = rows.filter((x) => x.status === "skipped" || x.status === "pending" || x.status === "todo").length;
  const failed = rows.filter((x) => x.status === "failed");
  return {
    ran: true,
    files: r.testResults.length,
    tests: rows.length,
    passed: rows.filter((x) => x.status === "passed").length,
    failed: failed.length,
    skipped,
    failures: failed.map((x) => `${x.file}, ${x.title}`),
    bySuite: bySuite(rows.map((x) => ({ file: x.file, ok: x.status === "passed" }))),
  };
}

// Playwright's JSON reporter. A test that passed on retry counts as passed and is not hidden, since flaky shows in
// its status.
type PwSuite = { file?: string; specs?: { title: string; file?: string; tests: { status: string }[] }[]; suites?: PwSuite[] };
const PwJson = z.object({ config: z.object({ rootDir: z.string().optional() }).optional(), suites: z.array(z.any()) });
export function browserRun(report: unknown, root: string): TestRun {
  if (report == null) return NOT_RUN;
  const r = PwJson.parse(report);
  // Playwright names spec files relative to its test folder, so they are joined back onto it first.
  const testDir = r.config?.rootDir;
  const fileOf = (f: string) => relative(testDir && !f.startsWith("/") ? `${testDir.replace(/\/+$/, "")}/${f}` : f, root);
  const rows: { file: string; title: string; status: string }[] = [];
  const walk = (s: PwSuite, file: string) => {
    for (const spec of s.specs ?? []) for (const t of spec.tests) rows.push({ file: fileOf(spec.file ?? file), title: spec.title, status: t.status });
    for (const child of s.suites ?? []) walk(child, child.file ?? file);
  };
  for (const s of r.suites as PwSuite[]) walk(s, s.file ?? "");
  const ok = (status: string) => status === "expected" || status === "flaky";
  const failed = rows.filter((x) => x.status === "unexpected");
  return {
    ran: true,
    files: new Set(rows.map((x) => x.file)).size,
    tests: rows.length,
    passed: rows.filter((x) => ok(x.status)).length,
    failed: failed.length,
    skipped: rows.filter((x) => x.status === "skipped").length,
    failures: failed.map((x) => `${x.file}, ${x.title}`),
    bySuite: bySuite(rows.map((x) => ({ file: x.file, ok: ok(x.status) }))),
  };
}

// The scans record counts only. Gitleaks runs redacted, and the bundle keeps the number of findings, never a finding.
export type Scans = {
  gitleaks: { ran: boolean; version: string; findings: number };
  confidential: { files: number; publicTerms: number; privateTerms: number; hits: number };
};
export const gitleaksFindings = (report: unknown) => (report == null ? null : z.array(z.unknown()).parse(report).length);

// The latest eval run and admission run, as committed. Evals call paid models, so a release reuses the last run
// rather than starting one. The eval gate runs on pull requests that change the prompts, policy, persona or evals.
const Scorecard = z.object({
  runAt: z.string(),
  cases: z.number(),
  judgesCalibrated: z.boolean(),
  models: z.array(z.object({ model: z.string(), role: z.string().optional(), graded: z.number(), costPerBriefUsd: z.number().nullable().optional(), criteria: z.array(z.object({ id: z.string(), mustPass: z.boolean(), passed: z.number() })) })),
});
const Admission = z.object({ runAt: z.string(), policyVersion: z.string(), candidate: z.string(), incumbent: z.string(), summary: z.object({ cases: z.number(), mustPassRows: z.number(), clearedCases: z.number(), barCases: z.number(), admitted: z.boolean() }) });
export function evalResults(scorecard: unknown, admission: unknown) {
  const s = Scorecard.parse(scorecard);
  const a = Admission.parse(admission);
  return {
    scorecard: {
      runAt: s.runAt,
      cases: s.cases,
      judgesCalibrated: s.judgesCalibrated,
      models: s.models.map((m) => ({ model: m.model, role: m.role ?? null, graded: m.graded, costPerBriefUsd: m.costPerBriefUsd ?? null, mustPass: m.criteria.filter((c) => c.mustPass).map((c) => ({ id: c.id, passed: c.passed })) })),
    },
    admission: { runAt: a.runAt, policyVersion: a.policyVersion, candidate: a.candidate, incumbent: a.incumbent, ...a.summary },
  };
}
export type EvalResults = ReturnType<typeof evalResults>;

export type Bundle = {
  kind: "evidence-bundle";
  version: 1;
  commit: string;
  builtAt: string;
  tests: { unit: TestRun; browser: TestRun };
  scans: Scans;
  evals: EvalResults;
  testMap: { features: number; tests: number; problems: string[] };
  excluded: string[];
  verdict: { passed: boolean; problems: string[] };
};

// What failed or did not run, in plain sentences. A bundle passes only when every part ran and every check is clean.
export function verdict(b: Omit<Bundle, "verdict">): Bundle["verdict"] {
  const problems: string[] = [];
  for (const [label, run] of [["Unit tests", b.tests.unit], ["Browser tests", b.tests.browser]] as const) {
    if (!run.ran) problems.push(`${label} did not run`);
    else if (run.failed) problems.push(`${label} had ${run.failed} failing`);
    else if (!run.tests) problems.push(`${label} ran no tests`);
  }
  if (!b.scans.gitleaks.ran) problems.push("The secret scan did not run");
  else if (b.scans.gitleaks.findings) problems.push(`The secret scan found ${b.scans.gitleaks.findings}`);
  if (b.scans.confidential.hits) problems.push(`The confidentiality scan had ${b.scans.confidential.hits} hits`);
  if (!b.scans.confidential.privateTerms) problems.push("The confidentiality scan had no private terms to check");
  if (b.testMap.problems.length) problems.push(`The test map has ${b.testMap.problems.length} problems`);
  return { passed: !problems.length, problems };
}

const day = (iso: string) => iso.slice(0, 10);
const usd = (v: number | null) => (v == null ? "no cost" : `$${v.toFixed(4)} a brief`);
const runLine = (label: string, r: TestRun) => (r.ran ? `- ${label}, ${r.passed} of ${r.tests} passed across ${r.files} files${r.skipped ? `, ${r.skipped} skipped` : ""}${r.failed ? `, ${r.failed} failed` : ""}` : `- ${label}, did not run`);

// The bundle as the release notes. Plain words, counts first, failures named.
export function bundleMarkdown(b: Bundle, repo: string): string {
  const s = b.evals.scorecard;
  const a = b.evals.admission;
  const sha = b.commit.slice(0, 7);
  const lines = [
    `Evidence bundle for commit [\`${sha}\`](${repo}/commit/${b.commit}), built ${b.builtAt.replace("T", " ").slice(0, 16)} UTC.`,
    "",
    b.verdict.passed ? "**Every check passed.**" : `**${b.verdict.problems.length} ${b.verdict.problems.length === 1 ? "check needs" : "checks need"} attention.** ${b.verdict.problems.join(". ")}.`,
    "",
    "## Tests",
    "",
    runLine("Unit", b.tests.unit),
    runLine("Browser, the viewport matrix and the open room", b.tests.browser),
    ...[...b.tests.unit.failures, ...b.tests.browser.failures].map((f) => `  - Failed, ${f}`),
    `- Feature-to-test map, ${b.testMap.features} features, every one with a test${b.testMap.problems.length ? `, except ${b.testMap.problems.length} problems` : ""}. [The map](${repo}/blob/${b.commit}/docs/handoff/desk-digest/test-map.md)`,
    "",
    "## Scans",
    "",
    `- Secret scan, gitleaks ${b.scans.gitleaks.version} over the full history, ${b.scans.gitleaks.ran ? `${b.scans.gitleaks.findings} findings` : "did not run"}`,
    `- Confidentiality scan, ${b.scans.confidential.files} files against ${b.scans.confidential.publicTerms} public and ${b.scans.confidential.privateTerms} private terms, ${b.scans.confidential.hits} hits`,
    "",
    "## Evals",
    "",
    `Evals call paid models, so a release carries the latest committed run rather than starting one. The eval gate runs on every pull request that changes the prompts, the routing policy, the persona or the evals.`,
    "",
    `- Rollout scorecard, ${s.cases} cases, run ${day(s.runAt)}, judges ${s.judgesCalibrated ? "calibrated" : "not yet calibrated against Paula's labels"}`,
    ...s.models.map((m) => `  - ${m.model}${m.role ? ` (${m.role})` : ""}, ${m.graded} of ${s.cases} graded, ${usd(m.costPerBriefUsd)}, must-pass rows ${m.mustPass.map((r) => `${r.id} ${r.passed}`).join(", ")}`),
    `- Admission run, ${a.candidate} against ${a.incumbent}, run ${day(a.runAt)}, policy ${a.policyVersion}, cleared ${a.clearedCases} of ${a.cases} against a bar of ${a.barCases}, ${a.admitted ? "admitted" : "not admitted"}`,
    "",
    `The bundle holds results only, never repo files, so nothing under ${b.excluded.map((e) => `\`${e}\``).join(", ")} can reach it. The full record is \`bundle.json\` on this release.`,
  ];
  return `${lines.join("\n")}\n`;
}
