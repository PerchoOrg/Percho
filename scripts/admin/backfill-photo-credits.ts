/**
 * Each Google photo's author on the clips of films already cut (phase1067).
 *
 * A film assembled from now on carries `credit` on every clip that shows a
 * Google photo (`tour-steps/assemble.ts`); the phone credits it on the frame
 * (`lib/feed/photo-credits.ts`). This writes the same field onto the films cut
 * before — community and city, every ready assembly — and nothing else: the
 * picture, the sound and the clip timings are untouched.
 *
 * Usage (from apps/web; reads the reference worktree's .env.local):
 *   pnpm tsx ../../scripts/admin/backfill-photo-credits.ts            # counts, writes nothing
 *   pnpm tsx ../../scripts/admin/backfill-photo-credits.ts --apply
 *
 * Runs as service role from scripts/admin/ (CLAUDE.md §3).
 */

import { existsSync, readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { createClient } from '@supabase/supabase-js';
import { creditOf } from '../../apps/web/lib/feed/photo-credits.js';
import type { Database } from '../../apps/web/lib/supabase/database.types.js';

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
if (!url || !key) throw new Error('NEXT_PUBLIC_SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY not set');
const APPLY = process.argv.includes('--apply');

type Clip = Record<string, unknown> & { photo_id?: unknown; credit?: unknown };

async function main() {
  const sb = createClient<Database>(url as string, key as string, {
    auth: { persistSession: false },
  });
  for (const table of ['tour_assemblies', 'city_tour_assemblies'] as const) {
    const rows: Array<{ id: string; ordered_clips: unknown }> = [];
    for (let from = 0; ; from += 500) {
      const { data, error } = await sb
        .from(table)
        .select('id, ordered_clips')
        .eq('status', 'ready')
        .order('id')
        .range(from, from + 499);
      if (error) throw error;
      rows.push(...(data ?? []));
      if (!data || data.length < 500) break;
    }
    const ids = [
      ...new Set(
        rows.flatMap((r) =>
          Array.isArray(r.ordered_clips)
            ? (r.ordered_clips as Clip[]).map((c) => String(c.photo_id ?? '')).filter(Boolean)
            : [],
        ),
      ),
    ];
    const credit = new Map<string, string | null>();
    for (let i = 0; i < ids.length; i += 100) {
      const { data, error } = await sb
        .from('poi_photos')
        .select('id, source, attribution')
        .in('id', ids.slice(i, i + 100));
      if (error) throw error;
      for (const p of data ?? []) credit.set(p.id, creditOf(p));
    }
    let films = 0;
    let clips = 0;
    for (const r of rows) {
      if (!Array.isArray(r.ordered_clips)) continue;
      let changed = 0;
      const next = (r.ordered_clips as Clip[]).map((c) => {
        const name = credit.get(String(c.photo_id ?? '')) ?? null;
        if (!name || c.credit === name) return c;
        changed += 1;
        return { ...c, credit: name };
      });
      if (changed === 0) continue;
      films += 1;
      clips += changed;
      if (APPLY) {
        const { error } = await sb
          .from(table)
          .update({
            ordered_clips:
              next as unknown as Database['public']['Tables'][typeof table]['Update']['ordered_clips'],
          })
          .eq('id', r.id);
        if (error) throw error;
      }
    }
    console.log(
      `${table}: ${rows.length} ready, ${films} film(s) with ${clips} clip(s) ${APPLY ? 'credited' : 'to credit'}`,
    );
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
