/**
 * The phase's film targets with their Percho rows and what the runs say of
 * them, read once for the two jobs that work through them by rank:
 * `research-loop.ts` (phase1189) and `board-loop.ts` (phase1219).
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
  ownRowFarther,
  pickRow,
  settleRow,
  tidyName,
} from '../../apps/web/lib/fmls-stats/target-queue.js';
import type { TargetForm } from '../../apps/web/lib/fmls-stats/targets.js';
import { readAllPages } from '../../apps/web/lib/supabase/paginate.js';
import { slugify } from '../../apps/web/lib/utils/slug.js';

/** A later phase's ranks follow the one before: phase 2's twelfth reads #1012. */
export const PHASE_RANKS = 1000;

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
 * The targets of the phases asked for, by rank, each with its Percho row: those
 * still to research and those passed over (`researchQueue`), and those
 * researched whose film has not been started (`boardQueue`).
 */
// biome-ignore lint/suspicious/noExplicitAny: the step modules take TourDb
export async function readTargetQueue(sb: any, phases: readonly number[] = [1]) {
  const [targets, runs, rows] = await Promise.all([
    readAllPages((from, to) =>
      sb
        .from('film_targets')
        .select('phase, fmls_key, name, city, county, form, rank, lat, lng')
        .in('phase', [...phases])
        .eq('kind', 'community')
        .order('phase')
        .order('rank')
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
      }>
    >,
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
  const rowOf = (t: (typeof targets)[number]) => {
    const target = { fmlsKey: t.fmls_key, city: t.city, lat: t.lat, lng: t.lng };
    return (
      rows.find((r) => r.slug === PINNED[t.fmls_key]) ??
      settleRow(target, pickRow(target, rows, worked), started, communityNameIssue) ??
      ownRowFarther(target, rows, communityNameIssue)
    );
  };
  const input = {
    targets: targets.map((t) => ({
      fmlsKey: t.fmls_key,
      name: t.name,
      city: t.city,
      form: t.form as TargetForm | null,
      rank: (t.phase - 1) * PHASE_RANKS + t.rank,
      lat: t.lat,
      lng: t.lng,
      row: rowOf(t),
    })),
    researched,
    started,
    nameIssue: communityNameIssue,
  };
  return {
    ...researchQueue(input),
    boards: boardQueue(input),
    rows,
    /** A target's county, by its rank as read here: what a new row of it is filed under. */
    countyOf: new Map(targets.map((t) => [(t.phase - 1) * PHASE_RANKS + t.rank, t.county])),
  };
}

/**
 * A row for each target that has none, at the middle of its FMLS sales
 * (phase1233 — owner 2026-12-24: 「没有就建 不用再问了 除非有conflict」; and of
 * the conflicts, a row of a like name near: 「你来定」, phase1235 — which row
 * a target keeps is `settleRow`, and what is left comes here). `community:profile
 * <slug…> --apply` writes the new rows' pages; the caller runs it.
 */
export async function makeMissingRows(
  // biome-ignore lint/suspicious/noExplicitAny: the step modules take TourDb
  sb: any,
  missing: readonly QueueTarget[],
  rows: QueueRow[],
  countyOf: ReadonlyMap<number, string>,
  apply: boolean,
): Promise<{ made: string[] }> {
  const taken = new Set(rows.map((r) => r.slug));
  const made: string[] = [];
  for (const t of missing) {
    if (t.lat === null || t.lng === null) continue;
    // The feed's own spelling, unless it carries a recorder's "Ph I": then the name without it.
    const name = communityNameIssue(t.name) ? titleCaseName(t.fmlsKey) : tidyName(t.name);
    const county = countyOf.get(t.rank) ?? '';
    const base = slugify(name, { fallback: 'community' });
    const slugs = [base, `${base}-${slugify(t.city)}`, `${base}-${slugify(county)}-county`].filter(
      (s) => !taken.has(s),
    );
    for (const slug of slugs) {
      if (apply) {
        const { error } = await sb.from('communities').insert({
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
        });
        // A row without a position holds the slug: the next one is tried.
        if (error?.code === '23505') continue;
        if (error) throw new Error(`row for ${name}: ${error.message}`);
      }
      taken.add(slug);
      made.push(slug);
      break;
    }
  }
  return { made };
}
