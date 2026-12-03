/**
 * The rulings people have made on photos' subject boxes, with their reasons
 * (phase606) — newest first. Read before revising what the model is told
 * (`SUBJECT_RULES` in apps/web/lib/poi/subject-box.ts): the owner writes why
 * he approved or redrew a box so that the next proposal is better.
 *
 *   pnpm --filter @percho/web exec tsx ../../scripts/admin/subject-box-reviews.ts [--limit 200]
 */
import { createServiceClient } from '@/lib/supabase/server';

const argv = process.argv.slice(2);
const at = argv.indexOf('--limit');
const LIMIT = at >= 0 ? Number(argv[at + 1]) || 200 : 200;

async function main() {
  const sb = createServiceClient();
  const { data, error } = await sb
    .from('subject_box_reviews')
    .select('created_at, verdict, reason, box_before, kind_before, box_after, photo_id')
    .order('created_at', { ascending: false })
    .limit(LIMIT);
  if (error) throw new Error(error.message);
  const rows = data ?? [];
  const tally = new Map<string, number>();
  for (const r of rows) tally.set(r.verdict, (tally.get(r.verdict) ?? 0) + 1);
  console.log(
    `${rows.length} ruling(s): ${[...tally].map(([v, n]) => `${n} ${v}`).join(', ') || 'none'}`,
  );
  const fmt = (b: unknown) =>
    Array.isArray(b) ? b.map((n) => Number(n).toFixed(2)).join(',') : '-';
  for (const r of rows) {
    console.log(
      `${r.created_at.slice(0, 16)} ${r.verdict.padEnd(8)} ${r.photo_id.slice(0, 8)} ${(r.kind_before ?? '-').padEnd(5)} [${fmt(r.box_before)}] → [${fmt(r.box_after)}]  ${r.reason ?? ''}`,
    );
  }
}

main().catch((e) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
