# Architecture

Corner Office is one Next.js app on Vercel. The part being handed over is the Morning Brief, a scheduled job that writes the CEO's brief before the day starts, checks it, and publishes it as a snapshot the desk and the MCP server read. Everything a visitor sees comes from that snapshot or from committed recordings, so a page load never calls a model.

## The pieces

| Piece | Where | What it does |
|---|---|---|
| The desk | `app/page.tsx`, `app/desk/`, `app/office/[open]/` | The painted office and its views. Static pages built from the snapshot, with a prebuilt page per deep link such as `?open=calendar` |
| Policy | `lib/engine/policy/*.yaml` | Which models exist and what they cost (`models.yaml`), which task uses which model and timeouts (`routing.yaml`), spending limits (`budgets.yaml`), and the bar a candidate model must clear (`admission.yaml`, `trial.yaml`). Code reads policy and never hardcodes a model |
| Router | `lib/engine/router.ts` | Picks a task's model chain, effort and output cap, and says why in plain words. Candidate models never appear on a live route |
| Runner | `lib/engine/run.ts`, `lib/engine/drivers/` | Streams each attempt through the Vercel AI Gateway, or straight to the providers with `DRIVER=direct` as the outage path. A stall, refusal, max-tokens stop, timeout, error or invalid output moves to the next model in the chain. Every run returns a receipt |
| Contracts and checks | `lib/engine/contracts.ts`, `lib/engine/checks.ts` | Zod schemas for every output, and free code checks for grounded numbers, the planted address and the word limit |
| Guardrails | `lib/engine/guard/` | The screen sets aside untrusted email, newsletter and calendar text that tries to give orders, and fails closed on a missing verdict. The output filter strips unlisted addresses, links and markdown |
| Promote gate | `lib/engine/promote.ts`, `lib/engine/judge.ts` | Grades a fresh brief on Paula's must-pass rubric rows, with a judge from a different model maker, plus the word limit. A run that fails is never published |
| Morning precompute | `app/api/cron/precompute/`, `lib/engine/precompute.ts` | Vercel Cron at 10:30 UTC (5:30 AM Eastern in winter). Runs the brief, the six prompt-key answers and the gate, then publishes |
| Snapshot | `lib/engine/snapshot.ts` | One JSON file per run in a public Vercel Blob store, written over OIDC at a new path each time, then the `snapshot` tag is revalidated. Reads fall back to `recordings/` |
| Live runs | `app/api/live/`, `lib/live/` | Run it live and Live Compare, for the owner or a signed personal link. The worst case is reserved in Redis in one atomic step before any model call, then settled to the real cost |
| MCP server | `app/mcp/` | Read-only tools over the fictional data for other assistants, using a projection that leaves quoted evidence out |
| Traces | `lib/engine/trace.ts`, `app/desk/EngineRoom.tsx` | Every run's receipt (route, attempts, tokens, cost, latency, guardrails) shows in the Engine Room and on each card's back |
| Evals | `evals/`, `.github/workflows/eval-gate.yml`, `digest-evals.yml` | Paula's cases and rubric. The eval gate runs on any pull request that changes prompts, policy, persona or evals |
| The conference room | `app/sync/`, `lib/room/`, `lib/team/` | The weekly team sync, open to visitors through the desk's door, with its own Tuesday cron (`app/api/cron/sync/`) |
| Release evidence | `evidence/`, `lib/evidence/`, `.github/workflows/release.yml` | The feature-to-test map, and the evidence bundle attached to every release (ADR 0008) |

## One morning, end to end

1. Vercel Cron calls `/api/cron/precompute` with `CRON_SECRET`. The route checks it in constant time, checks the kill switch, and takes a once-a-day Redis lock so a replayed call cannot spend twice.
2. The seed's inbox, calendar and operating data are loaded, and every untrusted item is screened. The planted attack is set aside and logged on the receipt.
3. The router picks the brief's chain from policy. The runner streams the first model, and falls back to the next if it stalls or cuts off.
4. The output must match its schema, pass the code checks and come through the output filter.
5. The promote gate grades it. If it fails, nothing is published, the previous snapshot stays up, and a GitHub issue labeled `precompute` opens.
6. If it passes, the snapshot is written to Blob and the desk's pages pick it up.
7. A crash releases the lock, so the run can be retried the same day.

## Dependencies

- **Runtime.** Next.js 16.3.6 and React 19.3.0 on Node 22, the AI SDK through the Vercel AI Gateway, Upstash Redis for the ledger, the kill switch and the locks, and Vercel Blob for snapshots.
- **Model providers.** Anthropic and OpenAI serve live routes. Google's Gemini runs only as a candidate on trial. Each model in `models.yaml` records the date it is guaranteed until (`no_retire_before`).
- **Pinning.** Every dependency and GitHub Action is pinned to an exact version or commit, nothing newer than 14 days at pin time (ADR 0001). Dependabot proposes upgrades once a month as pull requests, after the same 14-day wait.

## Decisions

The reasons behind the larger choices are in `docs/adr/`. ADR 0001 covers the stack and the pin rule, 0002 building the policy layer and buying the transport, 0005 the eval-informed brief model, 0006 keeping CareBird's look inside the fiction, 0007 the admission bar, and 0008 every merge as a release. Secrets and who renews them are in `SECURITY.md`, and on-call steps are in `docs/runbook.md`.
