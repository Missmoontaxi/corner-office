import type { Metadata } from "next";
import Link from "next/link";
import { ownerOnly } from "./gate";

export const dynamic = "force-dynamic";

// Metadata resolves apart from the layout, so it checks the gate too, or a visitor's 404 would carry the title.
export async function generateMetadata(): Promise<Metadata> {
  await ownerOnly();
  return { title: "Team sync, owner preview", robots: { index: false, follow: false } };
}

// The conference room's shell. The gray-box, its manifest and the meeting arrive in later pull requests. The page
// checks the gate itself as well as the layout, so it stays closed even if the layout changes.
export default async function Room() {
  await ownerOnly();
  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col gap-4 bg-neutral-950 px-4 py-6 text-white">
      <p className="self-start rounded-full bg-amber-200/15 px-3 py-1 text-xs font-semibold text-amber-100 ring-1 ring-amber-200/30">
        Owner preview. Visitors get the not-found page.
      </p>
      <h1 className="text-xl font-semibold">Team sync</h1>
      <div aria-label="The conference room scene goes here" className="grid aspect-[9/16] w-full place-items-center rounded-xl bg-neutral-800 text-sm text-white/50 ring-1 ring-white/10">
        Room scene
      </div>
      <Link href="/" className="inline-flex min-h-11 items-center justify-center rounded-lg bg-white/10 px-4 font-medium hover:bg-white/15 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-200">
        Back to Alex&apos;s office
      </Link>
    </main>
  );
}
