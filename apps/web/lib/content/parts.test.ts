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

  it('stamps, where a step is named for it, that step’s own tracks and no others', () => {
    for (const p of PARTS)
      for (const level of LEVELS) {
        const at = p.at[level];
        for (const [step, tracks] of Object.entries(at?.stamps ?? {})) {
          expect(at?.steps, `${p.key} ${level}`).toContain(step);
          for (const t of tracks) expect(at?.tracks, `${p.key} ${level} ${step}`).toContain(t);
        }
      }
    expect(tracksOfStep('city', 'script')).toEqual(['city.script']);
    expect(tracksOfStep('city', 'cards')).toEqual(['city.cards']);
    expect(tracksOfStep('city', 'story')).toEqual(['city.story']);
    expect(tracksOfStep('city', 'shots')).toEqual(['city.shots']);
    // Asked only of a place with photos enough: stamped where the ask is answered.
    expect(tracksOfStep('city', 'fingerprint')).toEqual([]);
    expect(tracksOfStep('city', 'profile')).toEqual(['city.profile']);
    expect(tracksOfStep('area', 'script')).toEqual(['area.script']);
    expect(tracksOfStep('area', 'fingerprint')).toEqual([]);
  });

  it('leaves a community’s lines to the code that writes them', () => {
    // `plan` writes a new film's lines, a narrated cut's, or none; `retell` and `where` their own.
    expect(tracksOfStep('community', 'retell')).toEqual([]);
    expect(tracksOfStep('community', 'where')).toEqual([]);
    expect(tracksOfStep('community', 'plan')).not.toContain('lines.retell');
    const lines = PARTS.find((p) => p.key === 'lines')?.at.community;
    expect(lines?.stamps).toEqual({});
    expect(lines?.tracks).toEqual([
      'place.facts',
      'lines.narration',
      'lines.retell',
      'lines.where',
      'lines.without',
    ]);
    // The four other languages are stamped by the script that writes them.
    for (const level of LEVELS) expect(tracksOfStep(level, 'assemble')).toEqual([]);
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

describe('the pages a place links out to', () => {
  it('are stamped where they are looked up: most places are asked nothing', () => {
    const page = PARTS.find((p) => p.key === 'page');
    expect(page?.at.community?.tracks).toEqual(['place.links']);
    expect(page?.at.city?.steps).toContain('profile');
    for (const step of ['explore', 'page'])
      expect(tracksOfStep('community', step)).not.toContain('place.links');
    for (const step of ['profile', 'page'])
      expect(tracksOfStep('city', step)).not.toContain('place.links');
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
