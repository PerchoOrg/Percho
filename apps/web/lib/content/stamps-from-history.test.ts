import { buildResearchPrompt } from '@/lib/ai/community-tour-prompt';
import { RESEARCH_VERSIONS } from '@/lib/ai/research-versions';
import { describe, expect, it } from 'vitest';
import { stampsOfFacts, stampsOfRun } from './stamps-from-history';

const lake = {
  name: 'Lake Heights',
  city: 'Atlanta',
  state: 'GA',
  zip: '30319',
  lat: 33.9,
  lng: -84,
};

describe('the stamps of what was made before stamps were kept', () => {
  it('reads a community’s research version off the prompt its run kept', () => {
    const [s] = stampsOfRun('community', {
      id: 'r1',
      placeId: 'c1',
      research: {
        prompt: buildResearchPrompt(lake),
        ranAt: '2026-12-25T19:00:00Z',
        ok: true,
        model: 'gpt-6.3-astra',
      },
    });
    expect(s).toMatchObject({
      track: 'research',
      version: RESEARCH_VERSIONS.at(-1)?.v,
      basis: 'read',
      run_id: 'r1',
      place_id: 'c1',
      model: 'gpt-6.3-astra',
    });
  });

  it('tells a research no list knows, and a city’s, by its day', () => {
    const odd = stampsOfRun('community', {
      id: 'r1',
      placeId: 'c1',
      research: {
        prompt: 'an older wording',
        ranAt: '2026-08-19T12:00:00Z',
        ok: true,
        model: null,
      },
    });
    expect(odd[0]).toMatchObject({ track: 'research', basis: 'date' });
    const city = stampsOfRun('city', {
      id: 'r2',
      placeId: 'x',
      research: { prompt: null, ranAt: '2026-12-13T12:00:00Z', ok: true, model: null },
      scriptedAt: '2026-12-25T19:00:00Z',
    });
    expect(city.map((s) => [s.track, s.version, s.basis])).toEqual([
      ['city.research', 2, 'date'],
      ['city.film.rules', 3, 'date'],
    ]);
  });

  it('stamps no research that was not answered, and a plan by when it was made', () => {
    const stamps = stampsOfRun('community', {
      id: 'r1',
      placeId: 'c1',
      research: { prompt: 'x', ranAt: '2026-12-20T00:00:00Z', ok: false, model: null },
      plannedAt: '2026-12-24T23:30:00Z',
      aroundAt: '2026-12-24T23:00:00Z',
    });
    expect(stamps.map((s) => [s.track, s.version])).toEqual([
      ['plan.rules', 5],
      ['around.notes', 3],
    ]);
  });

  it('takes facts asked alone as the newest way of asking, and facts inside a research by their day', () => {
    expect(
      stampsOfFacts('c1', {
        askedBy: 'facts',
        foundAt: '2026-12-25T17:50:00Z',
        wordedAt: '2026-12-25T17:55:00Z',
      }).map((s) => [s.track, s.version]),
    ).toEqual([
      ['facts.ask', 3],
      ['facts.words', 3],
    ]);
    expect(
      stampsOfFacts('c1', {
        askedBy: 'research',
        foundAt: '2026-12-25T19:00:00Z',
        wordedAt: null,
      }).map((s) => [s.track, s.version]),
    ).toEqual([['facts.ask', 2]]);
    expect(
      stampsOfFacts('c1', {
        askedBy: 'films-2026-12-23',
        foundAt: '2026-12-23T12:00:00Z',
        wordedAt: null,
      })[0]?.version,
    ).toBe(1);
  });
});
