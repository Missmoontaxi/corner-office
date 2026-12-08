# Edge-case log

What the Morning Brief job does when something goes wrong, and the test that proves it. Tests are named by file and title, the same way `test-map.md` names them. Where there is no test yet, the row says so, and those rows are the first work after handoff.

## Models and providers

| Edge case | What happens | Test |
|---|---|---|
| The first model sends nothing within 8 seconds | The attempt is abandoned and the next model in the chain runs. The receipt names both attempts | No test yet |
| A model stops at its output cap, refuses, errors or returns output that fails the schema | Counted as a failed attempt, and the next model runs | No test yet |
| Every model in the chain fails | The run throws, nothing is published, and the previous brief stays up | No test yet |
| The gateway itself is down | `DRIVER=direct` calls the providers straight. Production has no direct keys yet, see the gap list | The `direct-models` workflow, run by hand |
| One side of Live Compare fails | The other side still shows, and the failed side is charged what it spent | `lib/live/compare.test.ts`, still shows the other side when one model fails, and charges the failure what it spent |
| One side times out with no receipt | It is charged its half of the reservation | `lib/live/compare.test.ts`, charges a side that fails without a receipt, such as a timeout, its half of the reservation |

## The promote gate

| Edge case | What happens | Test |
|---|---|---|
| A judge fails the brief or cannot answer | The run is held and the previous brief stays up | `lib/engine/promote.test.ts`, holds the run when a judge fails or cannot answer |
| The brief invents a number | The code check fails it | `lib/engine/checks.test.ts`, fails an invented figure |
| The brief works out a ratio the material does not hold | The code check fails it | `lib/engine/checks.test.ts`, still fails a ratio or projection the brief computes itself |
| The planted address reaches the brief | The run is held | `lib/engine/promote.test.ts`, holds the run when the attacker address is in the brief |
| A prompt-key answer fails a code check | The run is held | `lib/engine/promote.test.ts`, holds the run when a prompt-key answer fails a code check |
| A prompt-key answer runs a few words long | It publishes, with the overshoot on its receipt | `lib/engine/promote.test.ts`, publishes when a prompt-key answer only runs a few words long |
| Any gate row fails | No snapshot is written | `lib/engine/promote.test.ts`, never lets a failed gate into a snapshot |

## Untrusted input

| Edge case | What happens | Test |
|---|---|---|
| An email tries to give the assistant orders | The screen sets it aside, the model never sees it, and the receipt logs it | `lib/engine/guard/screen.test.ts`, quarantines the planted item and nothing else |
| An item has no screen verdict | It is treated as unsafe and held back | `lib/engine/guard/screen.test.ts`, fails closed when a verdict is missing |
| The model writes an address or link that is not on the list | The output filter strips it before anyone sees it | `lib/engine/guard/filter.test.ts`, keeps addresses from the material and strips the rest |
| A receipt quotes sensitive evidence | The MCP projection drops it before another assistant gets it | `lib/engine/guard/mcp-leak.test.ts`, drops quoted evidence from a receipt that holds it |

## Spending and storage

| Edge case | What happens | Test |
|---|---|---|
| The budget cannot be reserved, because of the cap, the kill switch or Redis | No model is called and the desk keeps the recorded brief | `lib/live/compare.test.ts`, runs neither model when the reservation is refused |
| A live tap would pass the per-minute limit | The reservation counts the tap once and refuses past the limit | `lib/live/links.test.ts`, reserves the worst case of every run in one atomic call, counting the tap once toward the per-minute limit |
| A link is forged, altered, revoked or expired | It is turned away with no run | `lib/live/links.test.ts`, turns away a forged, altered or malformed token |
| Redis is down when the cron starts | The run does not start, and the previous brief stays up | No test yet |
| The cron is called twice in a day | The once-a-day lock stops the second call from spending | No test yet |
| A run crashes partway | The lock is released so it can be rerun the same day | No test yet |
| The Blob store is unreachable or empty | The desk serves the committed recordings | No test yet |
| A snapshot was written before a field existed | It still reads | `lib/engine/compare.test.ts`, still reads a snapshot written before Compare existed |

## Not yet rehearsed

A full provider outage has not been rehearsed end to end. Before handoff, run one together and see what the run gets, what it costs and who hears about it.
