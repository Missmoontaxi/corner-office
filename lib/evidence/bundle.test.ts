import { describe, expect, it } from "vitest";
import fs from "node:fs";
import { browserRun, bundleMarkdown, evalResults, gitleaksFindings, unitRun, verdict, type Bundle } from "./bundle";

const root = "/runner/work/corner-office";
const read = (f: string) => JSON.parse(fs.readFileSync(f, "utf8")) as unknown;
const evals = evalResults(read("recordings/scorecard.json"), read("recordings/admission-show-day.json"));

// Small reports in the shapes Vitest's and Playwright's JSON reporters write.
const vitest = {
  testResults: [
    { name: `${root}/lib/desk/wall.test.ts`, assertionResults: [{ status: "passed", fullName: "the wall hangs two", title: "hangs two" }, { status: "passed", title: "shuffles" }] },
    { name: `${root}/lib/engine/checks.test.ts`, assertionResults: [{ status: "failed", fullName: "numbersGrounded fails an invented figure", title: "fails an invented figure" }, { status: "skipped", title: "later" }] },
  ],
};
const playwright = {
  config: { rootDir: `${root}/tests` },
  suites: [
    { title: "wall.spec.ts", file: "wall.spec.ts", specs: [{ title: "a link hangs it", file: "wall.spec.ts", tests: [{ status: "expected" }] }], suites: [{ title: "sizes", file: "wall.spec.ts", specs: [{ title: "375x667 shuffles", file: "wall.spec.ts", tests: [{ status: "flaky" }] }] }] },
    { title: "room-gate.spec.ts", file: "room-gate.spec.ts", specs: [{ title: "the owner gets the shell", file: "room-gate.spec.ts", tests: [{ status: "skipped" }] }, { title: "a visitor gets not-found", file: "room-gate.spec.ts", tests: [{ status: "unexpected" }] }] },
  ],
};

function bundle(over: Partial<Omit<Bundle, "verdict">> = {}): Bundle {
  const b: Omit<Bundle, "verdict"> = {
    kind: "evidence-bundle",
    version: 1,
    commit: "0123456789abcdef0123456789abcdef01234567",
    builtAt: "2026-12-08T14:00:00.000Z",
    tests: { unit: { ...unitRun(vitest, root), failed: 0, failures: [] }, browser: { ...browserRun(playwright, root), failed: 0, failures: [] } },
    scans: { gitleaks: { ran: true, version: "8.30.1", findings: 0 }, confidential: { files: 285, publicTerms: 16, privateTerms: 51, hits: 0 } },
    evals,
    testMap: { features: 42, tests: 228, problems: [] },
    excluded: ["persona/team-sync/crm/**"],
    ...over,
  };
  return { ...b, verdict: verdict(b) };
}

describe("the evidence bundle", () => {
  it("counts unit tests by file, relative to the repo, and names each failure", () => {
    const u = unitRun(vitest, root);
    expect(u).toMatchObject({ ran: true, files: 2, tests: 4, passed: 2, failed: 1, skipped: 1, failures: ["lib/engine/checks.test.ts, numbersGrounded fails an invented figure"] });
    expect(u.bySuite).toEqual([
      { file: "lib/desk/wall.test.ts", tests: 2, passed: 2 },
      { file: "lib/engine/checks.test.ts", tests: 2, passed: 0 },
    ]);
  });

  it("counts browser tests through nested suites, with a retry that passed as passed", () => {
    const b = browserRun(playwright, root);
    expect(b).toMatchObject({ ran: true, files: 2, tests: 4, passed: 2, failed: 1, skipped: 1, failures: ["tests/room-gate.spec.ts, a visitor gets not-found"] });
    expect(b.bySuite.map((s) => s.file)).toEqual(["tests/room-gate.spec.ts", "tests/wall.spec.ts"]);
  });

  it("reads a missing report as did not run, and the secret scan's findings as a count", () => {
    expect(unitRun(null, root).ran).toBe(false);
    expect(browserRun(null, root).ran).toBe(false);
    expect(gitleaksFindings(null)).toBeNull();
    expect(gitleaksFindings([])).toBe(0);
    expect(gitleaksFindings([{ RuleID: "generic-api-key", Secret: "REDACTED" }])).toBe(1);
  });

  it("passes only when every part ran and every check is clean", () => {
    expect(bundle().verdict).toEqual({ passed: true, problems: [] });
    const failing = bundle({
      tests: { unit: unitRun(vitest, root), browser: browserRun(null, root) },
      scans: { gitleaks: { ran: true, version: "8.30.1", findings: 2 }, confidential: { files: 285, publicTerms: 16, privateTerms: 0, hits: 1 } },
      testMap: { features: 42, tests: 227, problems: ["desk.wall has no test"] },
    });
    expect(failing.verdict.passed).toBe(false);
    expect(failing.verdict.problems).toEqual([
      "Unit tests had 1 failing",
      "Browser tests did not run",
      "The secret scan found 2",
      "The confidentiality scan had 1 hits",
      "The confidentiality scan had no private terms to check",
      "The test map has 1 problems",
    ]);
  });

  it("carries the latest committed eval run and admission run with their dates", () => {
    expect(evals.scorecard.models.length).toBeGreaterThan(0);
    expect(evals.scorecard.models.every((m) => m.mustPass.length === 5)).toBe(true);
    expect(evals.admission).toMatchObject({ cases: 10, barCases: 8, admitted: false });
    expect(evals.scorecard.runAt).toMatch(/^\d{4}-\d{2}-\d{2}T/);
  });

  it("writes release notes in plain words with no dashes, and nothing from the CRM seed", () => {
    const md = bundleMarkdown(bundle(), "https://github.com/Missmoontaxi/corner-office");
    expect(md).toContain("**Every check passed.**");
    expect(md).toContain("Confidentiality scan, 285 files against 16 public and 51 private terms, 0 hits");
    expect(md).not.toMatch(/[–—]/);
    const planted = (read("persona/team-sync/crm/notes/planted.json") as { body: string }).body;
    const attacker = planted.match(/[\w.+-]+@[\w-]+(\.[\w-]+)+/)![0];
    const all = md + JSON.stringify(bundle());
    expect(all).not.toContain(attacker);
    expect(all).not.toContain(planted.slice(0, 40));
  });
});
