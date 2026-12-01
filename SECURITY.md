# Security

## Secrets table

Every credential this project uses is listed here. If it is not in this table, it should not exist.

| Secret | Lives in | Scope | Cap | Rotation |
|---|---|---|---|---|
| AI Gateway (production) | None. Vercel OIDC | Corner Office project | $45 monthly project budget, $45 prepaid, auto top-up off | Not applicable |
| `AI_GATEWAY_API_KEY` (dev) | Paula's `.env.local` only | Local development | $10 key budget | Expires every 30 days |
| `ANTHROPIC_EVAL_KEY` | GitHub Actions secret | `ci-evals` workspace in the Moontaxi Lab Console org | $15 monthly workspace limit | Expiry set in the Console when the key is made, as a date on its calendar, so pick one about three months out. The first key lasted 30 days. Its replacement went in Tue 11/10, checked with the `direct-models` workflow before the old key was revoked, and expires Wed 2/17/2027. Workload identity federation would remove this stored key |
| `OPENAI_EVAL_KEY` | GitHub Actions secret | Service account in the OpenAI `corner-office-ci` project | $10 hard limit | Expiry set in the OpenAI dashboard when the key is made, as a number of days, so enter 90. The first key lasted 30 days, to Mon 11/16. Its replacement went in Tue 11/10, checked the same way, and expires Mon 2/8/2027. The old key was revoked Tue 11/10 |
| Anthropic BYOK key (`vercel-byok`) | Vercel team AI Gateway BYOK settings | `gateway` workspace in the Moontaxi Lab Console org | $60 monthly workspace limit | 90 days, revocable from the Console |
| `UPSTASH_REDIS_REST_TOKEN` | Paula's `.env.local` for spikes; Vercel environment variables (Sensitive) when the rate limiter ships | One Redis database | $20 monthly budget cap (Upstash's minimum); at the cap the database is rate-limited, not billed | 90 days |
| `CRON_SECRET` | Vercel environment variables (Sensitive), Production only | The precompute cron route only. Vercel Cron sends it as a bearer token; the route fails closed without it | Once-a-day Redis lock, so a replayed call cannot spend twice | 90 days |
| `ALERT_GITHUB_TOKEN` (optional) | Vercel environment variables (Sensitive), Production only | Fine-grained, Issues write on this repo only, for promote-gate alerts. Without it the cron only logs | Not applicable | Expires every 90 days. Regenerated Tue 12/1 and redeployed, so the next one is due about Mon 3/1/2027 |
| Blob snapshot store | None. Vercel OIDC with `BLOB_STORE_ID`, which names the store and is not a secret | `corner-office-snapshots` store only (public reads, writes from the project) | Vercel usage limits and Spend Management | Not applicable. The read-write token was revoked Tue 12/1 |
| `OWNER_SECRET` | Paula's `.env.local` (made by `pnpm owner:link`) and Vercel environment variables (Sensitive), Production only | Paula's owner link. The cookie holds an HMAC of it, never the secret | The owner daily live cap | Rotate by deleting it and rerunning `pnpm owner:link`, which changes the link |
| `LINK_SECRET` | Paula's `.env.local` (made by `pnpm link:secret`) and Vercel environment variables (Sensitive), Production only | Signs personal link tokens, so a forged link never reaches Redis | Each link's envelope inside the $25 monthly visitor cap | Rotating it ends every personal link at once |

No standing text-model key lives in the app. The Anthropic BYOK key is the one capped, listed exception. It lives in Vercel's gateway settings, never in the app, and the app still reaches the gateway through OIDC (spike notes in `docs/spikes/2026-10-14-byok.md`).

## Guards from the first commit

- A gitleaks pre-commit hook blocks staged secrets locally.
- A gitleaks CI job scans the full history on every push and pull request.
- GitHub Actions are pinned to commit SHAs.
- Every response carries `noindex` until the public launch.

## Reporting

Email hello@paulamcmahon.com.
