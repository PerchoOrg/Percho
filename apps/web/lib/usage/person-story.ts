/**
 * What one person did in a visit, in the words somebody would tell it in
 * (phase1264): places by name, the cards passed added up, and the events that
 * are only the app's own housekeeping left out. Pure.
 */
import { type PlaceBook, refOf, screenOf } from './people';
import { type UsageRow, describeEvent } from './summary';

/** Under this a film was passed, not watched. */
const PASSED_MS = 3_000;

const QUESTIONS: Record<string, string> = {
  'q-why': 'why they are looking',
  'q-budget': 'budget',
  'q-agent-area': 'where they sell',
};
/** A question card's id as a heading: `to-trees-vs-new-streets` → "trees vs new streets". */
export const questionWords = (id: string): string =>
  QUESTIONS[id] ?? id.replace(/^(to|q)-/, '').replace(/-/g, ' ');

const TOLD_AS_IT_IS = new Set(['link_open', 'role_pick', 'auth', 'tutorial_end']);

export function story(rows: readonly UsageRow[], book: PlaceBook): { at: string; text: string }[] {
  const sorted = [...rows].sort((a, b) => a.at.localeCompare(b.at));
  const out: { at: string; text: string }[] = [];
  let passed = 0;
  let passedAt = '';
  const flush = () => {
    if (passed > 0)
      out.push({ at: passedAt, text: `Passed ${passed} card${passed === 1 ? '' : 's'}` });
    passed = 0;
  };
  const say = (at: string, text: string) => {
    flush();
    if (out[out.length - 1]?.text !== text) out.push({ at, text });
  };
  const typed = sorted.filter((r) => r.type === 'search');
  for (const r of sorted) {
    const p = (r.payload && typeof r.payload === 'object' ? r.payload : {}) as Record<
      string,
      unknown
    >;
    const ref = refOf(r);
    const name = (ref && book(ref)?.name) || 'a place no longer in the app';
    const s = (v: unknown) => Math.round((typeof v === 'number' ? v : 0) / 1000);
    switch (r.type) {
      case 'app_open':
        // Coming back to it within a visit is not worth a line.
        if (p.cold === true || out.length + passed === 0) say(r.at, 'Opened the app');
        break;
      case 'swipe':
        if (p.cardType === 'tradeoff') {
          if (typeof p.answer === 'string')
            say(r.at, `Said “${p.answer}” — ${questionWords(String(p.cardId))}`);
        } else {
          if (passed === 0) passedAt = r.at;
          passed += 1;
        }
        break;
      case 'film_watch':
        if (Number(p.playedMs) >= PASSED_MS)
          say(
            r.at,
            `Watched ${name} — ${s(p.playedMs)} of ${s(p.durationMs)} s${p.loops ? ', more than once' : ''}`,
          );
        break;
      case 'screen_view': {
        const screen = screenOf(String(p.path ?? ''));
        if (screen === 'Feed') break;
        say(
          r.at,
          !ref
            ? `Went to ${screen}`
            : screen === 'Around a place'
              ? `Looked at what is around ${name}`
              : `Opened ${name}’s page`,
        );
        break;
      }
      case 'facts_open':
        say(r.at, `Read the facts of ${name}`);
        break;
      case 'save':
        say(r.at, `${p.on === true ? 'Saved' : 'Took back the save of'} ${name}`);
        break;
      case 'share_sent':
        say(r.at, `Shared ${name}`);
        break;
      case 'search': {
        const next = typed[typed.indexOf(r) + 1]?.payload as { q?: unknown } | undefined;
        const q = String(p.q ?? '');
        if (
          String(next?.q ?? '')
            .toLowerCase()
            .startsWith(q.toLowerCase()) &&
          next
        )
          break;
        const n = Number(p.cities ?? 0) + Number(p.communities ?? 0);
        say(r.at, `Searched “${q}” — ${n === 0 ? 'nothing found' : `${n} places`}`);
        break;
      }
      case 'finder_open':
        say(r.at, `Opened a place from Search’s finder, of ${Number(p.places ?? 0)}`);
        break;
      default:
        if (TOLD_AS_IT_IS.has(r.type)) say(r.at, describeEvent(r));
    }
  }
  flush();
  return out;
}
