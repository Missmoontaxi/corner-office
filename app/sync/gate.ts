// The owner gate. The room itself is open (#32), and the room's test bench at /dev/room stays owner-only on Vercel.
// Anyone without Paula's owner cookie, personal links included, gets the standard not-found page.
import { cookies } from "next/headers";
import { notFound } from "next/navigation";
import { OWNER_COOKIE, cookieIsOwner } from "@/lib/live/owner";

export async function ownerOnly() {
  const jar = await cookies();
  if (!cookieIsOwner(jar.get(OWNER_COOKIE)?.value)) notFound();
}
