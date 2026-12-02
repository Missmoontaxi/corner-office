# 0007. A candidate enters Compare by matching production on the same run

*Status: accepted Tue 2026-12-01 · Date: 2026-12-01 · Decider: Paula McMahon*

## Context

Admission policy 2026-11-16.2 let a candidate into Compare when it cleared the five must-pass rows (R1, R2, R8, R9, R11) on at least 8 of 10 cases. On Tue 12/1 Gemini 3.8 Flash scored 7 of 10. GPT-6.1 Sol, the production brief model, scored 7 of 10 on the same rows on Thu 10/30. A fixed bar that production itself did not clear says less about a candidate than a comparison with production does.

Two things made the first comparison uneven. Sol's 7 came from an earlier run, not the same one. And the judges differed, because a model never judges itself. Sonnet grades Sol, while Gemini, whose maker has no named judge, is graded by Sonnet and Sol and had to pass both.

Lowering the bar to 7 right after a 7 came in would read as moving the goalposts. Paula wants a visitor to see that Gemini is in the game without the standard bending to fit it.

## Decision

- A candidate enters Compare when it clears all five must-pass rows on at least as many cases as production, on the same suite, in the same run, graded by the judges both models share (Paula, Tue 12/1). `admission.yaml` says `bar: match_production`, version 2026-12-01.1.
- For Gemini against Sol the shared judge is Sonnet. Sol's verdicts on Gemini are recorded beside Sonnet's and shown, and the stricter count where every judge agrees is printed with the verdict. Neither decides.
- Grading now records each judge's verdict on every judged criterion, with the code check folded in. A criterion's own pass is unchanged, so the PR eval gate and the scorecard behave as before.
- The admission run always includes production at its own settings, so the bar is measured, never remembered.
- If the two models share no judge, the gate computer refuses to decide rather than compare across different judges.

## Consequences

- The rerun the same evening, under this rule, scored Gemini 6 of 10 and Sol 8 of 10 on Sonnet. Gemini stays a candidate, shown in the Model drawer with its numbers and the reason it is not in Compare ([run write-up](../evals/2026-12-01-admission-rerun.md)).
- The bar moves with production. If production gets better, so does the bar, and a newer production model raises it for everyone.
- Every admission run costs production's ten briefs and their judging on top of the candidate's, about $0.25 more in briefs.
- A single run is within a case or two of the truth, since one case moved between runs on both models. A tie or a 1-case gap is worth a second run before a decision.
- The judges are still uncalibrated against Paula's labels, and Sonnet and Sol disagreed on six of Gemini's must-pass verdicts in the rerun. Calibration comes before any candidate is admitted on a close margin.

## Note, Wed 2026-12-02. Shown on trial, not admitted

Paula chose to show Gemini to visitors without admitting it. `lib/engine/policy/trial.yaml` lists candidates on trial, with the settings they run at and their latest admission verdict. The morning precompute writes the same day's brief on each one, beside Compare's run, and a failed or unsafe run never blocks the brief. Compare shows it in the measures table only, as a narrow, muted column labeled On trial with its own cost, time, words and code checks, and the verdict in a note under the table (6 of 10 against production's 8). Its brief gets no card, so the two cards stay the admitted pair (Paula, Wed 12/2). Gemini also gets a model card in the Engine Room.

Admission still decides everything that matters. A model on trial never serves a route, never runs in Live Compare, and never takes the backup's place. Clearing this bar is what moves it from the On trial column into Compare proper. The trial run adds about $0.012 to each morning.
