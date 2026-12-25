/**
 * The communities researched and waiting for a board, on /review (phase1297):
 * how many, which, and for each the prompt it was asked with and what came
 * back. Owner 2026-12-25: 「to review之前有一个待生产board的research个数」, then
 * 「不能只显示数字 要显示每个research用的prompt和对应的结果」.
 *
 * What research answered lies in `step_results`, which over every run is more
 * than one read may take: it is read by id, of the runs that are waiting.
 */
import { promptKey } from '@/lib/ai/research-versions';
import { type FactRow, factsToCome } from '@/lib/communities/facts-store';
import { type RunMark, researchedOf, startedOf } from '@/lib/fmls-stats/research-queue';
import type { TourDb } from '@/lib/poi/tour-steps/shared';
import { readAllPages, readByIds } from '@/lib/supabase/paginate';
import { z } from 'zod';

const ANSWER = 'step_results->agent_research->agents->gemini_a';
const MARK = `community_id, status, ok:${ANSWER}->ok, spotlight:step_results->spotlight->>agent_film_id`;

/** The runs of the communities no run of which is past `researching`. */
async function openRuns(sb: TourDb): Promise<string[]> {
  const runs = await readAllPages((from, to) =>
    sb.from('community_tour_runs').select('id, community_id, status').order('id').range(from, to),
  );
  const past = new Set(runs.filter((r) => r.status !== 'researching').map((r) => r.community_id));
  return runs.filter((r) => !past.has(r.community_id)).map((r) => r.id);
}

const read = async <T>(sb: TourDb, ids: readonly string[], columns: string) =>
  (await readByIds(ids, (batch, from, to) =>
    sb.from('community_tour_runs').select(columns).in('id', batch).order('id').range(from, to),
  )) as unknown as T[];

/** How many communities are researched and have no board: their film has not been started. */
export async function countToMake(sb: TourDb): Promise<number> {
  const marks = await read<RunMark>(sb, await openRuns(sb), MARK);
  const started = startedOf(marks);
  return [...researchedOf(marks)].filter((id) => !started.has(id)).length;
}

export interface Researched {
  id: string;
  name: string;
  city: string | null;
  /** When it was answered. */
  since: string;
  /** Which wording it was asked with (`promptKey`). */
  key: string;
}

/** Each of them, with its newest answer's run. Reads every prompt, 10 MB of them: keep the answer. */
export async function readToMake(sb: TourDb): Promise<Researched[]> {
  const rows = await read<
    RunMark & {
      id: string;
      prompt: string | null;
      ran_at: string | null;
      communities: { name: string; city: string | null } | null;
    }
  >(
    sb,
    await openRuns(sb),
    `id, ${MARK}, prompt:step_results->agent_research->>prompt, ran_at:step_results->agent_research->>ran_at, communities(name, city)`,
  );
  const started = startedOf(rows);
  const newest = new Map<string, Researched>();
  for (const r of rows) {
    if (r.ok !== true || started.has(r.community_id)) continue;
    const since = r.ran_at ?? '';
    if ((newest.get(r.community_id)?.since ?? '') > since) continue;
    newest.set(r.community_id, {
      id: r.id,
      name: r.communities?.name ?? '—',
      city: r.communities?.city ?? null,
      since,
      key: promptKey(r.prompt ?? ''),
    });
  }
  return [...newest.values()];
}

const words = z.string().catch('');
const listOf = <T extends z.ZodTypeAny>(item: T) => z.array(item).catch([]);
const fact = z.object({ line: words, why: words, source: words });
const answer = z.object({
  narrative_angle: words,
  community_site: words,
  good: listOf(fact),
  watch: listOf(fact),
  age: z.object({ min: z.number(), rule: words, source: words }).optional().catch(undefined),
  pois: listOf(
    z.object({
      name: words,
      bucket: words,
      why: words,
      approx_miles: z.number().nullable().catch(null),
      source: words,
      confidence: words,
    }),
  ),
  around: listOf(
    z.object({ name: words, highlight: words, approx_miles: z.number().nullable().catch(null) }),
  ),
  buckets_deliberately_skipped: listOf(z.object({ bucket: words, why: words })),
});
export type ResearchAnswer = z.infer<typeof answer>;

/** A stored answer as the page draws it; what is missing or misshapen in it is empty. PURE. */
export const answerOf = (parsed: unknown): ResearchAnswer =>
  answer.parse(parsed && typeof parsed === 'object' ? parsed : {});

export interface ResearchDetail {
  prompt: string;
  model: string | null;
  answer: ResearchAnswer;
}

/**
 * The prompt and the answer of these runs, by run id. The facts are the ones
 * the prompt brought; a community whose facts were asked for alone (phase1296)
 * has them in `community_facts`.
 */
export async function readAnswers(
  sb: TourDb,
  ids: readonly string[],
): Promise<Map<string, ResearchDetail>> {
  const rows = await read<{
    id: string;
    community_id: string;
    prompt: string | null;
    model: string | null;
    parsed: unknown;
  }>(
    sb,
    ids,
    `id, community_id, prompt:step_results->agent_research->>prompt, model:${ANSWER}->>model, parsed:${ANSWER}->parsed`,
  );
  const alone = new Map<string, FactRow[]>();
  for (const f of (await readByIds(
    [...new Set(rows.map((r) => r.community_id))],
    (batch, from, to) =>
      sb
        .from('community_facts')
        .select('*')
        .in('community_id', batch)
        .order('community_id')
        .order('answer')
        .order('side')
        .order('place')
        .range(from, to),
  )) as FactRow[])
    alone.set(f.community_id, [...(alone.get(f.community_id) ?? []), f]);
  return new Map(
    rows.map((r) => {
      const said = answerOf(r.parsed);
      const facts =
        said.good.length + said.watch.length > 0
          ? {}
          : factsToCome(alone.get(r.community_id) ?? []);
      return [r.id, { prompt: r.prompt ?? '', model: r.model, answer: { ...said, ...facts } }];
    }),
  );
}
