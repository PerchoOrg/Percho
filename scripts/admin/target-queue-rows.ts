/**
 * The film targets with their Percho rows and what the runs say of them, read
 * once for the jobs that work through them by rank: `research-loop.ts`
 * (phase1189), `board-loop.ts` (phase1219) and the count that ranks them
 * (`build-film-targets.ts`, phase1304).
 *
 * Runs as service role from scripts/admin/ (CLAUDE.md §3); the environment is
 * the reference worktree's.
 */

import { existsSync, readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createClient } from '@supabase/supabase-js';
import { communityNameIssue } from '../../apps/web/lib/communities/explore-audit.js';
import { titleCaseName } from '../../apps/web/lib/communities/naming.js';
import {
  type RunMark,
  boardQueue,
  researchQueue,
  researchedOf,
  startedOf,
} from '../../apps/web/lib/fmls-stats/research-queue.js';
import {
  type QueueRow,
  type QueueTarget,
  type Reach,
  inReach,
  ownRowFarther,
  pickRow,
  settleRow,
  tidyName,
} from '../../apps/web/lib/fmls-stats/target-queue.js';
import type { TargetForm } from '../../apps/web/lib/fmls-stats/targets.js';
import { readAllPages } from '../../apps/web/lib/supabase/paginate.js';
import { slugify } from '../../apps/web/lib/utils/slug.js';

/**
 * Before the first count gave every row its rank among all (phase1304), a
 * later list's ranks followed the one before: the second list's twelfth read #1012.
 */
const LIST_RANKS = 1000;

/**
 * Targets whose own row stands farther from their sales than `pickRow` reaches
 * (phase1224): the feed's subdivision name → the row's slug. Read by a person,
 * kept beside the rows made by hand (`data/target-communities.json`).
 */
const PINNED: Record<string, string> = JSON.parse(
  readFileSync(
    join(dirname(fileURLToPath(import.meta.url)), 'data', 'target-communities.json'),
    'utf8',
  ),
).pinned;

/** A service client on the reference worktree's `.env.local`. */
// biome-ignore lint/suspicious/noExplicitAny: the step modules take TourDb
export function targetDb(): any {
  const file = join(homedir(), 'Workspace', 'Percho', '.env.local');
  if (existsSync(file)) {
    for (const m of readFileSync(file, 'utf8').matchAll(/^([A-Z0-9_]+)=(.*)$/gm)) {
      const [, name, value] = m;
      if (name && value !== undefined && !process.env[name]) {
        process.env[name] = value.trim().replace(/^"|"$/g, '');
      }
    }
  }
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) {
    console.error('NEXT_PUBLIC_SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY not found');
    process.exit(1);
  }
  return createClient(url, key, { auth: { persistSession: false } });
}

/**
 * What the runs say of every community, and every row with a position: with
 * them, which Percho row a target is (`rowOf`). Read once; the count and the
 * queues settle a target's row the same way.
 */
// biome-ignore lint/suspicious/noExplicitAny: the step modules take TourDb
export async function readQueueWorld(sb: any) {
  const [runs, rows] = await Promise.all([
    readAllPages((from, to) =>
      sb
        .from('community_tour_runs')
        .select(
          'community_id, status, ok:step_results->agent_research->agents->gemini_a->ok, spotlight:step_results->spotlight->>agent_film_id',
        )
        .order('id')
        .range(from, to),
    ) as Promise<RunMark[]>,
    readAllPages((from, to) =>
      sb
        .from('communities')
        .select('id, slug, name, lat, lng, source, city')
        // A row folded into another (`merge-communities.ts`) is inactive: not a target's.
        .eq('status', 'active')
        .not('lat', 'is', null)
        .order('id')
        .range(from, to),
    ) as Promise<QueueRow[]>,
  ]);
  const started = startedOf(runs);
  const researched = researchedOf(runs);
  const worked = new Set([...started, ...researched]);
  // A target's row: the one a person pinned; else the one of its name near its
  // sales, kept only if the name is its own or its film is begun (`settleRow`);
  // else its own name a little farther off. None of these: it is given a row.
  const rowOf = (target: {
    fmlsKey: string;
    city: string;
    lat: number | null;
    lng: number | null;
  }): QueueRow | null =>
    rows.find((r) => r.slug === PINNED[target.fmlsKey]) ??
    settleRow(target, pickRow(target, rows, worked), started, communityNameIssue) ??
    ownRowFarther(target, rows, communityNameIssue);
  return { rows, started, researched, rowOf };
}

/**
 * The targets within `reach`, by their rank among all, each with its Percho
 * row: those still to research and those passed over (`researchQueue`), and
 * those researched whose film has not been started (`boardQueue`). A row the
 * list no longer holds (under five sales a year since it was listed) is not
 * offered.
 */
// biome-ignore lint/suspicious/noExplicitAny: the step modules take TourDb
export async function readTargetQueue(sb: any, reach: Reach = { lists: [1] }) {
  const [targets, world] = await Promise.all([
    readAllPages((from, to) =>
      sb
        .from('film_targets')
        .select(
          'phase, fmls_key, name, city, county, form, rank, lat, lng, overall_rank, counted_at',
        )
        .eq('kind', 'community')
        .order('id')
        .range(from, to),
    ) as Promise<
      Array<{
        phase: number;
        fmls_key: string;
        name: string;
        city: string;
        county: string;
        form: string | null;
        rank: number;
        lat: number | null;
        lng: number | null;
        overall_rank: number | null;
        counted_at: string | null;
      }>
    >,
    readQueueWorld(sb),
  ]);
  const { rows, started, researched, rowOf } = world;
  const input = {
    targets: targets
      .filter((t) => inReach({ phase: t.phase, overallRank: t.overall_rank }, reach))
      // Counted, and without a rank: the list has let it go.
      .filter((t) => !(t.counted_at && t.overall_rank === null))
      .map((t) => ({
        fmlsKey: t.fmls_key,
        name: t.name,
        city: t.city,
        county: t.county,
        form: t.form as TargetForm | null,
        // Until the first count, the order the lists were written in.
        rank: t.overall_rank ?? (t.phase - 1) * LIST_RANKS + t.rank,
        lat: t.lat,
        lng: t.lng,
        row: rowOf({ fmlsKey: t.fmls_key, city: t.city, lat: t.lat, lng: t.lng }),
      })),
    researched,
    started,
    nameIssue: communityNameIssue,
  };
  const listed = new Map(
    targets.map((t) => [
      `${t.fmls_key}|${t.county}`,
      { phase: t.phase, overallRank: t.overall_rank },
    ]),
  );
  return {
    ...researchQueue(input),
    boards: boardQueue(input),
    rows,
    /** Whether one of these targets is also within another job's reach. */
    within: (t: QueueTarget, other: Reach) => {
      const row = listed.get(`${t.fmlsKey}|${t.county ?? ''}`);
      return row ? inReach(row, other) : false;
    },
  };
}

/**
 * A row for each target that has none, at the middle of its FMLS sales
 * (phase1233 — owner 2026-12-24: 「没有就建 不用再问了 除非有conflict」; and of
 * the conflicts, a row of a like name near: 「你来定」, phase1235 — which row
 * a target keeps is `settleRow`, and what is left comes here). `community:profile
 * <slug…> --apply` writes the new rows' pages; the caller runs it. The row is
 * kept on its target (`film_targets.row_id`, phase1304).
 */
export async function makeMissingRows(
  // biome-ignore lint/suspicious/noExplicitAny: the step modules take TourDb
  sb: any,
  missing: readonly QueueTarget[],
  rows: QueueRow[],
  apply: boolean,
): Promise<{ made: string[] }> {
  const taken = new Set(rows.map((r) => r.slug));
  const made: string[] = [];
  for (const t of missing) {
    if (t.lat === null || t.lng === null) continue;
    // The feed's own spelling, unless it carries a recorder's "Ph I": then the name without it.
    const name = communityNameIssue(t.name) ? titleCaseName(t.fmlsKey) : tidyName(t.name);
    const county = t.county ?? '';
    const base = slugify(name, { fallback: 'community' });
    const slugs = [base, `${base}-${slugify(t.city)}`, `${base}-${slugify(county)}-county`].filter(
      (s) => !taken.has(s),
    );
    for (const slug of slugs) {
      if (apply) {
        const { data: row, error } = await sb
          .from('communities')
          .insert({
            name,
            slug,
            city: t.city,
            county,
            state: 'GA',
            lat: t.lat,
            lng: t.lng,
            source: 'fmls',
            kind: 'subdivision',
            status: 'active',
          })
          .select('id')
          .single();
        // A row without a position holds the slug: the next one is tried.
        if (error?.code === '23505') continue;
        if (error) throw new Error(`row for ${name}: ${error.message}`);
        // The target's row, for what reads coverage before the next count (`coverage-read.ts`).
        const { error: kept } = await sb
          .from('film_targets')
          .update({ row_id: row.id })
          .eq('kind', 'community')
          .eq('fmls_key', t.fmlsKey)
          .eq('county', county);
        if (kept) console.warn(`row for ${name} not kept on its target: ${kept.message}`);
      }
      taken.add(slug);
      made.push(slug);
      break;
    }
  }
  return { made };
}
