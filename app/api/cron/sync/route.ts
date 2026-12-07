// The Tuesday weekly-sync precompute, run by Vercel Cron. Like the daily brief cron, this is a GET route that calls
// models, the documented exception in the threat model. It checks CRON_SECRET in constant time and fails closed
// without it, respects the kill switch, and takes a once-a-week Redis lock so a replayed call cannot spend twice. A
// run that crashes releases the lock so it can be rerun. If Redis is down it does not run. A run where either agent
// fails its checks publishes nothing; the committed recordings stay up and Paula gets a GitHub issue.
import { timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import { RunFailed } from "@/lib/engine/run";
import { syncPrecompute } from "@/lib/team/sync-precompute";
import { publishSyncSnapshot } from "@/lib/team/sync-snapshot";
import { status } from "@/lib/live/ledger";
import { redis } from "@/lib/live/redis";

export const dynamic = "force-dynamic";
export const maxDuration = 300;

const json = (body: unknown, code = 200) => NextResponse.json(body, { status: code, headers: { "Cache-Control": "no-store" } });

function authorized(header: string | null) {
  const secret = process.env.CRON_SECRET;
  if (!secret || secret.length < 32 || !header) return false;
  const a = Buffer.from(header);
  const b = Buffer.from(`Bearer ${secret}`);
  return a.length === b.length && timingSafeEqual(a, b);
}

// Opens an issue on the repo, which emails Paula. Without ALERT_GITHUB_TOKEN it only logs.
async function alert(title: string, body: string) {
  console.error(`[sync] ${title}\n${body}`);
  const token = process.env.ALERT_GITHUB_TOKEN;
  if (!token) return;
  try {
    await fetch("https://api.github.com/repos/Missmoontaxi/corner-office/issues", {
      method: "POST",
      headers: { authorization: `Bearer ${token}`, accept: "application/vnd.github+json", "content-type": "application/json" },
      body: JSON.stringify({ title, body, labels: ["precompute"] }),
      signal: AbortSignal.timeout(5000),
    });
  } catch {
    // The log line above still records it.
  }
}

// A failed agent's checks, named for the issue so the cause shows without a rerun.
const failed = (checks: Record<string, { passed: boolean; detail: string }>) =>
  Object.entries(checks)
    .filter(([, c]) => !c.passed)
    .map(([id, c]) => `- **${id}** ${c.detail}`)
    .join("\n");

export async function GET(req: Request) {
  if (!authorized(req.headers.get("authorization"))) return json({ status: "unauthorized" }, 401);

  const today = new Date().toLocaleDateString("en-CA", { timeZone: "America/New_York" });
  const lock = `cron:sync:${today}`;
  try {
    if ((await status()).paused) return json({ status: "paused" });
    // Six days, so next Tuesday's run is free to start.
    const got = await redis<string | null>(["SET", lock, new Date().toISOString(), "NX", "EX", 518400]);
    if (got !== "OK") return json({ status: "already_ran", day: today });
  } catch {
    return json({ status: "redis_unavailable" }, 503);
  }

  try {
    const r = await syncPrecompute();
    const summary = { growthModel: r.growth.note.receipt.route.model, cosModel: r.cos?.receipt.route.model ?? null, costUsd: r.costMicroUsd / 1e6 };
    if (!r.snapshot) {
      const which = !r.growth.passed ? `the Growth agent\n\n${failed(r.growth.checks)}` : `the chief of staff\n\n${r.cos ? failed(r.cos.checks) : ""}`;
      await alert(`Weekly sync held back on ${today}`, `A must-pass check failed, so last week's sync stays up. Held on ${which}`);
      return json({ status: "held", ...summary });
    }
    const url = await publishSyncSnapshot(r.snapshot);
    console.log(`[sync] published ${url}`, JSON.stringify(summary));
    return json({ status: "published", ...summary });
  } catch (e) {
    const detail = e instanceof RunFailed ? e.message : e instanceof Error ? e.message : String(e);
    // A crash publishes nothing, so free the week for a rerun. A held run keeps its lock, since it finished.
    const released = await redis(["DEL", lock]).then(() => true, () => false);
    const rerun = released ? "Running the cron again retries it." : `The lock could not be released, so delete ${lock} in Redis before a rerun.`;
    await alert(`Weekly sync failed on ${today}`, `The run did not finish, so last week's sync stays up. ${rerun}\n\n${detail}`);
    return json({ status: "failed" }, 500);
  }
}
