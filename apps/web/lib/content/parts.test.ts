import { describe, expect, it } from 'vitest';
import { LAYERS, LEVELS, PARTS, tracksOfStep } from './parts';
import { didTheWork, stampRows } from './stamps';
import { TRACKS, TRACK_KEYS, currentVersion } from './versions';

describe('the parts of a place’s content', () => {
  it('names each part once, with its two names and a layer there is', () => {
    expect(new Set(PARTS.map((p) => p.key)).size).toBe(PARTS.length);
    for (const p of PARTS) {
      expect(p.en && p.zh, p.key).toBeTruthy();
      if (p.layer) expect(LAYERS, p.key).toContain(p.layer);
      for (const level of LEVELS) expect(p.at, p.key).toHaveProperty(level);
    }
  });

  it('stands only on tracks there are, and every track is some part’s', () => {
    const used = new Set(
      PARTS.flatMap((p) => LEVELS.flatMap((level) => [...(p.at[level]?.tracks ?? [])])),
    );
    for (const t of used) expect(TRACKS, t).toHaveProperty(t);
    expect([...used].sort()).toEqual([...TRACK_KEYS].sort());
  });

  it('says what a finished step stands on at each level', () => {
    expect(tracksOfStep('community', 'plan')).toEqual(['plan.rules', 'curate']);
    expect(tracksOfStep('city', 'plan')).toEqual(['city.film.rules', 'curate']);
    expect(tracksOfStep('area', 'research')).toEqual(['area.research']);
    expect(tracksOfStep('city', 'page')).toEqual(['around.notes', 'city.known']);
    expect(tracksOfStep('community', 'resolve')).toEqual([]);
  });

  it('leaves a place’s facts to the ask and the wording that make them', () => {
    // The step asks a place once: most of its runs make nothing to stamp.
    for (const level of LEVELS) expect(tracksOfStep(level, 'facts')).toEqual([]);
    expect(tracksOfStep('community', 'research')).toEqual(['research']);
    const facts = PARTS.find((p) => p.key === 'facts');
    expect(facts?.selfStamped).toBe(true);
    expect(LEVELS.map((level) => facts?.at[level]?.steps)).toEqual([
      ['facts'],
      ['facts'],
      ['facts'],
    ]);
  });
});

describe('a stamp', () => {
  it('is one row a track, at the version the track stands at today', () => {
    const rows = stampRows({ level: 'city', placeId: 'c1', runId: 'r1' }, ['city.research', 'tag']);
    expect(rows).toEqual([
      {
        level: 'city',
        place_id: 'c1',
        track: 'city.research',
        version: currentVersion('city.research'),
        model: null,
        run_id: 'r1',
      },
      { level: 'city', place_id: 'c1', track: 'tag', version: 1, model: null, run_id: 'r1' },
    ]);
  });

  it('is not written for a step that failed, was passed over, or carried another run’s answer', () => {
    expect(didTheWork({ ok: true, places: 14 })).toBe(true);
    expect(didTheWork(undefined)).toBe(true);
    expect(didTheWork({ error: 'no_photos' })).toBe(false);
    expect(didTheWork({ skipped: 'community film' })).toBe(false);
    expect(didTheWork({ reused: 'run 12ab' })).toBe(false);
  });
});
