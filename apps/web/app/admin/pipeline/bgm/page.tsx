/**
 * /admin/pipeline/bgm — the Music tab: the whole library as one list, with
 * one player (phase610).
 *
 * Owner 2026-12-02: "music - need a big improvement and cleanup". What was
 * here: three stacked palettes of rows, each row with its own player, nothing
 * saying which tracks films actually use — and 36 of 72 tracks still waiting
 * to be heard, so unusable. Now: every track a row with its length, status
 * and the number of finished films on it; a filter that opens on what is
 * waiting; one player with keys to approve or reject and move on. Adding
 * music (import, upload, generate) is unchanged, folded away at the bottom.
 *
 * "In films" is read from the films themselves — the `bgm` each finished
 * assembly recorded — over community, city and home films.
 *
 * requireAdmin() runs in the parent layout; this page uses the service-role
 * client because the `bgm` bucket has no authed select policy.
 */

import { requireAdmin } from '@/lib/auth/require-admin';
import { type FilmCut, buildLibrary, currentUses, libraryCounts } from '@/lib/bgm/library';
import { readBgmState } from '@/lib/bgm/state-store';
import { BGM_BUCKET, BGM_VIBES, type BgmVibe, bgmPublicUrl } from '@/lib/bgm/storage';
import type { Json } from '@/lib/supabase/database.types';
import { createUncachedServiceClient } from '@/lib/supabase/server';
import { formatAge } from '@/lib/worker-hub/format';
import { redirect } from 'next/navigation';
import { type BgmTrack, BgmVibeSection } from './BgmVibeSection';
import { MusicLibrary, type MusicRow } from './MusicLibrary';

export const dynamic = 'force-dynamic';

type Svc = ReturnType<typeof createUncachedServiceClient>;

async function listFiles(svc: Svc, vibe: BgmVibe): Promise<string[]> {
  const { data, error } = await svc.storage.from(BGM_BUCKET).list(vibe, {
    limit: 1000,
    sortBy: { column: 'name', order: 'asc' },
  });
  if (error) throw new Error(`music listing failed: ${error.message}`);
  return (data ?? []).map((o) => o.name).filter((n) => /\.mp3$/i.test(n));
}

/** Every finished cut and the track it recorded; `currentUses` counts films from them. */
async function readCuts(svc: Svc): Promise<FilmCut[]> {
  const out: FilmCut[] = [];
  const push = (
    film: string,
    cut: string,
    r: { bgm: Json | null; created_at: string; updated_at: string },
  ) => {
    const bgm = r.bgm;
    const path =
      bgm && typeof bgm === 'object' && !Array.isArray(bgm) && typeof bgm.path === 'string'
        ? bgm.path
        : null;
    out.push({ film, cut, path, createdAt: r.created_at, at: r.updated_at });
  };
  for (let from = 0; ; from += 1000) {
    const { data, error } = await svc
      .from('tour_assemblies')
      .select('community_id, bgm, created_at, updated_at')
      .eq('status', 'ready')
      .order('id')
      .range(from, from + 999);
    if (error) throw new Error(`tour_assemblies read failed: ${error.message}`);
    for (const r of data ?? []) push(`community ${r.community_id}`, '', r);
    if ((data ?? []).length < 1000) break;
  }
  for (let from = 0; ; from += 1000) {
    const { data, error } = await svc
      .from('city_tour_assemblies')
      .select('city_id, bgm, created_at, updated_at')
      .eq('status', 'ready')
      .order('id')
      .range(from, from + 999);
    if (error) throw new Error(`city_tour_assemblies read failed: ${error.message}`);
    for (const r of data ?? []) push(`city ${r.city_id}`, '', r);
    if ((data ?? []).length < 1000) break;
  }
  for (let from = 0; ; from += 1000) {
    const { data, error } = await svc
      .from('listing_tour_assemblies')
      .select('listing_id, surface, bgm, created_at, updated_at')
      .eq('status', 'ready')
      .order('id')
      .range(from, from + 999);
    if (error) throw new Error(`listing_tour_assemblies read failed: ${error.message}`);
    for (const r of data ?? []) push(`home ${r.listing_id}`, r.surface, r);
    if ((data ?? []).length < 1000) break;
  }
  return out;
}

export default async function MusicPage() {
  const admin = await requireAdmin();
  if (!admin) redirect('/auth/continue?redirect=%2Fadmin');

  const svc = createUncachedServiceClient();
  const [state, cuts, ...lists] = await Promise.all([
    readBgmState(),
    readCuts(svc),
    ...BGM_VIBES.map((v) => listFiles(svc, v)),
  ]);
  const files = BGM_VIBES.flatMap((palette, i) =>
    (lists[i] ?? []).map((file) => ({ palette, file })),
  );
  const library = buildLibrary(files, state, currentUses(cuts));
  const counts = libraryCounts(library);
  const now = Date.now();
  const rows: MusicRow[] = library.map((t) => ({
    ...t,
    url: bgmPublicUrl(t.palette, t.file),
    // Worded on the server: the browser's clock would not match its HTML.
    lastUsedLabel: t.lastUsedAt ? formatAge(t.lastUsedAt, now) : '—',
  }));

  const rejected = new Set(state.rejected);
  const pending = new Set(state.pending ?? []);
  const legacy = (vibe: BgmVibe): BgmTrack[] =>
    files
      .filter((f) => f.palette === vibe)
      .map(({ file }) => ({
        name: file,
        url: bgmPublicUrl(vibe, file),
        rejected: rejected.has(`${vibe}/${file}`),
        pending: pending.has(`${vibe}/${file}`),
        title: state.meta?.[`${vibe}/${file}`]?.title,
        tags: state.meta?.[`${vibe}/${file}`]?.tags,
        role: state.meta?.[`${vibe}/${file}`]?.role,
      }));

  const tiles: [string, string, string][] = [
    ['Tracks', String(counts.total), `${counts.approved} approved for films`],
    ['To review', String(counts.review), 'unheard — films cannot use them yet'],
    ['Never used', String(counts.neverUsed), 'approved, in no film'],
    [
      'Top five tracks',
      counts.topFiveShare === null ? '—' : `${Math.round(counts.topFiveShare * 100)}%`,
      'of all films use one of them',
    ],
  ];

  return (
    <div className="space-y-3">
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        {tiles.map(([label, value, sub]) => (
          <div key={label} className="rounded-2xl border border-line bg-surface p-4">
            <div className="text-ink2 text-xs">{label}</div>
            <div className="mt-1 font-semibold text-3xl tabular-nums leading-tight tracking-tight">
              {value}
            </div>
            <div className="mt-0.5 text-muted text-xs">{sub}</div>
          </div>
        ))}
      </div>

      <MusicLibrary rows={rows} counts={counts} />

      <details className="rounded-2xl border border-line bg-surface px-4 py-3">
        <summary className="cursor-pointer font-semibold text-sm">
          Add music, or delete rejected files — import, upload, generate
        </summary>
        <div className="mt-4 space-y-6">
          {BGM_VIBES.map((vibe) => (
            <BgmVibeSection key={vibe} vibe={vibe} tracks={legacy(vibe)} />
          ))}
          <p className="text-ink2 text-xs">
            Existing Kevin MacLeod tracks: Music by Kevin MacLeod (incompetech.com), licensed under
            CC BY 4.0. When adding tracks, make sure the licence permits commercial use;{' '}
            <code>docs/bgm/vibe-map.md</code> has the rules (instrumental, 80–100 BPM, no vocals).
          </p>
        </div>
      </details>
    </div>
  );
}
