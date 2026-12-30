/**
 * Which files in Supabase storage no film needs any more (phase1479).
 *
 * Owner 2026-12-30, told what 384 GB was made of and what could go: 「好
 * 别删除错了」. Every film made again leaves its old files behind — a week that
 * told 590 films again added 241 GB — and nothing took them away.
 *
 * Two kinds go, both made by our own jobs (CLAUDE.md §3.8), and each only
 * where it can be shown that nothing plays it:
 *
 *   · the MP4 an agent shares (`share-cuts/<film uid>.mp4`), once the film it
 *     was cut from is gone: not on Stream, and in no row of ours;
 *   · a shot rendered to a length or move no film asks for (`prunable`,
 *     `lib/poi/clip-files.ts`). `countingCuts` says whose shots ask.
 *
 * PURE. The reads and the deleting are `scripts/admin/prune-stored-files.ts`.
 */
import { isOffAir } from '@/lib/poi/tour-steps/assemble';

const HOUR = 3_600_000;

export interface StoredFile {
  path: string;
  bytes: number;
  createdAt: string;
}

/** What `cutPath` writes, and nothing else in that folder: the film, or the film with an agent's card. */
const SHARE_FILE = /^share-cuts\/([0-9a-f]{32})(?:\/[0-9a-f-]{36})?\.mp4$/;

export const filmOfShareFile = (path: string): string | null => SHARE_FILE.exec(path)?.[1] ?? null;

/**
 * The share files whose film is gone. Both must hold: Stream no longer has the
 * video, and no row names it. A film Stream still has keeps its file, replaced
 * or not — the nightly `prune-superseded-films.ts` decides about the film, and
 * the file follows it the night after.
 */
export function shareFilesToGo(
  files: readonly StoredFile[],
  onStream: ReadonlySet<string>,
  named: ReadonlySet<string>,
  now: number,
  spareHours = 24,
): StoredFile[] {
  return files.filter((f) => {
    const uid = filmOfShareFile(f.path);
    if (!uid || onStream.has(uid) || named.has(uid)) return false;
    // A date that cannot be read is not an old one.
    return now - Date.parse(f.createdAt) >= spareHours * HOUR;
  });
}

export interface Cut {
  id: string;
  /** The place, or the Spotlight, the cut is of. */
  film: string;
  spotlight: boolean;
  status: string;
  created_at: string;
  updated_at: string;
}

/**
 * The cuts whose shots must keep their files: every one still to be made or
 * lately failed (it may be tried again), every Spotlight's (it plays the voice
 * its agent chose, not the newest), the newest on show and the newest off air
 * of each film, and any made in the last three days.
 */
export function countingCuts(cuts: readonly Cut[], now: number, spareHours = 72): Set<string> {
  const lately = (at: string) => now - Date.parse(at) < spareHours * HOUR;
  const out = new Set<string>();
  const newest = new Map<string, { id: string; at: number }>();
  for (const c of cuts) {
    if (c.status !== 'ready') {
      if (c.status !== 'failed' || lately(c.updated_at)) out.add(c.id);
      continue;
    }
    const off = isOffAir(c.created_at);
    if (c.spotlight || lately(off ? c.updated_at : c.created_at)) out.add(c.id);
    // Every off-air cut carries the same date: which is newest is when it was last written.
    const at = Date.parse(off ? c.updated_at : c.created_at);
    const key = `${c.film}|${off ? 'off' : 'on'}`;
    const was = newest.get(key);
    if (!was || was.at < at) newest.set(key, { id: c.id, at });
  }
  for (const { id } of newest.values()) out.add(id);
  return out;
}
