/**
 * Which of the parts `run-share-cuts.ts` keeps on the Mac may go (phase1299).
 *
 * A folder a film, about 36 MB: the film under the mark and its sound, made by
 * that job from Stream and made again when missing. Nothing took them away, so
 * every film re-made left its old one behind: 30 GB on 2026-12-23, cleared by
 * hand, and 36 GB two days later, on a disk that ran full.
 */

/** `<film uid>-b<version>-t<trim>`, or `making-…` while one is made. */
const FOLDER = /^([0-9a-f]{32})-b(\d+)-t/;
/** A film replaced today may still be the one a phone shows, and shares. */
const GRACE_MS = 86_400_000;

/** The folders of films that no longer play, of an older design, or left half made. PURE. */
export function staleParts(
  folders: readonly { name: string; at: number }[],
  playing: ReadonlySet<string>,
  version: number,
  now: number,
): string[] {
  return folders
    .filter(({ name, at }) => {
      if (now - at < GRACE_MS) return false;
      if (name.startsWith('making-')) return true;
      const m = FOLDER.exec(name);
      return m !== null && (!playing.has(m[1] as string) || Number(m[2]) !== version);
    })
    .map((f) => f.name);
}
