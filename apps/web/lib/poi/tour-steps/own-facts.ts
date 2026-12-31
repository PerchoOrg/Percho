/**
 * A community's Facts read for its film (phase1347): its newest answer as a
 * page would print it, less what a reviewer marked on /review, and with the
 * facts a page leaves out only for being too long for its row
 * (`tour-orchestrator/own-facts.ts`).
 */

import { newestAnswer, readFactsOf } from '@/lib/communities/facts-store';
import { cleanOwnLines } from '@/lib/communities/own-lines';
import { usSpelling } from '@/lib/communities/us-spelling';
import { type OwnFact, factsForFilm } from '../tour-orchestrator/own-facts';
import type { TourDb } from './shared';

const key = (line: string) => usSpelling(line).trim().toLowerCase();

export async function ownFactsOf(sb: TourDb, communityId: string): Promise<OwnFact[]> {
  const [rows, marks] = await Promise.all([
    readFactsOf(sb, 'community', communityId),
    sb.from('community_facts_dropped').select('line').eq('community_id', communityId),
  ]);
  if (marks.error) throw new Error(`community_facts_dropped: ${marks.error.message}`);
  const off = new Set((marks.data ?? []).map((d) => key(d.line)));
  const facts = newestAnswer(rows)
    .filter(
      (r) =>
        r.plain_line &&
        r.plain_why &&
        (r.left_out === null || r.left_out === 'rule') &&
        !off.has(key(r.line)) &&
        !off.has(key(r.plain_line)),
    )
    .sort((a, b) =>
      a.plain_side === b.plain_side ? a.place - b.place : a.plain_side === 'good' ? -1 : 1,
    )
    .flatMap((r): OwnFact[] => {
      const side = r.plain_side ?? r.side;
      const fact = { line: r.plain_line as string, why: r.plain_why as string, source: r.source };
      // Every rule a page holds a line to but the width of its row.
      const ok = cleanOwnLines({ [side]: [fact] }, { inPlainWords: true, anyLength: true })[side];
      return ok.length ? [{ side, ...fact }] : [];
    });
  return factsForFilm(facts);
}
