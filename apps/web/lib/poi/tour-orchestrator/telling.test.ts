import { describe, expect, it } from 'vitest';
import { arrangeTelling, namedTelling, tellingBrief } from './telling';

// Harmony Park by day and by night, a market in the morning, a school at noon, a club at night.
const shots = [
  { photo_id: 'club', poi_id: 'eddies' },
  { photo_id: 'park-night', poi_id: 'park' },
  { photo_id: 'school', poi_id: 'school' },
  { photo_id: 'park-day', poi_id: 'park' },
  { photo_id: 'market', poi_id: 'market' },
];
const of = {
  metres: (id: string) => ({ park: 30, market: 190, school: 500, eddies: 1800 })[id] ?? null,
  time: (id: string) =>
    ({ club: 100, 'park-night': 95, 'park-day': 45, market: 25, school: 50 })[id] ?? null,
};
const order = (t: Parameters<typeof arrangeTelling>[1]) =>
  arrangeTelling(shots, t, of).map((s) => s.photo_id);

describe('arrangeTelling', () => {
  it('a Saturday starts close to home, runs by the light and ends where it began', () => {
    expect(order('saturday')).toEqual(['park-day', 'market', 'school', 'club', 'park-night']);
  });

  it('a first month goes from near to far and comes back', () => {
    expect(order('first-month')).toEqual(['park-day', 'market', 'school', 'club', 'park-night']);
  });

  it('a walk goes outward and stops at its farthest place', () => {
    expect(order('on-foot')).toEqual(['park-day', 'park-night', 'market', 'school', 'club']);
  });

  it('keeps every shot, and a place it knows nothing of comes last', () => {
    const more = [...shots, { photo_id: 'x', poi_id: 'unknown' }];
    const out = arrangeTelling(more, 'on-foot', of).map((s) => s.photo_id);
    expect(out).toHaveLength(6);
    expect(out.at(-1)).toBe('x');
  });
});

describe('namedTelling', () => {
  it('reads a known telling off a run, and nothing else', () => {
    expect(namedTelling({ telling: { key: 'on-foot' } })).toBe('on-foot');
    expect(namedTelling({ telling: { key: 'a year' } })).toBeNull();
    expect(namedTelling({})).toBeNull();
    expect(namedTelling(null)).toBeNull();
  });
});

describe('tellingBrief', () => {
  it('gives a walk its minutes', () => {
    const b = tellingBrief('on-foot', 'Grant Park', [{ name: 'Zoo Atlanta', minutes: 8 }]);
    expect(b).toContain('Zoo Atlanta: 8 min');
  });
});
