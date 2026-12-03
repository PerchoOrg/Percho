import type { TypedClient } from '@/lib/supabase/server';
import { describe, expect, it } from 'vitest';
import { fillSegmentPoints, parsePoint } from './segment-points';
import type { TourSegment } from './tour-segments';

/** A client whose `pois` read answers with `rows`, or fails. */
function client(rows: { id: string; location: unknown }[] | null): {
  supabase: TypedClient;
  asked: string[][];
} {
  const asked: string[][] = [];
  const supabase = {
    from: () => ({
      select: () => ({
        in: (_col: string, ids: string[]) => {
          asked.push(ids);
          return Promise.resolve(
            rows === null
              ? { data: null, error: new Error('down') }
              : { data: rows.filter((r) => ids.includes(r.id)), error: null },
          );
        },
      }),
    }),
  } as unknown as TypedClient;
  return { supabase, asked };
}

describe('parsePoint', () => {
  it('reads "(lng,lat)"', () => {
    expect(parsePoint('(-84.0741608,34.0751214)')).toEqual({ lat: 34.0751214, lng: -84.0741608 });
  });
  it('answers null for anything else', () => {
    expect(parsePoint(null)).toBeNull();
    expect(parsePoint('POINT(1 2)')).toBeNull();
  });
});

describe('fillSegmentPoints', () => {
  it('puts a point on each segment whose place has one, and leaves the rest', async () => {
    const segments: TourSegment[] = [
      { name: 'Town Center Park', endFraction: 0.4, poiId: 'park' },
      { name: 'Suwanee Green Community', endFraction: 0.7, poiId: 'own' },
      { name: '', endFraction: 1 },
    ];
    const { supabase, asked } = client([
      { id: 'park', location: '(-84.07,34.05)' },
      { id: 'own', location: null },
    ]);
    await fillSegmentPoints(supabase, segments);
    expect(asked).toEqual([['park', 'own']]);
    expect(segments[0]).toMatchObject({ lat: 34.05, lng: -84.07 });
    expect(segments[1]).not.toHaveProperty('lat');
    expect(segments[2]).not.toHaveProperty('lat');
  });

  it('asks nothing when no segment names a place, and survives a failed read', async () => {
    const none = client([]);
    await fillSegmentPoints(none.supabase, [{ name: 'x', endFraction: 1 }]);
    expect(none.asked).toEqual([]);

    const segments: TourSegment[] = [{ name: 'x', endFraction: 1, poiId: 'p' }];
    await fillSegmentPoints(client(null).supabase, segments);
    expect(segments[0]).not.toHaveProperty('lat');
  });
});
