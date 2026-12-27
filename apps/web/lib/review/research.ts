import { type FactRow, factsToCome } from '@/lib/communities/facts-store';
import type { TourDb } from '@/lib/poi/tour-steps/shared';
import { readByIds } from '@/lib/supabase/paginate';
import { z } from 'zod';

const ANSWER = 'step_results->agent_research->agents->gemini_a';

const read = async <T>(sb: TourDb, ids: readonly string[], columns: string) =>
  (await readByIds(ids, (batch, from, to) =>
    sb.from('community_tour_runs').select(columns).in('id', batch).order('id').range(from, to),
  )) as unknown as T[];

/** A community's research as /review prints it: the run that holds its newest answer. */
export interface Researched {
  id: string;
  name: string;
  city: string | null;
  /** When it was answered. */
  since: string;
  /** Which wording it was asked with (`promptKey`). */
  key: string;
}

const words = z.string().catch('');
const listOf = <T extends z.ZodTypeAny>(item: T) => z.array(item).catch([]);
const fact = z.object({ line: words, why: words, source: words });
const answer = z.object({
  narrative_angle: words,
  sits: words,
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
  farther: listOf(
    z.object({ name: words, what: words, approx_miles: z.number().nullable().catch(null) }),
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
  /** When it was answered. */
  since: string;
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
    ran_at: string | null;
    model: string | null;
    parsed: unknown;
  }>(
    sb,
    ids,
    `id, community_id, prompt:step_results->agent_research->>prompt, ran_at:step_results->agent_research->>ran_at, model:${ANSWER}->>model, parsed:${ANSWER}->parsed`,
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
      return [
        r.id,
        {
          prompt: r.prompt ?? '',
          model: r.model,
          since: r.ran_at ?? '',
          answer: { ...said, ...facts },
        },
      ];
    }),
  );
}
