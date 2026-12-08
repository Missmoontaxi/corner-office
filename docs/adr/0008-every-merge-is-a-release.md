# 0008. Every merge to main is a release with an evidence bundle

*Status: accepted Mon 2026-12-07 · Date: 2026-12-07 · Decider: Paula McMahon*

## Context

Issue 18 asks that every release carry a bundle of what it was checked against, with a map from each feature to the tests that cover it. The repo had no releases or tags. Every merge to main deploys production, so a deploy happens without anything marking it as a release.

## Decision

- Every merge to main is a release (Paula, Mon 12/7). The `release` workflow builds the evidence bundle for the merged commit and publishes a GitHub Release tagged `release-YYYY-MM-DD-<sha7>`, with `bundle.json` and `bundle.md` attached and the bundle as its notes.
- The bundle holds the unit and browser test results, the secret scan over the full history, the confidentiality scan over every tracked text file, the latest committed eval scorecard and admission run with their dates, and the feature-to-test map's coverage. It holds counts and test titles only, never a repo file, so nothing from `persona/team-sync/crm/**` can reach it.
- Evals are not rerun for a release, since they call paid models. The eval gate already runs on every pull request that changes the prompts, the routing policy, the persona or the evals.
- A failed check still publishes, with the failure named in the bundle, and the workflow run turns red.
- `evidence/features.json` maps each feature to its tests, and the build fails when a feature has no test, names a test that does not exist, or a test file covers no feature.

## Consequences

The Releases page becomes the audit log of what reached production, some days with several releases. The workflow reruns the tests that CI already ran on main, a few minutes of free Actions time on a public repo. A new test file has to be placed in the feature map before it can merge.
