import { ownerOnly } from "./gate";

// Every page under /sync is read per request behind the owner gate, so nothing in the room is built ahead of time
// or cached where a visitor could reach it.
export const dynamic = "force-dynamic";

export default async function RoomLayout({ children }: { children: React.ReactNode }) {
  await ownerOnly();
  return children;
}
