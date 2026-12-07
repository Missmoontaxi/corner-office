// Item 3's admission result, as the gate computer reported it (docs/evals/2026-12-01-candidates-admission.md).
// gpt-oss-120b was not admitted, so the sandbox does not start (Conference room spec 7.7). Part 4 replaces these
// numbers with the evidence and the gate scorecard read from the eval runs themselves.
export const ADMISSION = {
  candidate: "gpt-oss-120b",
  report: "docs/evals/2026-12-01-candidates-admission.md",
  cases: 10,
  must_pass_rows: 5,
  cleared_cases: 2,
  bar_cases: 8,
  admitted: false,
} as const;
