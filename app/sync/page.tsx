import type { Metadata } from "next";
import { ownerOnly } from "./gate";
import RoomScene from "./RoomScene";

export const dynamic = "force-dynamic";

// Metadata resolves apart from the layout, so it checks the gate too, or a visitor's 404 would carry the title.
export async function generateMetadata(): Promise<Metadata> {
  await ownerOnly();
  return { title: "Team sync, owner preview", robots: { index: false, follow: false } };
}

// The conference room on Paula's painting (#15). The meeting arrives in later pull requests. The page checks the gate
// itself as well as the layout, so it stays closed even if the layout changes.
export default async function Room() {
  await ownerOnly();
  return (
    <main>
      <h1 className="sr-only">Team sync</h1>
      <RoomScene />
    </main>
  );
}
