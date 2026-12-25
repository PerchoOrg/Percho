import { factRows, factRowsOf } from '@/lib/communities/facts-store';
/** A community's facts on /review: which are shown, and what dropping one does (phase1288). */
import { beforeEach, describe, expect, it } from 'vitest';
import { packFacts, tapFact, unpackFacts } from './fact-marks';
import { dropFacts, readFacts, withoutDropped } from './facts';

type Row = Record<string, unknown>;
type Tables = Record<string, Row[]>;

/** The PostgREST calls these functions make, over rows in memory. */
function db(tables: Tables) {
  const from = (table: string) => {
    let kept = tables[table] ?? [];
    let change: Row | null = null;
    const run = () => {
      if (change) for (const r of kept) Object.assign(r, change);
      return { data: kept.map((r) => ({ ...r })), error: null };
    };
    const chain = {
      select: (columns: string) => {
        if (columns.includes('profile->facts'))
          kept = kept.map((r) => ({
            id: r.id,
            facts: (r.profile as { facts?: unknown } | null)?.facts ?? null,
          }));
        return chain;
      },
      eq: (k: string, v: unknown) => {
        kept = kept.filter((r) => r[k] === v);
        return chain;
      },
      in: (k: string, v: unknown[]) => {
        kept = kept.filter((r) => v.includes(r[k]));
        return chain;
      },
      update: (v: Row) => {
        change = v;
        return chain;
      },
      upsert: (rows: Row[]) => {
        tables[table] = [...(tables[table] ?? []), ...rows];
        return Promise.resolve({ error: null });
      },
      single: () => Promise.resolve({ ...run(), data: run().data[0] ?? null }),
      // biome-ignore lint/suspicious/noThenProperty: a PostgREST query is awaited as it stands
      then: (done: (r: unknown) => unknown) => Promise.resolve(run()).then(done),
    };
    return chain;
  };
  return { from } as unknown as Parameters<typeof readFacts>[0];
}

const fact = (line: string) => ({ line, why: 'One sentence.', source: 'https://example-hoa.org' });
const board = (state = 'review') => ({
  id: 'board',
  community_id: 'lake',
  run_id: 'run',
  state,
});

const found = (answer: { good?: unknown; watch?: unknown }, at = '2026-12-25T00:00:00Z') =>
  factRows('lake', answer, 'facts', at) as unknown as Row[];

let t: Tables;
const page = () => t.communities?.[0]?.profile as Row | null;
const lines = async (state?: string) => {
  const f = (await readFacts(db(t), [board(state)])).get('board');
  return f && [f.onPage, f.good.map((x) => x.line), f.watch.map((x) => x.line)];
};
beforeEach(() => {
  t = {
    communities: [{ id: 'lake', profile: { asOf: '2026-12-25' } }],
    community_facts: found({
      good: [fact('Private lake')],
      watch: [fact('One way in'), fact('Rail line')],
    }),
  };
});
const onPage = () => {
  t.communities = [
    {
      id: 'lake',
      profile: { asOf: '2026-12-25', facts: { good: [fact('Sail')], watch: [fact('Trains')] } },
    },
  ];
};

describe('the facts a board is shown with', () => {
  it('are what was found until the page has its own', async () => {
    expect(await lines()).toEqual([false, ['Private lake'], ['One way in', 'Rail line']]);
    onPage();
    expect(await lines()).toEqual([true, ['Sail'], ['Trains']]);
  });

  it('are the newest answer’s, in plain words where they are written', async () => {
    const [one, two] = found({ good: [fact('Lake'), fact('Dues')] }, '2026-12-26T00:00:00Z');
    t.community_facts?.push(
      { ...one, plain_side: 'good', plain_line: 'Sail on a lake', plain_why: 'It is private.' },
      { ...two, plain_side: 'good', plain_line: 'You pay', plain_why: 'x', left_out: 'everywhere' },
    );
    expect(await lines()).toEqual([false, ['Sail on a lake'], []]);
  });

  it('are the page’s alone once the film is on show', async () => {
    expect(await lines('show')).toBeUndefined();
  });

  it('are held to the rules a page’s are, and a city has none', async () => {
    t.community_facts = found({ good: [fact('Safe streets')], watch: [{ line: 'No source' }] });
    expect(await lines()).toBeUndefined();
    expect((await readFacts(db(t), [{ ...board(), community_id: null }])).size).toBe(0);
  });
});

describe('dropping a fact', () => {
  it('leaves it off the board, and the page is not touched before it has facts', async () => {
    expect(await dropFacts(db(t), board(), 'me', ['One way in'])).toBe(true);
    expect(await lines()).toEqual([false, ['Private lake'], ['Rail line']]);
    expect(page()).toEqual({ asOf: '2026-12-25' });
    expect(t.community_facts_dropped).toEqual([
      { community_id: 'lake', side: 'watch', dropped_by: 'me', ...fact('One way in') },
    ]);
  });

  it('takes it off a page that has it, and the rest of the page stays', async () => {
    onPage();
    expect(await dropFacts(db(t), board('show'), 'me', ['Sail'])).toBe(true);
    expect(page()).toEqual({ asOf: '2026-12-25', facts: { good: [], watch: [fact('Trains')] } });
    expect(await dropFacts(db(t), board('show'), 'me', ['Trains'])).toBe(true);
    expect(page()).toEqual({ asOf: '2026-12-25' });
  });

  it('can be asked twice, and does nothing for a line that is no longer there', async () => {
    onPage();
    await dropFacts(db(t), board(), 'me', ['Sail']);
    expect(await dropFacts(db(t), board(), 'me', ['Sail'])).toBe(true);
    expect(t.community_facts_dropped).toHaveLength(1);
    expect(await dropFacts(db(t), board(), 'me', ['Trains', 'Reworded'])).toBe(false);
    expect(t.community_facts_dropped).toHaveLength(1);
  });

  it('finishes a page left as it was by a drop that failed half way', async () => {
    onPage();
    t.community_facts_dropped = [{ community_id: 'lake', ...fact('Sail') }];
    expect(await dropFacts(db(t), board('show'), 'me', ['Sail'])).toBe(true);
    expect(page()?.facts).toEqual({ good: [], watch: [fact('Trains')] });
  });
});

describe('withoutDropped', () => {
  it('goes by the line, whatever its capitals, and says when nothing is left', () => {
    const all = { good: [fact('Private lake')], watch: [] };
    expect(withoutDropped(all, ['Another'])).toEqual(all);
    expect(withoutDropped(all, ['private LAKE '])).toBeNull();
  });
});

describe('the marks kept in the browser', () => {
  it('go on and off with a tap, and come back as they were', () => {
    const one = tapFact(tapFact(new Map(), 'a', 'x'), 'a', 'y');
    expect([...(unpackFacts(packFacts(one)).get('a') ?? [])]).toEqual(['x', 'y']);
    expect(packFacts(tapFact(tapFact(one, 'a', 'x'), 'a', 'y'))).toBe('[]');
    for (const bad of [null, '{', '{"a":1}', '[1,["a",2]]']) expect(unpackFacts(bad).size).toBe(0);
  });
});

describe('a city’s and a metro area’s facts', () => {
  const cityBoard = {
    id: 'b',
    kind: 'city',
    community_id: null,
    city_id: 'mill',
    run_id: 'r',
    state: 'review',
  };
  const areaBoard = { ...cityBoard, id: 'a', kind: 'area', city_id: null, metro_area_id: 'metro' };
  const of = (
    level: 'city' | 'area',
    place: string,
    lines: string[],
    at = '2026-12-25T00:00:00Z',
  ) => factRowsOf(level, place, { good: lines.map(fact) }, 'facts', at) as unknown as Row[];
  const shown = async (b: Parameters<typeof readFacts>[1][number]) => {
    const f = (await readFacts(db(t), [b])).get(b.id);
    return f && [f.kept, f.onPage, f.good.map((x) => x.line)];
  };
  beforeEach(() => {
    t = {
      city_facts: of('city', 'mill', ['No city property tax', 'Own school district']),
      metro_area_facts: of('area', 'metro', ['Free pre-K by lottery']),
    };
  });

  it('are shown under its board from its own table, kept and on no page', async () => {
    expect(await shown(cityBoard)).toEqual([
      true,
      false,
      ['No city property tax', 'Own school district'],
    ]);
    expect(await shown(areaBoard)).toEqual([true, false, ['Free pre-K by lottery']]);
    // A board of a place with none shows none.
    expect(await shown({ ...cityBoard, city_id: 'elsewhere' })).toBeUndefined();
  });

  it('are marked on their rows, and a marked one stays out when found again in the same words', async () => {
    expect(await dropFacts(db(t), cityBoard, 'me', ['Own school district'])).toBe(true);
    expect(await shown(cityBoard)).toEqual([true, false, ['No city property tax']]);
    expect(t.city_facts?.map((r) => [r.line, r.dropped_by ?? null])).toEqual([
      ['No city property tax', null],
      ['Own school district', 'me'],
    ]);
    // Asked again: the newest answer has it once more, and it is still off.
    t.city_facts?.push(
      ...of(
        'city',
        'mill',
        ['Own school district', 'Trash is yours to hire'],
        '2026-12-26T00:00:00Z',
      ),
    );
    expect(await shown(cityBoard)).toEqual([true, false, ['Trash is yours to hire']]);
    // Marked twice is marked once; a line that is not shown changes nothing.
    expect(await dropFacts(db(t), cityBoard, 'me', ['Own school district'])).toBe(true);
    expect(await dropFacts(db(t), cityBoard, 'me', ['Never shown'])).toBe(false);
  });
});
