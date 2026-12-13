import { describe, expect, it } from 'vitest';
import { keepShots } from './keep-shots';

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
