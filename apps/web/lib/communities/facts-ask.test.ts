/** A place's facts asked for once and put in plain words (phase1307). */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { type FactsTables, factsTestDb } from './__tests__/facts-db';

/** What Codex answers, by what it is asked: the ask itself, the rewording, the check, the sections, the heads. */
const codex = vi.hoisted(() => ({
  asks: [] as string[],
  answer: '{"good":[],"watch":[]}',
  /** What the check against the pages says of a fact, by its id; "ok" of the rest. */
  held: {} as Record<string, object>,
  fail: '',
}));
vi.mock('../insights/codex', () => ({
  RESEARCH_CODEX_MODEL: 'the-model',
  runCodex: async (prompt: string, opts: { label?: string }) => {
    if (codex.fail) throw new Error(codex.fail);
    codex.asks.push(opts.label ?? '');
    const ids = [...prompt.matchAll(/"id": "(f\d+)"/g)].map((m) => m[1]);
    const text = prompt.includes('Say which section each fact below goes under')
      ? JSON.stringify({
          facts: [...prompt.matchAll(/"id": "([gw]\d+)"/g)].map((m) => ({
            id: m[1],
            section: 'community',
          })),
        })
      : prompt.includes('Put every fact below under one of three heads')
        ? JSON.stringify({ perk: [], know: ids, heads_up: [] })
        : prompt.includes('hold the fact against it')
          ? JSON.stringify({
              facts: ids.map((id) => ({ id, verdict: 'ok', ...(codex.held[id as string] ?? {}) })),
            })
          : prompt.includes('Hold each rewrite') || prompt.includes('hold each rewrite')
            ? JSON.stringify({ facts: ids.map((id) => ({ id, verdict: 'ok' })) })
            : prompt.includes('Put every one of them in plain words')
              ? JSON.stringify({
                  facts: ids.map((id) => ({
                    id,
                    side: 'good',
                    line: `Plain ${id}`,
                    why: 'Plain why.',
                  })),
                })
              : codex.answer;
    return {
      text,
      tokens: 100,
      seconds: 1,
      searches: 0,
      model: 'the-model',
      reasoning: 'low',
    };
  },
}));
const { askFactsOf, factsAsked, factsAskedAmong, factsDone, factsOnce } = await import(
  './facts-ask'
);
const { factRowsOf } = await import('./facts-store');

const found = (...lines: string[]) =>
  JSON.stringify({
    good: lines.map((line) => ({
      line,
      why: 'It says so.',
      source: 'https://city.example/page',
    })),
    watch: [],
  });
const lake = { id: 'lake', name: 'Lake Heights' };

let t: FactsTables;
const rowsOf = (table: string) => (t[table] ?? []) as Array<Record<string, unknown>>;
beforeEach(() => {
  t = {};
  codex.asks = [];
  codex.held = {};
  codex.fail = '';
  codex.answer = found('No city property tax', 'Own school district');
});

describe('askFactsOf', () => {
  it('takes a community’s answer as its plain words: the ask writes them, and nothing is asked again', async () => {
    codex.answer = JSON.stringify({
      good: [
        {
          line: 'You can fish in the lake',
          why: 'Only owners may.',
          source: 'https://x.example/a',
        },
      ],
      watch: [
        {
          line: 'Changes need approval',
          why: 'So it is everywhere.',
          source: 'https://x.example/b',
          off: 'everywhere',
        },
      ],
    });
    await askFactsOf(factsTestDb(t), 'community', lake, 'the ask');
    // The ask, then the check that holds each fact a page may print against its page.
    // Then the section of the page each printed fact goes under (phase1530).
    expect(codex.asks).toEqual([
      'facts lake',
      'facts check lake',
      'facts section lake',
      'facts tier lake',
    ]);
    expect(
      rowsOf('community_facts').map((r) => [
        r.plain_side,
        r.plain_line,
        r.left_out,
        Boolean(r.worded_at),
        r.section ?? null,
      ]),
    ).toEqual([
      ['good', 'You can fish in the lake', null, true, 'community'],
      ['watch', 'Changes need approval', 'everywhere', true, null],
    ]);
    expect(rowsOf('content_stamps').map((r) => r.track)).toEqual([
      'facts',
      'facts.section',
      'facts.tier',
    ]);
  });

  it('takes a city’s answer as its plain words too, holds it against its pages, and leaves the city its newest answer alone', async () => {
    t.city_facts = factRowsOf(
      'city',
      'lake',
      JSON.parse(found('One of the first ask’s')),
      'facts',
      '2026-12-25T00:00:00Z',
    );
    codex.held = { f2: { verdict: 'drop', wrong: 'the page does not say it' } };
    const asked = await askFactsOf(factsTestDb(t), 'city', lake, 'the ask');
    expect(codex.asks).toEqual(['city facts lake', 'city facts check lake', 'facts tier lake']);
    expect(asked.checked).toEqual({ fixed: 0, dropped: 1, closed: 0 });
    expect(rowsOf('city_facts').map((r) => [r.line, r.plain_line])).toEqual([
      ['No city property tax', 'No city property tax'],
    ]);
  });

  it('takes an area’s answer as a city’s: one list read into its groups, plain words by the ask, checked, the newest answer alone', async () => {
    t.metro_area_facts = factRowsOf(
      'area',
      'lake',
      JSON.parse(found('One of the draft’s')),
      'facts',
      '2026-12-25T00:00:00Z',
    );
    const fact = (topic: string, side: string, line: string) => ({
      topic,
      side,
      line,
      why: 'It says so.',
      source: 'https://state.example/page',
      changes: 'move',
    });
    codex.answer = JSON.stringify({
      sides: ['Inside the ring road', 'Outside it'],
      facts: [
        fact('sides', 'good', 'A ring road divides the area'),
        fact('weather', 'watch', '47 days a year reach 90°F'),
        fact('weather', 'good', 'Snow is rare'),
        fact('no such group', 'good', 'Not kept'),
      ],
    });
    // The check drops the first fact it is shown: the weather group's good one, the groups being in their order.
    codex.held = { f1: { verdict: 'drop', wrong: 'the page does not say it' } };
    const asked = await askFactsOf(factsTestDb(t), 'area', lake, 'the ask');
    expect(codex.asks).toEqual(['area facts lake', 'area facts check lake', 'facts tier lake']);
    expect(asked.checked).toEqual({ fixed: 0, dropped: 1, closed: 0 });
    expect(
      rowsOf('metro_area_facts').map((r) => [r.topic, r.side, r.place, r.line, r.plain_line]),
    ).toEqual([
      ['sides', 'good', 1, 'A ring road divides the area', 'A ring road divides the area'],
      ['weather', 'watch', 0, '47 days a year reach 90°F', '47 days a year reach 90°F'],
    ]);
  });

  it('keeps nothing and words nothing for a trial', async () => {
    const asked = await askFactsOf(factsTestDb(t), 'community', lake, 'the ask', { keep: false });
    expect(asked.rows).toHaveLength(2);
    expect(rowsOf('community_facts')).toEqual([]);
    expect(codex.asks).toEqual([
      'facts lake',
      'facts check lake',
      'facts section lake',
      'facts tier lake',
    ]);
  });

  it('holds a community’s facts against their pages: one put right, one its page does not say, the rest as written', async () => {
    codex.answer = found('Homes are being built next door', 'A trail is open', 'Fish in the lake');
    codex.held = {
      f1: { verdict: 'fix', line: 'Homes are planned next door', why: 'Approved in May 2026.' },
      f2: { verdict: 'drop', wrong: 'the page is about another town' },
    };
    const asked = await askFactsOf(factsTestDb(t), 'community', lake, 'the ask');
    expect(asked.checked).toEqual({ fixed: 1, dropped: 1, closed: 0 });
    // As it was found stays in `line`; what a buyer reads is the check's.
    expect(rowsOf('community_facts').map((r) => [r.line, r.plain_line, r.plain_why])).toEqual([
      ['Homes are being built next door', 'Homes are planned next door', 'Approved in May 2026.'],
      ['Fish in the lake', 'Fish in the lake', 'It says so.'],
    ]);
  });

  it('leaves a community its newest answer alone: what earlier asks found of it is deleted', async () => {
    const at = '2026-12-25T00:00:00Z';
    t.community_facts = [
      ...factRowsOf('community', 'lake', JSON.parse(found('An old one')), 'facts', at),
      ...factRowsOf('community', 'other', JSON.parse(found('Another place’s')), 'facts', at),
    ];
    await askFactsOf(factsTestDb(t), 'community', lake, 'the ask');
    expect(rowsOf('community_facts').map((r) => [r.community_id, r.line])).toEqual([
      ['other', 'Another place’s'],
      ['lake', 'No city property tax'],
      ['lake', 'Own school district'],
    ]);
    // An answer with nothing in it leaves the place with none.
    codex.answer = '{"good":[],"watch":[]}';
    await askFactsOf(factsTestDb(t), 'community', lake, 'the ask');
    expect(rowsOf('community_facts').map((r) => r.community_id)).toEqual(['other']);
  });

  it('keeps a place’s second answer only where its page gets more facts by it', async () => {
    const lines = () => rowsOf('community_facts').map((r) => r.plain_line);
    await askFactsOf(factsTestDb(t), 'community', lake, 'the ask');
    codex.answer = found('A pool', 'A lake');
    await askFactsOf(factsTestDb(t), 'community', lake, 'the ask', { moreThan: 2 });
    expect(lines()).toEqual(['No city property tax', 'Own school district']);
    codex.answer = found('A pool', 'A lake', 'A trail');
    await askFactsOf(factsTestDb(t), 'community', lake, 'the ask', { moreThan: 2 });
    expect(lines()).toEqual(['A pool', 'A lake', 'A trail']);
  });

  it('keeps nothing of an ask whose check gave no verdict: the place stays unasked', async () => {
    codex.held = { f1: { id: 'x' }, f2: { id: 'y' } };
    await expect(askFactsOf(factsTestDb(t), 'community', lake, 'the ask')).rejects.toThrow(
      /no verdict/,
    );
    expect(rowsOf('community_facts')).toEqual([]);
    expect(await factsAsked(factsTestDb(t), 'community', 'lake')).toBe(false);
  });
});

describe('factsOnce', () => {
  it('asks a place that was never asked, keeps what is found and words it', async () => {
    const done = await factsOnce(factsTestDb(t), 'city', lake, () => 'the ask');
    expect(done).toEqual({ asked: true, found: 2, worded: 2 });
    expect(codex.asks).toEqual(['city facts lake', 'city facts check lake', 'facts tier lake']);
    expect(rowsOf('city_facts').map((r) => [r.city_id, r.line, r.plain_line, r.asked_by])).toEqual([
      ['lake', 'No city property tax', 'No city property tax', 'facts'],
      ['lake', 'Own school district', 'Own school district', 'facts'],
    ]);
    // The ask says which version made them: asking and wording are one thing, on one track.
    expect(rowsOf('content_stamps').map((s) => [s.level, s.place_id, s.track])).toEqual([
      ['city', 'lake', 'city.facts'],
      ['city', 'lake', 'facts.tier'],
    ]);
  });

  it('does not ask again a place asked alone before, and words only what is unworded', async () => {
    const db = factsTestDb(t);
    await factsOnce(db, 'community', lake, () => 'the ask');
    codex.asks = [];
    const again = await factsOnce(db, 'community', lake, () => {
      throw new Error('no prompt is built for a place that is not asked');
    });
    expect(again).toEqual({ asked: false, found: 2, worded: 2 });
    expect(codex.asks).toEqual([]);
  });

  it('sorts under their heads the facts of a place whose sorting failed, with nobody asking', async () => {
    const db = factsTestDb(t);
    await factsOnce(db, 'city', lake, () => 'the ask');
    for (const r of rowsOf('city_facts')) Object.assign(r, { tier: null, tier_rank: null });
    codex.asks = [];
    await factsOnce(db, 'city', lake, () => 'the ask');
    expect(codex.asks).toEqual(['facts tier lake']);
    expect(rowsOf('city_facts').every((r) => r.tier)).toBe(true);
    // And one that has them all is not asked again.
    codex.asks = [];
    await factsOnce(db, 'city', lake, () => 'the ask');
    expect(codex.asks).toEqual([]);
  });

  it('asks alone a community whose facts were only ever found inside a research', async () => {
    t.community_facts = factRowsOf(
      'community',
      'lake',
      JSON.parse(found('Found beside twenty places')),
      'research',
      '2026-12-24T00:00:00Z',
    );
    const done = await factsOnce(factsTestDb(t), 'community', lake, () => 'the ask');
    expect(done.asked).toBe(true);
    expect(codex.asks[0]).toBe('facts lake');
    // The answer asked alone is the newest: the page is made from it.
    expect(done.found).toBe(2);
  });

  it('remembers an ask that found nothing, and does not ask a second time', async () => {
    codex.answer = '{"good":[],"watch":[]}';
    const db = factsTestDb(t);
    expect(await factsOnce(db, 'area', lake, () => 'the ask')).toEqual({
      asked: true,
      found: 0,
      worded: 0,
    });
    expect(t.metro_area_facts ?? []).toEqual([]);
    expect(await factsAsked(db, 'area', 'lake')).toBe(true);
    expect((await factsOnce(db, 'area', lake, () => 'the ask')).asked).toBe(false);
  });

  it('leaves a place whose ask failed unasked, so the next run asks again', async () => {
    const db = factsTestDb(t);
    codex.fail = 'usage limit reached';
    await expect(factsOnce(db, 'city', lake, () => 'the ask')).rejects.toThrow(/usage limit/);
    expect(await factsAsked(db, 'city', 'lake')).toBe(false);
    codex.fail = '';
    expect((await factsOnce(db, 'city', lake, () => 'the ask')).asked).toBe(true);
  });
});

describe('factsAskedAmong', () => {
  it('names the places asked alone, by a kept answer or by the ask’s stamp', async () => {
    t.community_facts = [
      ...factRowsOf('community', 'a', JSON.parse(found('One')), 'facts', '2026-12-25T00:00:00Z'),
      ...factRowsOf('community', 'b', JSON.parse(found('Two')), 'research', '2026-12-25T00:00:00Z'),
    ];
    t.content_stamps = [
      { level: 'community', place_id: 'c', track: 'facts', version: 1 },
      // A draft before the track's first version, stamped from history: not an ask on record.
      { level: 'community', place_id: 'd', track: 'facts', version: 0 },
    ];
    const asked = await factsAskedAmong(factsTestDb(t), 'community', ['a', 'b', 'c', 'd']);
    expect([...asked].sort()).toEqual(['a', 'c']);
  });
});

describe('factsDone', () => {
  it('counts the newest answer and how much of it is in plain words', () => {
    const rows = factRowsOf(
      'city',
      'lake',
      JSON.parse(found('One', 'Two')),
      'facts',
      '2026-12-25T00:00:00Z',
    );
    expect(factsDone(rows, true)).toEqual({ asked: true, found: 2, worded: 0 });
    expect(factsDone([], false)).toEqual({ asked: false, found: 0, worded: 0 });
  });
});
