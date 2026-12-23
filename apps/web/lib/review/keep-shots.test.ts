import { describe, expect, it } from 'vitest';
import { growShots, keepShots } from './keep-shots';

const shot = (photo_id: string, poi_id: string, bucket: string, engine = 'kenburns') => ({
  photo_id,
  poi_id,
  bucket,
  engine,
  move: 'pan_lr',
});

describe('keepShots', () => {
  const shown = [
    shot('a1', 'club', 'amenities'),
    shot('a2', 'pool', 'amenities'),
    shot('p1', 'park', 'outdoor'),
    shot('s1', 'school', 'schools'),
  ];

  it('keeps every shot nobody marked, in place, untouched', () => {
    const out = keepShots(shown, new Set(), [shot('x', 'park', 'outdoor')], 2);
    expect(out.shots).toEqual(shown);
    expect(out.replaced).toEqual([]);
  });

  it('fills a marked slot from the same place first', () => {
    const fresh = [shot('p9', 'lake', 'outdoor'), shot('p2', 'park', 'outdoor')];
    const out = keepShots(shown, new Set(['p1']), fresh, 2);
    expect(out.shots.map((s) => s.photo_id)).toEqual(['a1', 'a2', 'p2', 's1']);
    expect(out.replaced).toEqual([3]);
  });

  it('then a place of the same kind, never a photo already in the film', () => {
    const fresh = [shot('a1', 'club', 'amenities'), shot('t1', 'trail', 'outdoor')];
    const out = keepShots(shown, new Set(['p1']), fresh, 2);
    expect(out.shots.map((s) => s.photo_id)).toEqual(['a1', 'a2', 't1', 's1']);
  });

  it('never brings a marked photo back, and leaves a slot out when nothing fits', () => {
    const fresh = [shot('s1', 'school', 'schools'), shot('d1', 'diner', 'dining')];
    const out = keepShots(shown, new Set(['s1']), fresh, 2);
    expect(out.shots.map((s) => s.photo_id)).toEqual(['a1', 'a2', 'p1']);
    expect(out.emptied).toEqual([4]);
  });

  it('holds the film to its paid clips: a new Seedance shot past the cap plays as Ken Burns', () => {
    const paid = [shot('a1', 'club', 'amenities', 'seedance'), ...shown.slice(1)];
    const fresh = [shot('p2', 'park', 'outdoor', 'seedance')];
    const out = keepShots(paid, new Set(['p1']), fresh, 1);
    expect(out.shots[2]).toMatchObject({ photo_id: 'p2', engine: 'kenburns', move: 'push_in' });
    expect(out.shots[0]?.engine).toBe('seedance');
  });
});

describe('growShots (phase1069.7)', () => {
  const s = (photo_id: string, poi_id: string, bucket: string, duration_s = 4) => ({
    photo_id,
    poi_id,
    bucket,
    duration_s,
  });
  const film = [
    s('c1', 'club', 'amenities'),
    s('c2', 'club', 'amenities'),
    s('p1', 'park', 'outdoor'),
    s('k1', 'school', 'schools'),
    s('c3', 'club', 'amenities'),
  ];
  const isShop = (b: string) => b === 'dining';

  it('keeps every shot of the film and adds new places where their kind plays', () => {
    const fresh = [
      s('c1', 'club', 'amenities'),
      s('p1', 'park', 'outdoor'),
      s('t1', 'trail', 'outdoor'),
      s('t2', 'trail', 'outdoor'),
      s('k1', 'school', 'schools'),
      s('l1', 'library', 'civic'),
    ];
    const out = growShots(film, fresh, 60, 0.5, isShop);
    expect(out.shots.map((x) => x.photo_id)).toEqual([
      'c1',
      'c2',
      'p1',
      't1',
      't2',
      'k1',
      'l1',
      'c3',
    ]);
    expect(out.added).toEqual([4, 5, 7]);
  });

  it('stops at the length, and puts shops after other places, half as many at most', () => {
    const fresh = [
      s('d1', 'cafe', 'dining'),
      s('d2', 'bistro', 'dining'),
      s('t1', 'trail', 'outdoor'),
      s('l1', 'library', 'civic', 30),
    ];
    const out = growShots(film, fresh, 30, 0.5, isShop);
    // the library would pass 30 s; the trail comes in; then one shop
    expect(out.shots.map((x) => x.photo_id)).toContain('t1');
    expect(out.shots.map((x) => x.photo_id)).not.toContain('l1');
    expect(out.shots.filter((x) => x.bucket === 'dining')).toHaveLength(1);
  });

  it("takes as much of the community's own place as fits, at the opening — Silverton (phase1204)", () => {
    const around = [s('p1', 'park', 'outdoor'), s('k1', 'school', 'schools')];
    const fresh = [
      s('own1', 'silverton', 'amenities'),
      s('own2', 'silverton', 'amenities'),
      s('own3', 'silverton', 'amenities'),
      s('t1', 'trail', 'outdoor'),
      s('t2', 'trail', 'outdoor'),
    ];
    // 7.5 s of film; two of the three fit in 15 s, and then no whole trail does.
    const out = growShots(around, fresh, 15, 0.5, isShop);
    expect(out.shots.map((x) => x.photo_id)).toEqual(['own1', 'own2', 'p1', 'k1']);
    expect(out.added).toEqual([1, 2]);
  });

  it('never opens a film with an added place', () => {
    const out = growShots(film, [s('m1', 'museum', 'culture')], 60, 0.5, isShop);
    expect(out.shots[0]?.photo_id).toBe('c1');
    expect(out.shots[1]?.photo_id).toBe('c2');
    expect(out.shots[2]?.photo_id).toBe('m1');
  });

  it('adds nothing the film already shows', () => {
    const out = growShots(
      film,
      [s('p9', 'park', 'outdoor'), s('k1', 'school', 'schools')],
      60,
      0.5,
      isShop,
    );
    expect(out.added).toEqual([]);
    expect(out.shots).toEqual(film);
  });
});

describe("growShots — nearest first, at the film's pace", () => {
  const s = (photo_id: string, poi_id: string, bucket: string, duration_s = 4) => ({
    photo_id,
    poi_id,
    bucket,
    duration_s,
  });
  it('takes the nearest place first, and gives an added shot the typical length', () => {
    const film = [
      s('c1', 'club', 'amenities'),
      s('p1', 'park', 'outdoor'),
      s('p2', 'park', 'outdoor'),
    ];
    const fresh = [s('far', 'far', 'outdoor', 2), s('near', 'near', 'outdoor', 2)];
    const miles: Record<string, number> = { far: 6, near: 1 };
    const out = growShots(
      film,
      fresh,
      16,
      0.5,
      () => false,
      (id) => miles[id] ?? 9,
    );
    expect(out.shots.map((x) => x.photo_id)).toEqual(['c1', 'p1', 'p2', 'near']);
    expect(out.shots[3]?.duration_s).toBe(4);
  });
});

describe('growShots — only the photos rejected before and usable now (phase1069.8)', () => {
  const s = (photo_id: string, poi_id: string, bucket: string, duration_s = 4) => ({
    photo_id,
    poi_id,
    bucket,
    duration_s,
  });
  const film = [
    s('c1', 'club', 'amenities'),
    s('p1', 'park', 'outdoor'),
    s('d1', 'cafe', 'dining'),
    s('k1', 'school', 'schools'),
    s('c2', 'club', 'amenities'),
  ];
  const isShop = (b: string) => b === 'dining';

  it('adds more of a place the film shows right after it, and only listed photos', () => {
    const fresh = [
      s('c9', 'club', 'amenities'),
      s('d2', 'cafe', 'dining'),
      s('p2', 'park', 'outdoor'),
      s('x1', 'trail', 'outdoor'),
    ];
    const listed = new Set(['c9', 'd2', 'x1']);
    const out = growShots(film, fresh, 60, 0.5, isShop, undefined, (id) => listed.has(id));
    expect(out.shots.map((x) => x.photo_id)).toEqual([
      'c1',
      'c9',
      'p1',
      'x1',
      'd1',
      'd2',
      'k1',
      'c2',
    ]);
  });

  it('keeps no more shop places than other places', () => {
    const fresh = [s('b1', 'bar', 'dining'), s('b2', 'bakery', 'dining')];
    const out = growShots(film, fresh, 60, 0.5, isShop, undefined, () => true);
    // the film has one shop (cafe) and two other places (park, school): one more shop fits
    expect(out.shots.filter((x) => x.bucket === 'dining')).toHaveLength(2);
  });
});
