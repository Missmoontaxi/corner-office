import { notFound } from "next/navigation";
import { ownerOnly } from "@/app/sync/gate";
import RoomScene from "@/app/sync/RoomScene";
import { meetingData } from "@/lib/room/meeting";
import { roomExtras } from "@/lib/room/room-extras";
import { roomRuns } from "@/lib/team/runs";

export const dynamic = "force-dynamic";

// Test bench for the room's viewport matrix, open only where no Vercel deploy is involved (local and CI). Preview
// deploys keep the room's owner gate, and production never serves it.
export default async function RoomBench() {
  if (process.env.VERCEL_ENV === "production") notFound();
  if (process.env.VERCEL_ENV) await ownerOnly();
  return <RoomScene meeting={meetingData()} extras={roomExtras} runs={roomRuns()} />;
}
