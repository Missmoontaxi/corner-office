import type { Metadata } from "next";
import { ownerOnly } from "./gate";
import RoomScene from "./RoomScene";
import { meetingData } from "@/lib/room/meeting";
import { roomExtras } from "@/lib/room/room-extras";
import { roomRuns } from "@/lib/team/runs";
import { readSyncSnapshot } from "@/lib/team/sync-snapshot";

export const dynamic = "force-dynamic";

// Metadata resolves apart from the layout, so it checks the gate too, or a visitor's 404 would carry the title.
export async function generateMetadata(): Promise<Metadata> {
  await ownerOnly();
  return { title: "Team sync, owner preview", robots: { index: false, follow: false } };
}

// The conference room on Paula's painting (#15), with the meeting on its display (#29). The page checks the gate
// itself as well as the layout, so it stays closed even if the layout changes.
export default async function Room() {
  await ownerOnly();
  const snapshot = await readSyncSnapshot();
  return (
    <main>
      <h1 className="sr-only">Team sync</h1>
      <RoomScene meeting={meetingData(undefined, undefined, snapshot)} extras={roomExtras} runs={roomRuns()} />
    </main>
  );
}
