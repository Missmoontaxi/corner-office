// The sync snapshot: the week's Growth and chief of staff runs, as one JSON file in the public Blob store. The room
// reads it and falls back to the committed recordings, the same way the desk reads its daily snapshot. Each write
// lands at a new path (Blob's CDN keeps a fixed path for 30 days), then the "sync-snapshot" tag is revalidated.
// Only a run where both agents passed every must-pass check reaches here, and the schema carries the passed runs.
import { list, put } from "@vercel/blob";
import { revalidateTag, unstable_cache } from "next/cache";
import { z } from "zod";
import { CosRun } from "./cos";
import { GrowthRun } from "./growth";

const PREFIX = "sync-snapshots/sync";

export const SyncSnapshot = z.object({
  kind: z.literal("sync-snapshot"),
  version: z.literal(1),
  runAt: z.string(),
  growth: GrowthRun,
  cos: CosRun,
});
export type SyncSnapshot = z.infer<typeof SyncSnapshot>;

// Writes and reads run on Vercel OIDC with the store ID, like the desk snapshot.
const configured = () => !!process.env.BLOB_STORE_ID;

export async function publishSyncSnapshot(s: SyncSnapshot) {
  const blob = await put(`${PREFIX}.json`, JSON.stringify(SyncSnapshot.parse(s)), { access: "public", addRandomSuffix: true, contentType: "application/json" });
  revalidateTag("sync-snapshot", { expire: 0 });
  return blob.url;
}

// The newest sync snapshot, resolved once per write rather than once per visitor. Its URL is unique, so the fetch
// can be cached for good.
const newest = unstable_cache(
  async () => {
    const { blobs } = await list({ prefix: PREFIX });
    const latest = blobs.sort((a, b) => +new Date(b.uploadedAt) - +new Date(a.uploadedAt))[0];
    if (!latest) return null;
    const res = await fetch(latest.url, { next: { tags: ["sync-snapshot"] } });
    return res.ok ? ((await res.json()) as unknown) : null;
  },
  ["sync-snapshot"],
  { tags: ["sync-snapshot"] },
);

// Null when Blob is not set up, unreachable or holds nothing valid. Callers then serve the committed recordings.
export async function readSyncSnapshot(): Promise<SyncSnapshot | null> {
  if (!configured()) return null;
  try {
    const parsed = SyncSnapshot.safeParse(await newest());
    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  }
}
