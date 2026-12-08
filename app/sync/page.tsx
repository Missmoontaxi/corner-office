import type { Metadata } from "next";
import RoomScene from "./RoomScene";
import { meetingData } from "@/lib/room/meeting";
import { roomExtras } from "@/lib/room/room-extras";
import { roomRuns } from "@/lib/team/runs";
import { readSyncSnapshot } from "@/lib/team/sync-snapshot";

export const dynamic = "force-dynamic";

export const metadata: Metadata = { title: "Team sync" };

// The conference room on Paula's painting (#15), with the meeting on its display (#29), open to visitors (#32).
export default async function Room() {
  const snapshot = await readSyncSnapshot();
  return (
    <main>
      <h1 className="sr-only">Team sync</h1>
      <RoomScene meeting={meetingData(undefined, undefined, snapshot)} extras={roomExtras} runs={roomRuns()} />
    </main>
  );
}
