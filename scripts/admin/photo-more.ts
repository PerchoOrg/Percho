/**
 * The second reading (`lib/poi/photo-more.ts`, phase1370) for the photographs
 * already in the library: how much each draws one in, what of its place it
 * shows, whether the place is in use, and — of one filed as a community's own
 * — whether it shows another place.
 *
 * Owner 2026-12-27, of adding these answers to the photographs read before:
 * 「旧的也加字段」, and of reading the film candidates first: 「范围可以」. A film
 * candidate is a photograph not refused and scored 0.85 or better; 31,172 of
 * them the day this was written. A new photograph gets its second reading in
 * the `tag` step, so this is run once.
 *
 * Usage (from apps/web; reads the reference worktree's .env.local):
 *   pnpm photo:more --dry          how many are owed and what that costs; nothing read
 *   pnpm photo:more [--limit N]    read them, eight at a time
 *
 * Writes `ai_tags.more` and nothing else: no verdict, score or box changes. A
 * photograph that has its second reading is passed over, so a run that stops
 * is taken up where it stood. Ten failures running stop it: a spent credit
 * answers every call the same way.
 * Runs as service role from scripts/admin/ (CLAUDE.md §3).
 */
import { existsSync, readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { createClient } from '@supabase/supabase-js';
import { STRONG_PICTURE_SCORE } from '../../apps/web/lib/poi/picture-rule.js';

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

/** A read by the short prompt, measured on 157 photographs (phase1369). */
const PRICE = 0.00048;
const PAGE = 400;
const argv = process.argv.slice(2);
const dry = argv.includes('--dry');
const limit = argv.includes('--limit')
  ? Number(argv[argv.indexOf('--limit') + 1])
  : Number.POSITIVE_INFINITY;

const say = (line: string) => console.log(`${new Date().toISOString().slice(0, 16)}Z ${line}`);

async function main() {
  const sb = createClient(url as string, key as string, { auth: { persistSession: false } });
  const owed = () =>
    sb
      .from('poi_photos')
      .select('id', { count: 'exact', head: true })
      .neq('status', 'rejected')
      .not('tagged_at', 'is', null)
      .gte('ai_score', STRONG_PICTURE_SCORE)
      .is('ai_tags->more', null);
  const { count, error } = await owed();
  if (error) throw new Error(error.message);
  const many = Math.min(count ?? 0, limit);
  say(
    `${count} photograph(s) owed a second reading; ${many} to read, about $${(many * PRICE).toFixed(2)}`,
  );
  if (dry || many === 0) return;

  const { readPhotoMore } = await import('../../apps/web/lib/poi/photo-more.js');
  let read = 0;
  let failed = 0;
  let running = 0;
  let after = '';
  const parts = new Map<string, number>();
  const appeal = new Map<number, number>();
  let elsewhere = 0;
  while (read + failed < many && running < 10) {
    // By id, past the last one seen: a photograph that failed is not asked again in this run.
    let page = sb
      .from('poi_photos')
      .select('id')
      .neq('status', 'rejected')
      .not('tagged_at', 'is', null)
      .gte('ai_score', STRONG_PICTURE_SCORE)
      .is('ai_tags->more', null)
      .order('id')
      .limit(Math.min(PAGE, many - read - failed));
    if (after) page = page.gt('id', after);
    const { data, error: pageError } = await page;
    if (pageError) throw new Error(pageError.message);
    const ids = (data ?? []).map((r) => r.id as string);
    if (ids.length === 0) break;
    after = ids.at(-1) as string;
    for (let i = 0; i < ids.length && running < 10; i += 8) {
      const answers = await Promise.all(
        // biome-ignore lint/suspicious/noExplicitAny: lib/poi takes TourDb; this client is untyped
        ids
          .slice(i, i + 8)
          .map((id) => readPhotoMore(sb as any, id)),
      );
      for (const a of answers) {
        if (!a.ok || !a.more) {
          failed += 1;
          running += 1;
          if (running === 1 || running === 10) say(`  failed: ${a.error}`);
          continue;
        }
        running = 0;
        read += 1;
        parts.set(a.more.part, (parts.get(a.more.part) ?? 0) + 1);
        appeal.set(a.more.appeal, (appeal.get(a.more.appeal) ?? 0) + 1);
        if (a.more.elsewhere) elsewhere += 1;
      }
    }
    say(`  ${read} read, ${failed} failed`);
  }
  const sorted = <K>(m: Map<K, number>) =>
    [...m]
      .sort((a, b) => b[1] - a[1])
      .map(([k, n]) => `${k} ${n}`)
      .join(' · ');
  say(running >= 10 ? 'STOPPED: ten failures running' : 'done');
  say(
    `${read} read, ${failed} failed; filed as a community's own and showing another place: ${elsewhere}`,
  );
  say(`appeal: ${sorted(new Map([...appeal].sort((a, b) => a[0] - b[0])))}`);
  say(`part: ${sorted(parts)}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
