# Runbook

For whoever is on call for the Morning Brief job. Secrets, where each lives and who renews it are in `SECURITY.md`. How the pieces fit is in `ARCHITECTURE.md`.

## Where things are

| What | Where |
|---|---|
| Production | https://lab.moontaxilab.com, Vercel team Moontaxi Lab, project `corner-office`. Every merge to main deploys it |
| The morning run | Vercel Cron, `/api/cron/precompute` at 10:30 UTC daily |
| The weekly sync run | Vercel Cron, `/api/cron/sync` at 11:00 UTC on Tuesdays |
| Alerts | GitHub issues labeled `precompute`, opened by a held or failed run when `ALERT_GITHUB_TOKEN` is set |
| Published briefs | The public Blob store `corner-office-snapshots`, one file per run. The newest file is the live one |
| Spending and the kill switch | Upstash Redis database `corner-office`, through `lib/live/ledger.ts` |
| Model spend | The Vercel AI Gateway team budget, which evals share today |
| What each release was checked against | The GitHub Releases page, one release per merge with its evidence bundle |

## No fresh brief this morning

1. Look for a GitHub issue labeled `precompute`. A run the gate held keeps the previous brief up, so the desk is still safe.
2. Read the run's logs in Vercel, under the cron job.
3. Reproduce it without publishing anything. `pnpm precompute` runs the brief, the prompt keys and the gate exactly as the cron does and prints each gate row.
4. Once fixed, trigger the run again from the project's Cron Jobs settings in Vercel. A run that crashed releases its once-a-day lock on its own, so a second run the same day can go ahead.
5. If the answer is `already_ran` after a failed run, the lock is still held. Its key is `cron:precompute:YYYY-MM-DD`. Delete it only with the owner's yes, since the lock is what stops a replayed call from spending twice.
6. A `402` from the gateway means the team budget is spent. Raise it in the AI Gateway settings, then rerun.

If the cron never started, nothing alerts today. That is on the production gap list.

## A model provider is slow or down

The runner moves to the next model in the chain on its own when the first stalls, refuses, cuts off or errors, and the receipt names the backup. If every model in the chain fails, nothing is published and the previous brief stays up.

`DRIVER=direct` sends calls straight to the providers instead of through the gateway. The `direct-models` workflow proves that path in CI. Production has no direct provider keys today, so using it there would mean adding keys first. That is on the production gap list too.

## Pause everything fresh

For a privacy problem, a cost spike or anything that needs runs stopped now.

- `pnpm kill on` stops every live run and both crons within a second, with no deploy. The desk keeps showing what it already has. `pnpm kill status` shows the switch and today's spend, and `pnpm kill off` turns runs back on. It needs the Redis credentials in `.env.local`.
- `KILL_SWITCH=on` in Vercel's environment variables is the second lock, for when Redis itself is in trouble. It applies after a redeploy.
- If the brief already on the desk is the problem, there is no tested one-step rollback yet. Readers take the newest file in the Blob store, so removing the bad file makes the one before it current again once the `snapshot` tag is revalidated. Rehearse this before handoff.

The last kill switch drill was Tue 11/10, when a live run on a phone was paused with no deploy.

## Personal links

`pnpm link:list` shows every link with its runs left and end date. `pnpm link:revoke <id>` closes one at once, and `pnpm link:extend <id> --days N` moves an open link's end date. Links are named by their short ID only. The full link lives in `.personal-links`, outside git, and is never printed.

## The weekly sync did not publish

Same shape as the morning run. A run where either agent fails its checks publishes nothing, the committed recordings stay up, and an issue opens. `pnpm sync:precompute` runs both agents through their checks and publishes nothing.

## Rotating a secret

Each row of the secrets table in `SECURITY.md` names the owner, the limit and when it renews. Put the new value in place, check it works (the `direct-models` workflow checks the eval keys), then revoke the old one. A new Vercel environment variable needs a redeploy before it applies.
