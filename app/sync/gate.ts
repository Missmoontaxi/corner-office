// The room is owner-only until it opens. Anyone without Paula's owner cookie, personal links included, gets the
// standard not-found page, never a "coming soon", so the address gives nothing away.
import { cookies } from "next/headers";
import { notFound } from "next/navigation";
import { OWNER_COOKIE, cookieIsOwner } from "@/lib/live/owner";

export async function ownerOnly() {
  const jar = await cookies();
  if (!cookieIsOwner(jar.get(OWNER_COOKIE)?.value)) notFound();
}
