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
      research: {
        prompt: null,
        ranAt: '2026-12-13T12:00:00Z',
        ok: true,
        model: null,
      },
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
      research: {
        prompt: 'x',
        ranAt: '2026-12-20T00:00:00Z',
        ok: false,
        model: null,
      },
      plannedAt: '2026-12-24T23:30:00Z',
      aroundAt: '2026-12-24T23:00:00Z',
    });
    expect(stamps.map((s) => [s.track, s.version])).toEqual([
      ['plan.rules', 5],
      ['around.notes', 1],
      ['lines.narration', 1],
    ]);
  });

  it('tells a prompt of its own track by when its step last kept a result', () => {
    const city = stampsOfRun('city', {
      id: 'r2',
      placeId: 'x',
      askedAt: {
        profile: '2026-12-09T08:40:00Z',
        story: '2026-12-11T00:00:00Z',
        shots: '2026-12-08T00:00:00Z',
        fingerprint: '2026-12-25T20:00:00Z',
        script: '2026-12-25T20:00:00Z',
        cards: null,
        section: '2026-12-25T19:00:00Z',
        // A community's step: no track of a city's.
        place_facts: '2026-12-25T20:00:00Z',
      },
    });
    expect(city.map((s) => [s.track, s.version, s.basis])).toEqual([
      ['city.profile', 1, 'date'],
      ['city.story', 1, 'date'],
      // Older than the track's first version: before versions were kept.
      ['city.shots', 0, 'date'],
      ['scenes', 1, 'date'],
      ['city.script', 1, 'date'],
      ['city.section', 2, 'date'],
    ]);
    const area = stampsOfRun('area', {
      id: 'r3',
      placeId: 'a',
      askedAt: {
        script: '2026-12-25T02:00:00Z',
        fingerprint: '2026-12-25T20:00:00Z',
      },
    });
    expect(area.map((s) => [s.track, s.version])).toEqual([
      ['scenes', 1],
      ['area.script', 2],
    ]);
  });

  it('tells a community film’s lines by its kind: told from facts, or narrated', () => {
    const lines = (told: boolean, plannedAt: string) =>
      stampsOfRun('community', {
        id: 'r1',
        placeId: 'c1',
        told,
        plannedAt,
        askedAt: { place_facts: '2026-12-23T02:00:00Z' },
      })
        .filter((s) => s.track !== 'plan.rules')
        .map((s) => [s.track, s.version]);
    expect(lines(true, '2026-12-24T17:00:00Z')).toEqual([
      ['place.facts', 3],
      ['lines.told', 5],
    ]);
    expect(lines(false, '2026-12-24T17:00:00Z')).toEqual([
      ['place.facts', 3],
      ['lines.narration', 1],
    ]);
    // A telling before the told script began was a brief to the narration.
    expect(lines(true, '2026-12-20T00:00:00Z')).toEqual([
      ['place.facts', 3],
      ['lines.narration', 0],
    ]);
  });

  it('puts a community’s facts on their one track: asked alone is the newest, inside a research by how they were found and worded', () => {
    const of = (askedBy: string, foundAt: string, wordedAt: string | null) =>
      stampsOfFacts('c1', { askedBy, foundAt, wordedAt }).map((s) => [s.track, s.version]);
    expect(of('facts', '2026-12-25T17:50:00Z', '2026-12-25T17:55:00Z')).toEqual([['facts', 4]]);
    // By the list of seven and worded by the agreed standard.
    expect(of('research', '2026-12-25T10:30:00Z', '2026-12-25T11:00:00Z')).toEqual([['facts', 3]]);
    // The older three a side, worded since: the words are today's, the asking is not.
    expect(of('research', '2026-12-24T12:00:00Z', '2026-12-25T12:00:00Z')).toEqual([['facts', 2]]);
    expect(of('research', '2026-12-24T12:00:00Z', '2026-12-25T08:30:00Z')).toEqual([['facts', 2]]);
    // Never put in plain words: as found.
    expect(of('research', '2026-12-25T19:00:00Z', null)).toEqual([['facts', 1]]);
    expect(of('films-2026-12-23', '2026-12-23T12:00:00Z', null)).toEqual([['facts', 1]]);
  });
});
