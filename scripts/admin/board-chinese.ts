/**
 * A board's lines in Chinese, for a reviewer who reads /review in it
 * (phase1395; owner 2026-12-28: 「review里选择中文 那么台词和facts能显示中文吗？
 * 我们应该在生产的时候已经有翻译好的了吧？」).
 *
 * The four languages of the app are written after a film is cut, from its
 * subtitles (`translate-app.ts`). A board is read before that. So the run whose
 * lines were just written, and which stops there for its board, has them put
 * into Chinese at once (`run-community-tour.ts`): one small ask on the Codex
 * plan. They are kept on the run by their English (`photos.narration.zh`), so
 * a line written again since has none, and never among the app's own words.
 *
 *   pnpm --filter @percho/web review:chinese              # every board waiting whose lines have none
 *   pnpm --filter @percho/web review:chinese <board id…>
 *
 * A line that comes back unanswered is shown in English. Runs as service role
 * from scripts/admin/ (CLAUDE.md §3).
 */
import { existsSync, readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createClient } from '@supabase/supabase-js';
import { askWords } from '../../apps/web/lib/ai/words.js';
import { spaced, strangeWord } from '../../apps/web/lib/lang/film.js';
import { scriptPrompt } from '../../apps/web/lib/lang/translate-prompts.js';
import type { TourScope } from '../../apps/web/lib/poi/tour-steps/scope.js';
import { type TourDb, getRun, saveStep } from '../../apps/web/lib/poi/tour-steps/shared.js';

interface Photos {
  narration?: { segments?: Array<{ text?: string }>; zh?: Record<string, string> };
}

/** How many of the run's lines were put into Chinese; what it has already is not asked for. */
export async function linesInChinese(
  sb: TourDb,
  scope: TourScope,
  runId: string,
  place?: string,
): Promise<number> {
  const run = await getRun(sb, runId, scope);
  const photos = run?.step_results.photos as unknown as Photos | undefined;
  const all = (photos?.narration?.segments ?? []).flatMap((s) => s.text?.trim() || []);
  const had = photos?.narration?.zh ?? {};
  const lines = all.filter((l) => !had[l]);
  if (!run || !photos || lines.length === 0) return 0;
  const answer = await askWords(scriptPrompt(lines), {
    label: 'translate board zh',
    ...(place ? { place } : {}),
  });
  if (!answer.ok) throw new Error(answer.error);
  const zh: Record<string, string> = Object.fromEntries(
    all.flatMap((l) => (had[l] ? [[l, had[l]]] : [])),
  );
  let said = 0;
  for (const row of answer.text.split('\n')) {
    const [, n, text] = /^\s*(\d+)\s*[|｜]\s*(.+?)\s*$/.exec(row) ?? [];
    const line = lines[Number(n) - 1];
    if (!line || !text || strangeWord(line, text)) continue;
    zh[line] = spaced(text);
    said += 1;
  }
  // Read again: the ask took a while, and a line may have been written over since.
  const now = await getRun(sb, runId, scope);
  const still = now?.step_results.photos as unknown as Photos | undefined;
  if (!now || !still?.narration) return 0;
  await saveStep(sb, now, 'photos', { ...still, narration: { ...still.narration, zh } });
  return said;
}

async function main() {
  const file = join(homedir(), 'Workspace', 'Percho', '.env.local');
  if (existsSync(file))
    for (const [, name, value] of readFileSync(file, 'utf8').matchAll(/^([A-Z0-9_]+)=(.*)$/gm))
      if (name && value !== undefined && !process.env[name])
        process.env[name] = value.trim().replace(/^"|"$/g, '');
  const { readBoards, scopeOf } = await import('../../apps/web/lib/review/boards.js');
  const sb = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL ?? '',
    process.env.SUPABASE_SERVICE_ROLE_KEY ?? '',
    { auth: { persistSession: false } },
  ) as unknown as TourDb;
  const named = process.argv.slice(2);
  const { data, error } = await (named.length > 0
    ? sb.from('film_boards').select('id, run_id').in('id', named)
    : sb.from('film_boards').select('id, run_id').eq('state', 'review'));
  if (error) throw new Error(error.message);
  const runOf = new Map(data.map((b) => [b.id, b.run_id]));
  for (const id of runOf.keys()) {
    const [board] = await readBoards(sb, [id], '', true);
    const without = board?.groups.filter((g) => g.say && !g.zh).length ?? 0;
    if (!board || without === 0) continue;
    const said = await linesInChinese(sb, scopeOf(board.kind), runOf.get(id) ?? '', board.name);
    console.log(`${board.name}: ${said} line(s) in Chinese, ${without} had none`);
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url))
  main().catch((err) => {
    console.error(err instanceof Error ? err.message : err);
    process.exit(1);
  });
