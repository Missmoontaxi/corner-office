import type { Metadata } from "next";
import RoomScene from "./RoomScene";
import { meetingData } from "@/lib/room/meeting";
import { roomExtras } from "@/lib/room/room-extras";
import { roomRuns } from "@/lib/team/runs";
import { readSyncSnapshot } from "@/lib/team/sync-snapshot";

export const dynamic = "force-dynamic";

const SHARE = "Join the weekly team sync";

// A shared /sync link previews as the room, not the desk. Next replaces the layout's openGraph object whole, so the
// site fields repeat here. The image is public/og/sync-share.jpg, the #room card in scripts/share-image.html.
export const metadata: Metadata = {
  title: "Team sync",
  description: SHARE,
  openGraph: {
    type: "website",
    siteName: "Corner Office",
    title: "Conference Room",
    description: SHARE,
    url: "/sync",
    images: [{ url: "/og/sync-share.jpg", width: 1200, height: 630, alt: "The Corner Office conference room, a long table facing a glass wall onto an autumn forest, with a display, a whiteboard and a frosted door" }],
  },
};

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
