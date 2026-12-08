# Production gap list

What is not production-ready in the Morning Brief job, and which gaps block approval. The CEO's office asks for approval with conditions (Q9 in the handoff), and the three conditions it named are the blocking rows here. Everything else is open work that does not stop the handover.

## Blocking

| Gap | Today | Done when |
|---|---|---|
| Someone owns the morning run and gets the alert | A held or failed run opens a GitHub issue, which reaches the builder only. If the cron never starts, nothing alerts at all | A named person on the receiving team is alerted by an agreed time whenever a fresh brief is missing, including when the job never started |
| A wrong cost or a missing source fails a receipt test | Receipts carry the cost and sources, but no test fails a receipt whose cost is wrong or whose source is missing | A test fails the build on either |
| A missed provider callback reaches a named person | The household agent is not built in this repo | When the household agent misses a provider callback, a named person hears about it while the booking stays unconfirmed |

## Open, not blocking

| Gap | Today | Next step |
|---|---|---|
| Failure paths without a test | Chain fallback in the runner, every model failing in the cron, the once-a-day lock, Redis down and the Blob fallback have no test (see `edge-cases.md`) | Add a test for each, starting with chain fallback |
| No outage rehearsal | The direct-driver path is checked in CI, but a full outage has never been run end to end | Rehearse one together before handoff, as the Q4 answer says |
| No direct provider keys in production | `DRIVER=direct` works in CI only | Add production keys with their own limits, then record them in `SECURITY.md` |
| No tested rollback of a bad brief | Readers take the newest snapshot file, so removing a bad file should roll back, but this is unrehearsed | Rehearse it, then write the steps into `docs/runbook.md` |
| No thirty-day production view | Each brief's receipt shows its route, cost and latency, but traces are not kept for thirty days in production | Store traces for thirty days and show p50, p95 and cost per brief over that window |
| Evals spend the production model budget | Evals and the site share one AI Gateway team budget, so an eval run once used up the site's money | A separate eval budget or key |
| Judges not calibrated | The rollout scorecard marks the judges as not yet calibrated against the CEO's office's labels | Calibrate, then record the agreement on the scorecard |
| Vercel Cron Jobs is a legacy feature | Both crons run on it, and Vercel now recommends Schedules | Move to Schedules with a guard so preview branches never run the paid jobs |
| A stored Anthropic key in CI | The eval workflows use a stored key | Issue #34, workload identity federation |
| Actions still on Node 20 | Some pinned actions target Node 20 | Issue #35 |
