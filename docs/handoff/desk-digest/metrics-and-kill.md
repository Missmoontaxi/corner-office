# Metrics and kill doc

How we will know the Morning Brief is worth keeping, and when to turn it off. The kill criteria and the cost ceiling are the CEO's office's words and live in `persona/team-sync/handoff.json`, which the room reads, so this page does not copy them. It says how each one is measured today and what is still missing.

## Kill criteria

| Criterion | Measured today | Missing | If it trips |
|---|---|---|---|
| Privacy, one confirmed disclosure | The screen logs every input it sets aside, the output filter logs every address it strips, the gate holds any brief with the planted address, and the MCP leak tests run on every pull request | A way to report and confirm a disclosure from outside the system | `pnpm kill on`, then roll back to the last verified brief (`docs/runbook.md`) |
| Cost, over the per-brief ceiling for two weeks running | Each receipt carries what its run cost | A weekly cost per accepted brief that includes retries and grading, since judge calls are not on the brief's receipt today | Pause the pilot and look at which steps drive the cost |
| Value, at least 20 percent faster to the right decision and owner, with accuracy holding | Nothing yet. The pilot has not started | A two-week timed comparison against reading the inbox and calendar by hand | End the pilot and use the results to shape a second one |

## The handoff questions' numbers

Each question in the handoff names the numbers behind its answer. The room shows them as pending until they are computed. Most of the ones measured today come from the evidence bundle on every release.

| Question | Number | Where it comes from | Today |
|---|---|---|---|
| Q1 | `direct_dependency_count` | `package.json` | Measured |
| Q1 | `exact_pins_ok` | `package.json`, every version exact | Measured |
| Q1 | `models_with_retire_dates` | `no_retire_before` in `models.yaml` | Measured |
| Q2 | `contract_tests_passing` | Unit tests in the evidence bundle | Measured |
| Q2 | `schema_failures_30d` | Thirty days of traces | Not measured yet |
| Q3 | `fallback_rate_30d`, `refusal_rate_30d`, `max_tokens_stops_30d`, `replay_fallbacks_30d` | Thirty days of traces | Not measured yet |
| Q4 | `tests_by_suite` | Unit and browser tests by file in the evidence bundle | Measured |
| Q4 | `engine_line_coverage` | A coverage run over `lib/engine/` | Not measured yet |
| Q4 | `edge_cases_without_test` | Rows marked "No test yet" in `edge-cases.md` | Measured |
| Q5 | `cases_total`, `must_pass_counts_by_vendor` | The rollout scorecard in the evidence bundle | Measured |
| Q5 | `judge_agreement_heldout` | `evals/digest/calibration.md` | Measured |
| Q6 | `traces_30d`, `p50_p95_latency`, `cost_per_brief` | Thirty days of traces. One run's latency and cost are on its receipt today | Per run only |
| Q7 | `promote_gate_failures_30d`, `alerts_opened_30d` | GitHub issues labeled `precompute` | Countable, not yet computed |
| Q7 | `lamp_amber_hours_30d` | The desk lamp's run log, issue #21 | Not built |
| Q8 | `secrets_due_for_rotation` | The secrets table in `SECURITY.md` | Measured by hand |
| Q8 | `last_kill_switch_drill` | `docs/runbook.md` | Tue 11/10 |
| Q9 | `gaps_open`, `gaps_blocking` | `production-gaps.md` | Measured |
| Q10 | `kill_criteria_count`, `kill_criteria_tripped` | `handoff.json`, and this page | Measured, none tripped, since the pilot has not started |

The numbers that need thirty days of traces wait on the thirty-day production view in the gap list.
