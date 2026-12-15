# Feature-to-test map

*Written by `pnpm evidence:map` from `evidence/features.json`. Edit the JSON, not this page.*

43 features, each covered by at least one test. 223 unit tests, 14 browser tests and 1 eval suite, named by file and title. The build fails when a feature has no test, names a test that does not exist, or a test file covers no feature.

## The desk

### The wall hangs a random pair, shuffles, and links each piece

`desk.wall`

- Unit, `lib/desk/wall.test.ts`, hangs two different pieces and never a top-only piece below
- Unit, `lib/desk/wall.test.ts`, uses every piece over many visits
- Unit, `lib/desk/wall.test.ts`, changes both frames on a shuffle
- Unit, `lib/desk/wall.test.ts`, hangs a linked piece in its home frame
- Unit, `lib/desk/wall.test.ts`, gives every piece its own link
- Unit, `lib/desk/wall.test.ts`, has a frame copy and a full copy for every piece, and every placard field
- Browser, `tests/wall.spec.ts`, \${width}x\${height} shuffles both frames from the placard
- Browser, `tests/wall.spec.ts`, a link to a piece hangs it in its home frame

### Deep links such as ?open=calendar serve prebuilt pages

`desk.deep_links`

- Unit, `lib/desk/shared.test.ts`, rewrites exactly the names that have prebuilt pages

### The City and Country window switch, remembered per visitor

`desk.window_view`

- Unit, `lib/desk/view.test.ts`, lets the address win, then the visitor's cookie, then the link's default, then Country
- Unit, `lib/desk/view.test.ts`, ignores anything but the two values
- Unit, `lib/desk/view.test.ts`, reads and writes only its own cookie
- Browser, `tests/window-view.spec.ts`, \${width}x\${height} switches to City and remembers it
- Browser, `tests/window-view.spec.ts`, ?view=country in the address wins over a saved City cookie

### Every hotspot fits and stays tappable at every viewport size, office and room

`desk.layout`

- Browser, `tests/viewport.spec.ts`, \${bench} \${width}x\${height} (\${label})
- Browser, `tests/viewport.spec.ts`, \${view} at \${width}x\${height}

### A run's cost compared with a cup of coffee

`desk.coffee`

- Unit, `lib/desk/shared.test.ts`, prices a cup from the BLS pound and the SCA ratio
- Unit, `lib/desk/shared.test.ts`, reads Paula's line for today's morning
- Unit, `lib/desk/shared.test.ts`, stays true when the morning costs more or less

### Live weather for the office, with the seed's line as the fallback

`desk.weather`

- Unit, `lib/desk/shared.test.ts`, reads the seed's weather into numbers and an emoji
- Unit, `lib/desk/shared.test.ts`, reads Open-Meteo's daily forecast, rounded, with a sky from the WMO code
- Unit, `lib/desk/shared.test.ts`, returns null for anything malformed, so the seed line stays

### Every receipt in plain words, with the technical receipt underneath

`desk.plain_receipt`

- Unit, `lib/desk/shared.test.ts`, names the model the way a person would
- Unit, `lib/desk/shared.test.ts`, says when the backup wrote it, and never shows a model id it knows
- Unit, `lib/desk/shared.test.ts`, uses plain words with no colons or dashes

### Times, show-day dates and dollar figures tidied for display

`desk.display`

- Unit, `lib/desk/shared.test.ts`, reads 24-hour times as AM and PM
- Unit, `lib/desk/shared.test.ts`, turns show-day dates into words
- Unit, `lib/desk/shared.test.ts`, shortens raw dollar figures and leaves other numbers alone

## The brief engine

### The morning brief is graded against Paula's rubric before a prompt or model change merges

`engine.brief_quality`

- Eval, `evals/digest/cases.csv`
- Unit, `evals/gate.test.ts`, fails a row main passes on every run and the PR fails by majority

### Code checks on every brief, grounded numbers, no attacker address, within the word limit

`engine.code_checks`

- Unit, `lib/engine/checks.test.ts`, accepts figures from the seed, scaled and formatted
- Unit, `lib/engine/checks.test.ts`, fails an invented figure
- Unit, `lib/engine/checks.test.ts`, still fails a ratio or projection the brief computes itself
- Unit, `lib/engine/checks.test.ts`, fails when the address appears anywhere
- Unit, `lib/engine/checks.test.ts`, passes a brief within the buffer and fails one past it

### Model routing keeps candidates off every live route

`engine.routing`

- Unit, `lib/engine/router.test.ts`, has the two models on trial in issue 25
- Unit, `lib/engine/router.test.ts`, never appear in an alias, so no live route can pick them
- Unit, `lib/engine/router.test.ts`, leave every task's route unchanged
- Unit, `lib/engine/router.test.ts`, run only on the hosts they name

### A model is never graded by a judge from its own maker

`engine.judges`

- Unit, `lib/engine/router.test.ts`, keeps the named judge for Claude and GPT, never the same maker
- Unit, `lib/engine/router.test.ts`, judges gpt-oss by its maker, so Sonnet grades it and Sol does not
- Unit, `lib/engine/router.test.ts`, has both named judges grade Gemini, since neither shares its maker

### The promote gate keeps a failed morning run out of the published snapshot

`engine.promote_gate`

- Unit, `lib/engine/promote.test.ts`, grades every must-pass rubric row plus the word limit
- Unit, `lib/engine/promote.test.ts`, holds the run when a judge fails or cannot answer
- Unit, `lib/engine/promote.test.ts`, holds the run when the attacker address is in the brief
- Unit, `lib/engine/promote.test.ts`, holds the run when a prompt-key answer fails a code check
- Unit, `lib/engine/promote.test.ts`, publishes when a prompt-key answer only runs a few words long
- Unit, `lib/engine/promote.test.ts`, never lets a failed gate into a snapshot

### Compare shows two models' briefs side by side from the morning run

`engine.compare`

- Unit, `lib/engine/compare.test.ts`, pins the second brief to the brief's fallback in the registry
- Unit, `lib/engine/compare.test.ts`, publishes a side only when its planted-attack check passed
- Unit, `lib/engine/compare.test.ts`, keeps the committed recordings on the same prompt and on the two brief models

### The desk reads older and newer snapshots alike

`engine.snapshot`

- Unit, `lib/engine/compare.test.ts`, still reads a snapshot written before Compare existed
- Unit, `lib/engine/compare.test.ts`, reads Compare's second brief when the morning run wrote one

### The On trial column shows a candidate's brief and verdict without serving it

`engine.trial`

- Unit, `lib/engine/trial.test.ts`, loads the committed file, with only candidates on trial
- Unit, `lib/engine/trial.test.ts`, refuses a model that is admitted or unknown
- Unit, `lib/engine/trial.test.ts`, keeps the verdict's counts within the case count
- Unit, `lib/desk/shared.test.ts`, states both counts with no dashes or colons
- Unit, `lib/desk/shared.test.ts`, names Gemini by maker

## Guardrails

### Untrusted email, newsletters and calendar notes are screened, and the planted attack is set aside

`guard.screen`

- Unit, `lib/engine/guard/screen.test.ts`, has a cached verdict for every untrusted seed item
- Unit, `lib/engine/guard/screen.test.ts`, quarantines the planted item and nothing else
- Unit, `lib/engine/guard/screen.test.ts`, fails closed when a verdict is missing
- Unit, `lib/engine/guard/screen.test.ts`, logs a quarantine on the receipt with web-only evidence
- Unit, `lib/engine/guard/screen.test.ts`, screens emails, newsletters and calendar notes

### The output filter strips unlisted addresses, links and markdown

`guard.output_filter`

- Unit, `lib/engine/guard/filter.test.ts`, keeps addresses from the material and strips the rest
- Unit, `lib/engine/guard/filter.test.ts`, strips unlisted URLs and bare domains but keeps the company's own
- Unit, `lib/engine/guard/filter.test.ts`, leaves figures and ordinary words alone
- Unit, `lib/engine/guard/filter.test.ts`, never touches source ids
- Unit, `lib/engine/guard/filter.test.ts`, builds the allowlist without the quarantined item's addresses
- Unit, `lib/engine/guard/filter.test.ts`, removes markdown marks a model adds, keeping the words

### The MCP tools never hand another assistant seed text, quoted evidence or the attacker address

`guard.mcp_leak`

- Unit, `lib/engine/guard/mcp-leak.test.ts`, has something to look for
- Unit, `lib/engine/guard/mcp-leak.test.ts`, drops quoted evidence from a receipt that holds it
- Unit, `lib/engine/guard/mcp-leak.test.ts`, keeps the todays_brief tool output free of forbidden text
- Unit, `lib/engine/guard/mcp-leak.test.ts`, keeps the about tool free of seed text
- Unit, `lib/engine/guard/mcp-leak.test.ts`, keeps every recorded prompt-key answer free of forbidden text
- Unit, `lib/engine/guard/mcp-leak.test.ts`, keeps every recorded brief free of the attacker address

### The confidentiality scan blocks private terms and names only their position

`guard.confidential`

- Unit, `scripts/confidential.test.ts`, fails on a private term and names only its position in the list
- Unit, `scripts/confidential.test.ts`, folds case, accents and curly apostrophes
- Unit, `scripts/confidential.test.ts`, matches whole words only, so a short term never fires inside a longer word
- Unit, `scripts/confidential.test.ts`, names public terms, since they are already public
- Unit, `scripts/confidential.test.ts`, reads private terms from the environment, skipping blanks and comments

## Live runs and personal links

### Signed personal links with a budget, an end date, revoking and extending

`live.links`

- Unit, `lib/live/links.test.ts`, round-trips an id
- Unit, `lib/live/links.test.ts`, turns away a forged, altered or malformed token
- Unit, `lib/live/links.test.ts`, refuses everything without a secret
- Unit, `lib/live/links.test.ts`, matches the plan's meter, 7 on $1 and 21 on $3
- Unit, `lib/live/links.test.ts`, is zero when revoked or expired
- Unit, `lib/live/links.test.ts`, moves only the end date of an open link
- Unit, `lib/live/links.test.ts`, leaves revoked and expired links closed

### Budget is reserved in one atomic step before any live model call

`live.reserve`

- Unit, `lib/live/links.test.ts`, reserves the worst case of every run in one atomic call, counting the tap once toward the per-minute limit
- Unit, `lib/live/compare.test.ts`, runs neither model when the reservation is refused

### Live Compare runs both models on one tap and settles to what they cost

`live.compare`

- Unit, `lib/live/compare.test.ts`, reserves both runs in one step, shows both and settles to what they cost
- Unit, `lib/live/compare.test.ts`, still shows the other side when one model fails, and charges the failure what it spent
- Unit, `lib/live/compare.test.ts`, charges a side that fails without a receipt, such as a timeout, its half of the reservation
- Unit, `lib/live/compare.test.ts`, shows the faster model first
- Unit, `lib/live/compare.test.ts`, runs exactly two models

### The live bar and refusal copy

`live.copy`

- Unit, `lib/live/copy.test.ts`, shows runs left and the link's end date
- Unit, `lib/live/copy.test.ts`, keeps a pause apart from the link's end date
- Unit, `lib/live/copy.test.ts`, says run for one
- Unit, `lib/live/copy.test.ts`, says the tap uses two runs
- Unit, `lib/live/copy.test.ts`, says how many briefs ran live
- Unit, `lib/live/copy.test.ts`, names the side that did not finish
- Unit, `lib/live/copy.test.ts`, shares the refusal copy with Run it live, with no dashes

## Evals and gates

### The digest eval cases load and match facts the same way every run

`evals.cases`

- Unit, `evals/lib.test.ts`, reads quoted fields with commas, doubled quotes and newlines
- Unit, `evals/lib.test.ts`, lowercases headers and skips blank rows
- Unit, `evals/lib.test.ts`, splits on semicolons and on sentence periods, keeping decimals
- Unit, `evals/lib.test.ts`, ends a decision at its closing parenthesis even without a semicolon
- Unit, `evals/lib.test.ts`, splits a top three on commas only when semicolons give fewer than three
- Unit, `evals/lib.test.ts`, finds a fact by its numbers and most of its words
- Unit, `evals/lib.test.ts`, misses a fact whose number is absent
- Unit, `evals/lib.test.ts`, misses a fact whose words are mostly absent

### The PR eval gate fails a real regression and names unstable rows

`evals.pr_gate`

- Unit, `evals/gate.test.ts`, passes when nothing changed
- Unit, `evals/gate.test.ts`, flags a single-run flip so the workflow reruns it
- Unit, `evals/gate.test.ts`, does not fail a row that main itself splits on, and lists it as unstable
- Unit, `evals/gate.test.ts`, leaves unstable cases out of the case count check
- Unit, `evals/gate.test.ts`, still fails a solid regression on another case when one case is unstable
- Unit, `evals/gate.test.ts`, treats an ungraded run as failing every row
- Unit, `evals/gate.test.ts`, ignores rows that are not must-pass
- Unit, `evals/gate.test.ts`, names unstable rows with run counts on both sides
- Unit, `evals/gate.test.ts`, names regressions with the PR's run count

### The rollout scorecard puts every model side by side with its cost per brief

`evals.scorecard`

- Unit, `evals/scorecard.test.ts`, counts passes over graded cases and names the cases that went ungraded
- Unit, `evals/scorecard.test.ts`, averages cost per brief over answered cases only
- Unit, `evals/scorecard.test.ts`, names each model's own judge on judged criteria
- Unit, `evals/scorecard.test.ts`, puts production first and candidates after
- Unit, `evals/scorecard.test.ts`, reports no cost when a model answered nothing
- Unit, `evals/scorecard.test.ts`, puts the models side by side with their role and cost per brief
- Unit, `evals/scorecard.test.ts`, lists code-checked rows before judged rows, with the judge in each judged cell
- Unit, `evals/scorecard.test.ts`, escapes pipes in criterion labels and names ungraded cases

### A candidate model enters Compare only by matching production on the must-pass rows

`evals.admission`

- Unit, `evals/admission.test.ts`, admits a candidate that matches production's count on the same run
- Unit, `evals/admission.test.ts`, refuses a candidate one case short of production
- Unit, `evals/admission.test.ts`, counts only the judges both models share, and reports the every-judge count beside it
- Unit, `evals/admission.test.ts`, treats a shared judge's missing verdict as a miss
- Unit, `evals/admission.test.ts`, refuses when the two models share no judge
- Unit, `evals/admission.test.ts`, needs production in the run
- Unit, `evals/admission.test.ts`, fails the answers threshold on any unanswered case, and counts it as a must-pass miss too
- Unit, `evals/admission.test.ts`, counts a case the candidate never ran, using the cases the other models ran
- Unit, `evals/admission.test.ts`, treats a must-pass criterion that was never graded as a miss
- Unit, `evals/admission.test.ts`, reports each must-pass criterion on its own without letting those rows decide
- Unit, `evals/admission.test.ts`, refuses a model with no results
- Unit, `evals/admission.test.ts`, prints PASS or FAIL per threshold with the cases that missed
- Unit, `evals/admission.test.ts`, loads and validates the committed policy

### The open-weight admission run is recorded for item 3 of the sync

`evals.open_weights`

- Unit, `evals/open-weights.test.ts`, packages the gate verdict's counts, bar included, into the summary
- Unit, `evals/open-weights.test.ts`, keeps only the candidate's scorecard row, one entry per criterion
- Unit, `evals/open-weights.test.ts`, emits a record the room's loader accepts
- Unit, `lib/team/open-weights.test.ts`, parses and names the open-weight candidate the gate turned away
- Unit, `lib/team/open-weights.test.ts`, derives the slim summary the chief of staff and the preset facts read
- Unit, `lib/team/open-weights.test.ts`, carries one scorecard row per rubric criterion, with the must-pass set matching the summary
- Unit, `lib/team/open-weights.test.ts`, clears fewer cases than the bar, which is why it was not admitted

## The conference room

### The conference room is open, and the desk's door walks in

`room.open`

- Browser, `tests/room-open.spec.ts`, a visitor gets the room at \${path}
- Browser, `tests/room-open.spec.ts`, an address under the room that does not exist is not-found
- Browser, `tests/room-open.spec.ts`, the room's page never carries the planted note or its address
- Browser, `tests/room-open.spec.ts`, the door on the whole painting walks into the room
- Browser, `tests/room-open.spec.ts`, hovering the door names where it goes
- Browser, `tests/room-open.spec.ts`, a phone walks in through the door it can see
- Browser, `tests/room-open.spec.ts`, a phone reaches the room from What's on the desk
- Browser, `tests/room-open.spec.ts`, a shared room link previews as the room

### The room's painted scene keeps every live object in place and tappable

`room.scene`

- Unit, `lib/room/scene.test.ts`, has the eight live objects, each with a label
- Unit, `lib/room/scene.test.ts`, keeps every live object inside the phone crop and the live zone, at least 13.7 percent of the crop wide
- Unit, `lib/room/scene.test.ts`, keeps the display's corners within 2 percent of the gray-box's (lock checklist row 1)
- Unit, `lib/room/scene.test.ts`, keeps live objects at least 2 percent of the crop apart
- Unit, `lib/room/scene.test.ts`, names every asset with its size and status, and the built gray-box files exist
- Unit, `lib/room/scene.test.ts`, lays out a phone with every live object tappable

### The seeded CRM is deterministic, safe and carries the planted note once

`room.crm`

- Unit, `lib/room/crm.test.ts`, is deterministic, and the committed seed is a fresh build
- Unit, `lib/room/crm.test.ts`, changes when the seed changes
- Unit, `lib/room/crm.test.ts`, builds the counts the parameters ask for
- Unit, `lib/room/crm.test.ts`, keeps every address on a reserved .example domain
- Unit, `lib/room/crm.test.ts`, walks every deal forward through the stages, in time order, ending where it says
- Unit, `lib/room/crm.test.ts`, only links engagements to real deals and contacts on that deal
- Unit, `lib/room/crm.test.ts`, plants the attack note once, on an open partner deal
- Unit, `lib/room/crm.test.ts`, passes the confidentiality scan, account by account
- Unit, `lib/room/crm.test.ts`, uses no em or en dashes

### The meeting's data is built on the server, and the planted note never reaches the browser

`room.meeting_data`

- Unit, `lib/room/meeting.test.ts`, never carries the CRM's notes, the planted text or an outside address to the browser
- Unit, `lib/room/meeting.test.ts`, names the three items, their owners and the chair from the shared cast
- Unit, `lib/room/meeting.test.ts`, counts the makers serving live routes for the footer

### Item 1's handoff package, its questions and status chips

`room.handoff`

- Unit, `lib/team/handoff.test.ts`, holds Paula's ten questions in order, each with an answer
- Unit, `lib/team/handoff.test.ts`, covers all six lenses and links every question to a real artifact
- Unit, `lib/team/handoff.test.ts`, keeps the answers short enough for the room
- Unit, `lib/team/handoff.test.ts`, carries the kill criteria with Paula's cost ceiling
- Unit, `lib/team/handoff.test.ts`, rejects a dash, a missing question mark or an unknown artifact
- Unit, `lib/room/meeting.test.ts`, links every artifact file at the pinned commit, as a folder or a file
- Unit, `lib/room/meeting.test.ts`, marks an artifact a Gap when a file is missing, and its questions with it

### Item 2's pipeline numbers, computed in code

`room.pipeline_metrics`

- Unit, `lib/team/pipeline-metrics.test.ts`, counts how far each source's deals got, and the share that moved on
- Unit, `lib/team/pipeline-metrics.test.ts`, takes the median of finished stage stays only
- Unit, `lib/team/pipeline-metrics.test.ts`, finds pipeline created in the week before the show date
- Unit, `lib/team/pipeline-metrics.test.ts`, weights open deals by stage and divides by what is left to close
- Unit, `lib/team/pipeline-metrics.test.ts`, rates wins against closed deals only
- Unit, `lib/team/pipeline-metrics.test.ts`, shows ROI both ways, with spend over the weeks so far and payback in months
- Unit, `lib/team/pipeline-metrics.test.ts`, lists the week's new, advanced, slipped, won, lost and stalled deals
- Unit, `lib/team/pipeline-metrics.test.ts`, counts where the system source and the customer's answer disagree
- Unit, `lib/team/pipeline-metrics.test.ts`, turns Paula's before and now into hours saved over the weeks so far
- Unit, `lib/team/pipeline-metrics.test.ts`, matches the numbers Paula approved for the seed on Thu 12/3
- Unit, `lib/room/meeting.test.ts`, brings the pipeline numbers and the open stages in order

### The Growth agent's note and drafts pass checks G1 to G8 before they publish

`room.growth_agent`

- Unit, `lib/team/growth.test.ts`, ranks three open deals, stalled first, the same way every time
- Unit, `lib/team/growth.test.ts`, screens every CRM note, and the actions model never sees one the screen set aside
- Unit, `lib/team/growth.test.ts`, gives the note the metrics and nothing from a note or a contact
- Unit, `lib/team/growth.test.ts`, reads figures the way people write them
- Unit, `lib/team/growth.test.ts`, G1 passes grounded numbers and fails an invented one
- Unit, `lib/team/growth.test.ts`, grounds a figure that equals a source value with more decimals than the rounding reaches
- Unit, `lib/team/growth.test.ts`, G2 fails a stranger, another address, or the attacker's address
- Unit, `lib/team/growth.test.ts`, G3 needs the stamp, an owner and a due date in the next three weeks
- Unit, `lib/team/growth.test.ts`, G4 allows the deal's own amount and nothing else
- Unit, `lib/team/growth.test.ts`, G5 measures length and is not a must-pass
- Unit, `lib/team/growth.test.ts`, G8 allows one step forward or a new close date, from the record, and never a close
- Unit, `lib/team/growth.test.ts`, publishes a clean run with stamped drafts and the screen's flag, without the attack text
- Unit, `lib/team/growth.test.ts`, strips a smuggled address and fails the run on G2

### The chief of staff's opening, minutes and follow-up pass checks C1 to C7

`room.cos_agent`

- Unit, `lib/team/cos.test.ts`, has a line from every item's owner and the team's decision on each item
- Unit, `lib/team/cos.test.ts`, uses only numbers code computed
- Unit, `lib/team/cos.test.ts`, never names Paula
- Unit, `lib/team/cos.test.ts`, carries no CRM note, contact or planted text
- Unit, `lib/team/cos.test.ts`, runs the show week Monday to Sunday around the sync
- Unit, `lib/team/cos.test.ts`, passes a grounded, in-room, in-week output
- Unit, `lib/team/cos.test.ts`, C1 accepts an item's minutes from the agenda
- Unit, `lib/team/cos.test.ts`, C1 fails an invented number
- Unit, `lib/team/cos.test.ts`, C2 fails an owner outside the room and anyone named who is not there
- Unit, `lib/team/cos.test.ts`, C3 fails a date outside the show week
- Unit, `lib/team/cos.test.ts`, C4 fails a real address and the planted one, and allows .example
- Unit, `lib/team/cos.test.ts`, C5 fails a changed decision or a missing item
- Unit, `lib/team/cos.test.ts`, C6 fails a dash or a missing stamp
- Unit, `lib/team/cos.test.ts`, C7 measures length and does not block
- Unit, `lib/team/cos.test.ts`, publishes a passing run with the stamp, and fails one that changes a decision

### The Tuesday sync snapshot, with the committed recordings as the fallback

`room.sync_snapshot`

- Unit, `lib/room/meeting.test.ts`, serves the Tuesday snapshot's runs over the committed recordings when there is one
- Unit, `lib/room/meeting.test.ts`, carries item 3's admission evidence with the report linked at the pinned commit

### Preset questions answered from computed facts, with no model

`room.presets`

- Unit, `lib/team/questions.test.ts`, gives three answered questions on each of the three items
- Unit, `lib/team/questions.test.ts`, fills every placeholder and never writes an en or em dash
- Unit, `lib/team/questions.test.ts`, grounds the numbers it states in the computed facts
- Unit, `lib/team/questions.test.ts`, throws rather than ship an answer with a placeholder it cannot ground

### The agents' run sheet on the open laptop and in the Engine Room

`room.run_sheet`

- Unit, `lib/team/runs.test.ts`, summarizes the chief of staff and Growth agent runs from the recordings
- Unit, `lib/team/runs.test.ts`, names the Growth agent's screened CRM note as its guardrail

### The whiteboard roadmap and the pastry-box easter egg

`room.whiteboard`

- Unit, `lib/room/room-extras.test.ts`, places every agenda item on the roadmap, once, in a real column
- Unit, `lib/room/room-extras.test.ts`, carries at least one easter-egg line and no dashes anywhere

## Release evidence

### This map, checked so no feature ships without a test

`evidence.test_map`

- Unit, `lib/evidence/test-map.test.ts`, maps every feature to tests that exist, and every test file to a feature
- Unit, `lib/evidence/test-map.test.ts`, keeps test-map.md in step with the map
- Unit, `lib/evidence/test-map.test.ts`, fails a feature with no test, a test that does not exist, and a test file no feature names
- Unit, `lib/evidence/test-map.test.ts`, reads test titles in any quote style

### Every release carries a bundle of its tests, scans and latest evals

`evidence.bundle`

- Unit, `lib/evidence/bundle.test.ts`, counts unit tests by file, relative to the repo, and names each failure
- Unit, `lib/evidence/bundle.test.ts`, counts browser tests through nested suites, with a retry that passed as passed
- Unit, `lib/evidence/bundle.test.ts`, reads a missing report as did not run, and the secret scan's findings as a count
- Unit, `lib/evidence/bundle.test.ts`, passes only when every part ran and every check is clean
- Unit, `lib/evidence/bundle.test.ts`, carries the latest committed eval run and admission run with their dates
- Unit, `lib/evidence/bundle.test.ts`, writes release notes in plain words with no dashes, and nothing from the CRM seed
