import { describe, expect, it } from 'vitest';
import { refilled, withoutPeople } from './city-plan';

describe('withoutPeople (phase1022.3)', () => {
  const line = (say: string, ...photos: string[]) => ({
    say,
    shots: photos.map((photo) => ({ photo })),
  });
  const people = (photo: string) => photo.startsWith('man');

  it('drops a photo of people from a line that keeps another', () => {
    const got = withoutPeople(
      [line('Falcons Training Camp.', 'facade01', 'man00001'), line('The depot.', 'depot001')],
      people,
    );
    expect(got.lines[0]?.shots.map((s) => s.photo)).toEqual(['facade01']);
    expect(got.lines[1]?.shots.map((s) => s.photo)).toEqual(['depot001']);
    expect(got.dropped).toEqual(['man00001']);
    expect(got.held).toEqual([]);
  });

  it('keeps a line whose only photos show people, and says so', () => {
    const got = withoutPeople([line('A market.', 'man00001', 'man00002')], people);
    expect(got.lines[0]?.shots).toHaveLength(2);
    expect(got.dropped).toEqual([]);
    expect(got.held[0]).toMatch(/line 1 .* only photos with people/);
  });
});

describe('refilled (phase1436)', () => {
  const pic = (id: string, poiId: string, over = {}) => ({
    id: `${id}-0000`,
    poiId,
    usable: true,
    score: 0.9,
    ...over,
  });
  const pool = [
    pic('stage001', 'amp'),
    pic('crowd001', 'amp'),
    pic('dusk0001', 'amp', { score: 0.95 }),
    pic('dull0001', 'amp', { score: 0.5 }),
    pic('school01', 'high'),
    pic('school02', 'high', { usable: false }),
    pic('other001', 'other-high'),
  ];
  const line = (...photos: string[]) => ({ shots: photos.map((photo) => ({ photo })) });

  it("puts another good one of the same place in its stead — Woodstock's amphitheater", () => {
    const got = refilled(
      [line('stage001', 'crowd001')],
      [line('stage001')],
      pool,
      new Set(['crowd001']),
    );
    expect(got.lines).toEqual([line('stage001', 'dusk0001-0000')]);
    expect(got.put).toEqual(['dusk0001']);
  });

  it('puts nothing where the place has no good one left, and never another place', () => {
    const got = refilled(
      [line('school01', 'gone0001')],
      [line('school01')],
      [...pool, pic('gone0001', 'high')],
      new Set(['gone0001']),
    );
    expect(got.lines).toEqual([line('school01')]);
    expect(got.put).toEqual([]);
  });
});
