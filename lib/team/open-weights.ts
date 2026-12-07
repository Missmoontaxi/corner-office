// Item 3's evidence and the gate scorecard, read from a recorded eval run rather than written by hand (#29 part 4).
// `recordings/admission-show-day.json` is the committed snapshot the room shows, the open-weight pattern of the
// Engine Room's `recordings/scorecard.json`. `pnpm sync:admission <results.json>` regenerates it from a live run.
// gpt-oss-120b was not admitted (Conference room spec 7.7), so the sandbox does not start.
import { z } from "zod";
import raw from "../../recordings/admission-show-day.json";

const Scorecard = z.object({
  model: z.string(),
  role: z.enum(["primary", "fallback", "candidate", "compare", "other"]),
  graded: z.number().int(),
  ungraded: z.array(z.object({ case: z.string(), reason: z.string() })),
  costPerBriefUsd: z.number().nullable(),
  criteria: z
    .array(z.object({ id: z.string(), label: z.string(), mustPass: z.boolean(), checkedBy: z.string(), passed: z.number().int() }))
    .min(1),
});

export const OpenWeightsRecord = z.object({
  kind: z.literal("open-weights-admission"),
  runAt: z.string(),
  report: z.string(),
  policyVersion: z.string(),
  candidate: z.string(),
  incumbent: z.string(),
  judge: z.string(),
  judgesCalibrated: z.boolean(),
  summary: z.object({
    cases: z.number().int(),
    mustPassRows: z.number().int(),
    clearedCases: z.number().int(),
    barCases: z.number().int(),
    admitted: z.boolean(),
  }),
  scorecard: Scorecard,
});
export type OpenWeightsRecord = z.infer<typeof OpenWeightsRecord>;

export const openWeights = OpenWeightsRecord.parse(raw);

// The slim summary the chief of staff agent reads and each item 3 preset answer draws its numbers from. Its fields
// and values are unchanged from the hand-written constant this replaced, so the recorded COS run stays valid.
export const ADMISSION = {
  candidate: openWeights.candidate,
  report: openWeights.report,
  cases: openWeights.summary.cases,
  must_pass_rows: openWeights.summary.mustPassRows,
  cleared_cases: openWeights.summary.clearedCases,
  bar_cases: openWeights.summary.barCases,
  admitted: openWeights.summary.admitted,
} as const;
