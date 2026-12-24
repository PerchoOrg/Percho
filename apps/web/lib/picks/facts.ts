/**
 * The facts of the communities on an agent's Community Picks (phase1214;
 * owner, 2026-12-23: 「在share的网页link里加上这部分compare的facts」, 「只加facts」):
 * what research found about each place itself — `profile.facts`, the lines the
 * comparison's Facts tab and the place's own page show — in the language the
 * agent chose for the client.
 *
 * The lines are free text, so the built-in dictionary does not know them: they
 * are rows of `translations`, written by the hourly job. One it has not reached
 * is said in English.
 */
import { sha } from '@/lib/lang/film';
import { createUncachedServiceClient } from '@/lib/supabase/server';
import { communityFactsSchema } from '@/lib/zod/community-profile';
import type { CommunityFacts } from '@percho/shared/community-profile';
import type { Lang } from '@percho/shared/lang';
import { tx } from '@percho/shared/lang-tx';
import { z } from 'zod';
import type { PickPagePlace } from './server';

const lineSchema = z.object({ text: z.string().min(1) });

/** A line's hash is 64 characters, and PostgREST sits behind an 8 KB header limit. */
const CHUNK = 60;

/** As `communityLines` lists a line for translation. */
const listed = (line: string) => line.replace(/\s+/g, ' ').trim();

const linesOf = (facts: CommunityFacts) =>
  [...facts.good, ...facts.watch].flatMap((f) => [listed(f.line), listed(f.why)]);

/** A place's facts with each line and reason in another language; where a fact is from stays. PURE. */
export function sayFacts(
  facts: CommunityFacts,
  lang: Lang,
  said: ReadonlyMap<string, string>,
): CommunityFacts {
  const say = (line: string) => said.get(sha(listed(line))) ?? tx(line, lang);
  const side = (list: CommunityFacts['good']) =>
    list.map((f) => ({ ...f, line: say(f.line), why: say(f.why) }));
  return { good: side(facts.good), watch: side(facts.watch) };
}

/** Place id → its facts, for the communities that have any. */
export async function placeFacts(
  places: readonly Pick<PickPagePlace, 'id' | 'kind'>[],
  lang: Lang,
): Promise<Map<string, CommunityFacts>> {
  const ids = places.filter((p) => p.kind === 'community').map((p) => p.id);
  if (ids.length === 0) return new Map();
  const client = createUncachedServiceClient();
  try {
    const { data, error } = await client
      .from('communities')
      .select('id, facts:profile->facts')
      .in('id', ids);
    if (error) throw new Error(`communities: ${error.message}`);
    const found = (data ?? []).flatMap((c) => {
      const facts = communityFactsSchema.safeParse(c.facts);
      return facts.success ? [[c.id, facts.data] as const] : [];
    });
    if (lang === 'en') return new Map(found);
    const shas = [...new Set(found.flatMap(([, f]) => linesOf(f)).map(sha))];
    const said = new Map<string, string>();
    for (let i = 0; i < shas.length; i += CHUNK) {
      const rows = await client
        .from('translations')
        .select('source_sha, value')
        .eq('lang', lang)
        .eq('kind', 'line')
        .in('source_sha', shas.slice(i, i + CHUNK));
      if (rows.error) throw new Error(`translations: ${rows.error.message}`);
      for (const row of rows.data) {
        const line = lineSchema.safeParse(row.value);
        if (line.success) said.set(row.source_sha, line.data.text);
      }
    }
    return new Map(found.map(([id, f]) => [id, sayFacts(f, lang, said)]));
  } catch (err) {
    console.warn('[picks] facts unavailable:', err instanceof Error ? err.message : err);
    return new Map();
  }
}
