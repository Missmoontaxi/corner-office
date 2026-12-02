// Live Compare. Paula's owner cookie or a personal link, POST only, like Run it live. Both runs are reserved
// together against the same limits Run it live uses (the owner's daily cap, or the link's envelope, the monthly
// visitor cap, the per-minute limit and the velocity trigger), and the kill switch is checked in the same step.
// A refusal answers as JSON before anything runs. Otherwise the answer streams one JSON line per model as it
// finishes, so the faster brief shows first. A side that fails says so and the desk keeps its recorded brief.
import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { briefChecks, compareModel } from "@/lib/engine/compare";
import { runGuardedBrief } from "@/lib/engine/brief";
import { policy } from "@/lib/engine/policy";
import { loadShowDay } from "@/lib/engine/sources/seed";
import { runLiveCompare, type SideResult } from "@/lib/live/compare";
import { RESERVE_MICRO_USD, reserve, settle } from "@/lib/live/ledger";
import { LINK_COOKIE, reserveLink, settleLink, verifyToken } from "@/lib/live/links";
import { OWNER_COOKIE, cookieIsOwner } from "@/lib/live/owner";

export const dynamic = "force-dynamic";
export const maxDuration = 90;

const json = (body: unknown, status = 200) => NextResponse.json(body, { status, headers: { "Cache-Control": "no-store" } });

export async function POST() {
  const jar = await cookies();
  const owner = cookieIsOwner(jar.get(OWNER_COOKIE)?.value);
  const linkId = owner ? null : verifyToken(jar.get(LINK_COOKIE)?.value);
  if (!owner && !linkId) return json({ status: "not_allowed" }, 403);

  // The two Compare models, production first, from the registry.
  const models = [policy().models.aliases["text.brief"]!.primary, compareModel()];
  const day = loadShowDay();
  const run = async (model: string) => {
    const r = await runGuardedBrief(day, { task: "desk.brief.live", mode: "balanced", client: "web", runKind: "live", owner, model });
    return { brief: r.output, receipt: r.receipt, checks: briefChecks(r.output, day) };
  };

  // Reserve before the stream opens, so a refusal is a plain JSON answer.
  const hold = owner ? await reserve(RESERVE_MICRO_USD * models.length) : await reserveLink(linkId!, Date.now(), models.length);
  if (!hold.ok) return json({ status: hold.reason });

  const enc = new TextEncoder();
  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      const send = (line: unknown) => controller.enqueue(enc.encode(`${JSON.stringify(line)}\n`));
      send({ status: "running", models });
      await runLiveCompare(models, {
        reserve: async () => hold,
        settle: (h, cost) => ("id" in h ? settleLink(h, cost) : settle(h, cost)),
        run,
        onSide: (side: SideResult) => send(side),
      });
      send({ status: "done" });
      controller.close();
    },
  });
  return new Response(stream, { headers: { "Content-Type": "application/x-ndjson", "Cache-Control": "no-store" } });
}
