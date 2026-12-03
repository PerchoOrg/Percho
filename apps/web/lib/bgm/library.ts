/**
 * The Music tab's one list (phase610): every track in the library, what it
 * is, whether it may be used, and how much it has been.
 *
 * Owner 2026-12-02: "music - need a big improvement and cleanup". The page
 * showed three palettes of rows with no way to tell a track in forty films
 * from one nobody had ever played; half the library sat unreviewed. This
 * turns the bucket listing, the state sidecar and the films' own records of
 * what they used into rows that can be sorted and flagged. Pure.
 */

import type { BgmState } from './storage';

export type TrackStatus = 'review' | 'approved' | 'rejected';

export interface LibraryTrack {
  /** `<palette>/<file>.mp3` — the key everywhere else. */
  path: string;
  palette: string;
  file: string;
  title: string;
  energy: string | null;
  role: string | null;
  tags: string[];
  source: string | null;
  seconds: number | null;
  status: TrackStatus;
  /** Finished films whose current record names this track. */
  uses: number;
  lastUsedAt: string | null;
  /** Things worth a second look, in words. */
  flags: string[];
}

export interface TrackUse {
  path: string;
  at: string;
}

/** `08-wholesome.mp3` → "Wholesome", for a track with no title of its own. */
export function titleFromFile(file: string): string {
  const words = file
    .replace(/\.mp3$/i, '')
    .replace(/^\d+[-_ ]/, '')
    .split(/[-_ ]+/)
    .filter(Boolean);
  return words.map((w) => w.charAt(0).toUpperCase() + w.slice(1)).join(' ') || file;
}

export function buildLibrary(
  files: readonly { palette: string; file: string }[],
  state: Pick<BgmState, 'rejected' | 'pending' | 'meta' | 'seconds'>,
  uses: readonly TrackUse[],
): LibraryTrack[] {
  const rejected = new Set(state.rejected);
  const pending = new Set(state.pending ?? []);
  const useCount = new Map<string, { n: number; last: string }>();
  for (const u of uses) {
    const cur = useCount.get(u.path);
    useCount.set(u.path, { n: (cur?.n ?? 0) + 1, last: cur && cur.last > u.at ? cur.last : u.at });
  }

  const tracks = files.map(({ palette, file }): LibraryTrack => {
    const path = `${palette}/${file}`;
    const meta = state.meta?.[path];
    const used = useCount.get(path);
    return {
      path,
      palette,
      file,
      title: meta?.title ?? titleFromFile(file),
      energy: meta?.energy ?? null,
      role: meta?.role ?? null,
      tags: meta?.tags ?? [],
      source: meta?.source ?? null,
      seconds: state.seconds?.[path] ?? null,
      // Unreviewed wins over rejected: a regenerated file can be in both lists.
      status: pending.has(path) ? 'review' : rejected.has(path) ? 'rejected' : 'approved',
      uses: used?.n ?? 0,
      lastUsedAt: used?.last ?? null,
      flags: [],
    };
  });

  const titles = new Map<string, number>();
  for (const t of tracks) {
    if (t.status === 'rejected') continue;
    const key = t.title.trim().toLowerCase();
    titles.set(key, (titles.get(key) ?? 0) + 1);
  }
  const mostUsed = Math.max(0, ...tracks.map((t) => t.uses));
  for (const t of tracks) {
    if (t.status !== 'rejected' && (titles.get(t.title.trim().toLowerCase()) ?? 0) > 1) {
      t.flags.push('same title as another track');
    }
    // The curation rule is instrumental only; a stock file says what it is in its name.
    if (/vocal/i.test(t.file)) t.flags.push('"vocal" in the file name');
    if (t.status === 'approved' && t.uses === 0) t.flags.push('never used');
    if (t.status !== 'approved' && t.uses > 0) t.flags.push('in a film, but not approved');
    if (t.seconds !== null && t.seconds < 75) t.flags.push('short — loops in most films');
    if (mostUsed >= 8 && t.uses === mostUsed) t.flags.push('the most used');
  }
  return tracks;
}

export interface LibraryCounts {
  total: number;
  review: number;
  approved: number;
  rejected: number;
  neverUsed: number;
  /** Share of all uses taken by the five most used tracks. */
  topFiveShare: number | null;
}

export function libraryCounts(tracks: readonly LibraryTrack[]): LibraryCounts {
  const by = (s: TrackStatus) => tracks.filter((t) => t.status === s).length;
  const uses = tracks.map((t) => t.uses).sort((a, b) => b - a);
  const all = uses.reduce((n, u) => n + u, 0);
  return {
    total: tracks.length,
    review: by('review'),
    approved: by('approved'),
    rejected: by('rejected'),
    neverUsed: tracks.filter((t) => t.status === 'approved' && t.uses === 0).length,
    topFiveShare: all > 0 ? uses.slice(0, 5).reduce((n, u) => n + u, 0) / all : null,
  };
}
