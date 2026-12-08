// The conference room is open to every visitor (#32). Every page under /sync is read per request, and the
// meeting's text comes from the cached sync snapshot or the committed recordings, so a page load never calls a model.
export const dynamic = "force-dynamic";

export default function RoomLayout({ children }: { children: React.ReactNode }) {
  return children;
}
