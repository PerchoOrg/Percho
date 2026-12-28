/** The `facts` step of a film's run, at the three levels (phase1307). */
import { type FactsTables, factsTestDb } from '@/lib/communities/__tests__/facts-db';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AREA_TOUR, CITY_TOUR, COMMUNITY_TOUR } from './scope';
import type { RunRow } from './shared';

const codex = vi.hoisted(() => ({ prompts: [] as string[], fail: '' }));
vi.mock('@/lib/insights/codex', () => ({
  RESEARCH_CODEX_MODEL: 'the-model',
  runCodex: async (prompt: string) => {
    if (codex.fail) throw new Error(codex.fail);
    codex.prompts.push(prompt);
    const ids = [...prompt.matchAll(/"id": "(f\d+)"/g)].map((m) => m[1]);
    const text = /hold each rewrite|hold the fact against it/i.test(prompt)
      ? JSON.stringify({ facts: ids.map((id) => ({ id, verdict: 'ok' })) })
      : prompt.includes('Put every one of them in plain words')
        ? JSON.stringify({
            facts: ids.map((id) => ({ id, side: 'good', line: `Plain ${id}`, why: 'Plain why.' })),
          })
        : // An area's answer is one list, each fact with its group; the other levels' is two lists.
          prompt.startsWith('Someone in another state')
          ? '{"sides":["North","South"],"facts":[{"topic":"weather","side":"watch","line":"One fact","why":"It says so.","source":"https://a.example/page","changes":"move"}]}'
          : '{"good":[{"line":"One fact","why":"It says so.","source":"https://a.example/page"}],"watch":[]}';
    return { text, tokens: 100, seconds: 1, searches: 0, model: 'the-model', reasoning: 'low' };
  },
}));
const saved = vi.hoisted(() => [] as Array<[string, unknown]>);
vi.mock('./shared', () => ({
  saveStep: async (_sb: unknown, _run: unknown, step: string, result: unknown) => {
    saved.push([step, result]);
  },
}));
const { runFacts } = await import('./facts');

const run = (scope: RunRow['scope'], step_results: RunRow['step_results'] = {}): RunRow => ({
  id: 'run',
  entity_id: 'place',
  scope,
  status: 'researching',
  step_results,
});

let t: FactsTables;
beforeEach(() => {
  codex.prompts = [];
  codex.fail = '';
  saved.length = 0;
  t = {
    communities: [
      { id: 'place', name: 'Lake Heights', city: 'Atlanta', state: 'GA', website: null },
    ],
    cities: [
      {
        id: 'place',
        name: 'Milltown',
        state: 'GA',
        county: 'Mill',
        website: 'https://milltown.example',
        profile: { planning: [{ title: 'From the city’s own row' }] },
      },
    ],
    metro_areas: [
      {
        id: 'place',
        name: 'Greater Milltown',
        state: 'GA',
        states: ['GA', 'AL'],
        core_city: 'Milltown',
        census_name: 'Milltown-Oldtown, GA-AL',
        counties: ['13001', '13003'],
      },
    ],
  };
});

describe('runFacts', () => {
  it('asks a community by its own ask, whether its research is this run’s or carried', async () => {
    // Nothing of the run is read: a run that carries an earlier research asks all the same.
    const result = await runFacts(factsTestDb(t), run(COMMUNITY_TOUR));
    expect(result).toEqual({ ok: true, asked: true, found: 1, worded: 1 });
    expect(codex.prompts[0]).toContain('Neighbourhood: Lake Heights, Atlanta, GA');
    // And what it finds is held against its pages before it is kept (phase1342).
    expect(codex.prompts[1]).toContain('about Lake Heights, a neighbourhood in Atlanta, GA,');
    expect(saved).toEqual([['facts', { asked: true, found: 1, worded: 1 }]]);
    expect(t.community_facts).toHaveLength(1);
  });

  it('tells a city’s ask what its page prints: this run’s profile, else the city’s own row', async () => {
    const made = { fundamentals: { planning: [{ title: 'A new town green' }] } };
    await runFacts(factsTestDb(t), run(CITY_TOUR, { profile: made }));
    expect(codex.prompts[0]).toContain('City: Milltown, GA (Mill County)');
    expect(codex.prompts[0]).toContain('Planned or being built: A new town green');
    expect(t.city_facts).toHaveLength(1);

    t.city_facts = [];
    t.content_stamps = [];
    codex.prompts = [];
    await runFacts(factsTestDb(t), run(CITY_TOUR));
    expect(codex.prompts[0]).toContain('Planned or being built: From the city’s own row');
  });

  it('asks a metro area from its own table', async () => {
    await runFacts(factsTestDb(t), run(AREA_TOUR));
    expect(codex.prompts[0]).toContain(
      'Area: Greater Milltown (Milltown, GA); the Census Bureau\'s "Milltown-Oldtown, GA-AL" metropolitan area, 2 counties; it reaches into AL',
    );
    // Held against its page as the metro area around its core city, and kept with its group.
    expect(codex.prompts[1]).toContain(
      'about Greater Milltown, the metro area around Milltown, GA,',
    );
    expect(t.metro_area_facts).toMatchObject([{ topic: 'weather', side: 'watch' }]);
  });

  it('stops no film when the ask fails: the failure is saved on the run and the next run asks', async () => {
    codex.fail = 'codex: usage limit reached';
    const db = factsTestDb(t);
    const failed = await runFacts(db, run(COMMUNITY_TOUR));
    // No `error` key on what the runner is handed: the runner stops on one.
    expect(failed).toEqual({ ok: false, not_asked: 'codex: usage limit reached' });
    expect(saved).toEqual([['facts', { error: 'codex: usage limit reached' }]]);
    codex.fail = '';
    expect(await runFacts(db, run(COMMUNITY_TOUR))).toMatchObject({ ok: true, asked: true });
  });

  it('asks nothing on Vercel, and stops for a place that is not there', async () => {
    vi.stubEnv('VERCEL', '1');
    expect(await runFacts(factsTestDb(t), run(COMMUNITY_TOUR))).toHaveProperty('skipped');
    vi.unstubAllEnvs();
    t.communities = [];
    expect(await runFacts(factsTestDb(t), run(COMMUNITY_TOUR))).toMatchObject({
      error: 'not_found',
    });
    expect(codex.prompts).toEqual([]);
  });
});
