/**
 * Which places stand on an older version of a part, and what making that part
 * again would take (phase1313) — the read behind "point at one thing and
 * redo only that" (CLAUDE.md §11; owner 2026-12-25: 「做到指哪打哪」).
 *
 *   pnpm --filter @percho/web content:behind                    # every track: places on show behind it
 *   pnpm --filter @percho/web content:behind research           # the places, by name, and the redo
 *   pnpm --filter @percho/web content:behind facts.ask --below 3 --all
 *
 * `--below N`: count versions under N (default: the track's newest version
 * that changed what comes out — `redoFrom`). `--all`: every place with the
 * part, not only the ones with a film on show. `--slugs`: the slugs alone, a
 * line each, to hand to another command.
 *
 * It reads and prints. Nothing is made again here: a redo is the owner's word,
 * with this count and price in front of him, and then the part's own step for
 * those places.
 */
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createClient } from '@supabase/supabase-js';
import { LEVELS, type Level, PARTS, type Part } from '../../apps/web/lib/content/parts.js';
import {
  TRACKS,
  TRACK_KEYS,
  type TrackKey,
  currentVersion,
  redoFrom,
} from '../../apps/web/lib/content/versions.js';
import { behind, readProduction } from '../../apps/web/lib/review/production.js';
import { readByIds } from '../../apps/web/lib/supabase/paginate.js';

const here = dirname(fileURLToPath(import.meta.url));
const ARGS = process.argv.slice(2);
const flag = (name: string) => {
  const i = ARGS.indexOf(name);
  return i >= 0 ? ARGS[i + 1] : undefined;
};
const TRACK = ARGS.find((a) => !a.startsWith('--') && a !== flag('--below'));
const ALL = ARGS.includes('--all');
const SLUGS = ARGS.includes('--slugs');

for (const p of [join(here, '../../.env.local'), join(here, '../../apps/web/.env.local')]) {
  if (!existsSync(p)) continue;
  for (const line of readFileSync(p, 'utf8').split('\n')) {
    const m = line.match(/^([A-Z_]+)=(.*)$/);
    if (m?.[1] && !process.env[m[1]]) process.env[m[1]] = (m[2] ?? '').replace(/^["']|["']$/g, '');
  }
}

/**
 * What a redo of each layer is, said once. The figures are what a place took
 * when they were measured (DEVLOG 2026-12-23 to 12-25): Codex is the plan's
 * allowance, not money; the map is money.
 */
const REDO: Record<NonNullable<Part['layer']>, string> = {
  page: 'the page is written again; no film is touched and nobody reviews. Codex only where the part asks a model (facts: ~23k tokens a place).',
  lines:
    'new lines over the same photographs (`retell` for a community), then voiced and cut again. ~10k Codex tokens a film; no map money; no board.',
  pictures:
    'a new board on /review and a person’s pass, then a render. ~75k Codex tokens and ~$0.75 of map calls a community.',
  research:
    'the film is made again from new research: ~23k Codex tokens, then everything a new board costs.',
};

const TABLES: Record<Level, string> = {
  community: 'communities',
  city: 'cities',
  area: 'metro_areas',
};

/** The part a track belongs to at a level, with the steps that make it. */
function partOf(track: TrackKey): { part: Part; level: Level; steps: readonly string[] } | null {
  for (const part of PARTS)
    for (const level of LEVELS) {
      const at = part.at[level];
      const tracks = [...(at?.tracks ?? []), ...Object.values(at?.stamps ?? {}).flat()];
      if (at && tracks.includes(track)) return { part, level, steps: at.steps };
    }
  return null;
}

async function main() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key)
    throw new Error('NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY required');
  const sb = createClient(url, key, { auth: { persistSession: false } });
  // biome-ignore lint/suspicious/noExplicitAny: an admin script's untyped client
  const data = await readProduction(sb as any);

  if (!TRACK) {
    console.log(
      'places with a film on show, made by a version that comes out otherwise than today’s:\n',
    );
    for (const t of TRACK_KEYS) {
      const n = behind(data.census[t], t);
      const from = redoFrom(t);
      const now = currentVersion(t);
      console.log(
        `  ${String(n).padStart(4)}  ${t.padEnd(18)} v${now}${from < now ? ` (as v${from} on)` : ''}  ${TRACKS[t].en}`,
      );
    }
    console.log('\n`content:behind <track>` names them and says what a redo takes.');
    return;
  }
  if (!(TRACK in TRACKS)) throw new Error(`no track "${TRACK}" — one of: ${TRACK_KEYS.join(', ')}`);
  const track = TRACK as TrackKey;
  const below = Number(flag('--below') ?? redoFrom(track));
  const of = partOf(track);
  const versions = ALL ? data.stamps : data.shown;
  const late = Object.entries(versions).flatMap(([place, stands]) => {
    const v = stands[track];
    const [level, id] = place.split(':') as [Level, string];
    return v !== undefined && v < below ? [{ level, id, v }] : [];
  });
  const names = new Map<string, { slug: string; name: string }>();
  for (const level of LEVELS) {
    const ids = late.filter((p) => p.level === level).map((p) => p.id);
    const rows = (await readByIds(ids, (batch, from, to) =>
      sb.from(TABLES[level]).select('id, slug, name').in('id', batch).order('id').range(from, to),
    )) as unknown as Array<{ id: string; slug: string; name: string }>;
    for (const r of rows) names.set(`${level}:${r.id}`, r);
  }
  const rows = late
    .map((p) => ({ ...p, ...(names.get(`${p.level}:${p.id}`) ?? { slug: p.id, name: '?' }) }))
    .sort((a, b) => a.v - b.v || a.name.localeCompare(b.name));
  if (SLUGS) {
    for (const r of rows) console.log(r.slug);
    return;
  }
  console.log(
    `${TRACKS[track].en} — ${rows.length} ${ALL ? 'place(s)' : 'place(s) on show'} below v${below} (it stands at v${currentVersion(track)})`,
  );
  const byVersion = new Map<number, number>();
  for (const r of rows) byVersion.set(r.v, (byVersion.get(r.v) ?? 0) + 1);
  console.log(
    `  ${[...byVersion]
      .sort((a, b) => a[0] - b[0])
      .map(([v, n]) => `v${v}: ${n}`)
      .join(' · ')}`,
  );
  for (const r of rows) console.log(`  v${r.v}  ${r.name}  (${r.slug})`);
  if (of?.part.layer) {
    const kind = of.level === 'community' ? '' : ` --${of.level}`;
    console.log(`\nA redo of this part (${of.part.en}; layer: ${of.part.layer}):`);
    console.log(`  ${REDO[of.part.layer]}`);
    if (of.steps.length > 0)
      console.log(
        `  a place: pnpm tour <slug>${kind} --steps ${of.steps.join(',')}  — on the owner’s word.`,
      );
  }
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
});
