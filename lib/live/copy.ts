// What a personal link holder reads in the live bar. Plain functions, so the wording is tested without a browser.

export const runs = (n: number) => `${n} live run${n === 1 ? "" : "s"} left`;

export const until = (ms: number) =>
  new Date(ms).toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "America/New_York" });

// The idle line for an open link. A pause is about the whole site and has no end date, so it never shares a
// sentence with the link's expiry.
export function linkLine(link: { name?: string; runsLeft?: number; expires?: number }, paused: boolean) {
  const end = until(link.expires ?? 0);
  return paused
    ? `Prepared for ${link.name}. Live runs are paused for now. This link works until ${end}.`
    : `Prepared for ${link.name}. ${runs(link.runsLeft ?? 0)}, until ${end}.`;
}

// Why a live run did not happen. Run it live and Live Compare say the same thing.
export const REFUSED: Record<string, string> = {
  paused: "Live runs are paused by the kill switch. This is the recorded run.",
  capped: "Today's live budget is used up. This is the recorded run.",
  unavailable: "The live budget can't be checked right now, so nothing ran. This is the recorded run.",
  failed: "The live run didn't finish. Nothing was lost, and this is the recorded run.",
  not_allowed: "Live runs are open to personal links only. This is the recorded run.",
  unknown: "This link isn't recognized, so nothing ran. This is the recorded run.",
  expired: "This link has ended, so nothing ran. This is the recorded run.",
  spent: "Your live runs are used up. Thanks for trying them. This is the recorded run.",
  slow_down: "That was quick. Give it a minute, then try again.",
  busy: "Lots of live runs just now, so they're paused for a few minutes. This is the recorded run.",
};

// Live Compare's confirm line and its outcome note for a side that did not finish.
export const compareConfirm = (left: number) => `Run both models live now? It uses two of your ${runs(left).replace(" left", "")}.`;
export const compareShort = (left: number) => `Live Compare uses two runs, and you have ${left === 1 ? "one" : "none"} left.`;
export const compareDone = (ran: number) =>
  ran >= 2 ? "Both briefs just ran live." : ran === 1 ? "One brief ran live, and the other kept its recorded brief." : "Neither model finished live. Nothing was lost, and these are the recorded briefs.";
export const sideFailed = (model: string) => `${model} didn't finish live, so this is its recorded brief.`;
