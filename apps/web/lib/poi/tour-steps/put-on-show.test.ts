import { describe, expect, it } from 'vitest';
import { OFF_AIR_AT, putOnShow } from './assemble';
import { AREA_TOUR, CITY_TOUR } from './scope';
import type { TourDb } from './shared';

/**
 * A database of two tables, enough for `putOnShow`: a read answers the one
 * row kept for its table, and every update is written down.
 */
function db(rows: Record<string, Record<string, unknown> | null>) {
  const updates: Array<{ table: string; values: Record<string, unknown> }> = [];
  const from = (table: string) => {
    const query = {
      select: () => query,
      eq: () => query,
      maybeSingle: async () => ({ data: rows[table] ?? null, error: null }),
      update: (values: Record<string, unknown>) => {
        updates.push({ table, values });
        // Awaited as it is, or after its filters: a promise that can be narrowed.
        const done: Promise<{ error: null }> & { eq: () => typeof done } = Object.assign(
          Promise.resolve({ error: null }),
          { eq: () => done },
        );
        return done;
      },
    };
    return query;
  };
  return { sb: { from } as unknown as TourDb, updates };
}

const CUT = { id: 'cut', status: 'ready', created_at: OFF_AIR_AT, metro_area_id: 'area' };
const CARD = {
  card: { price: { value: 402500, asOf: '2026-11-01', source: 'Realtor.com, November 2026' } },
};

describe("putting an area's film on show", () => {
  it('is refused while its card has no figures, and nothing is written', async () => {
    const { sb, updates } = db({
      metro_area_tour_assemblies: CUT,
      metro_areas: { page_data: null },
    });
    const result = await putOnShow(sb, AREA_TOUR, 'cut');
    expect(result).toMatchObject({ error: 'no_figures' });
    expect(updates).toEqual([]);
  });

  it('dates the cut now and makes the area active, as a city’s does', async () => {
    const { sb, updates } = db({
      metro_area_tour_assemblies: CUT,
      metro_areas: { page_data: CARD },
    });
    expect(await putOnShow(sb, AREA_TOUR, 'cut')).toEqual({ ok: true });
    expect(updates.map((u) => u.table)).toEqual(['metro_area_tour_assemblies', 'metro_areas']);
    expect(Date.parse(updates[0]?.values.created_at as string)).toBeGreaterThan(
      Date.parse(OFF_AIR_AT),
    );
    expect(updates[1]?.values).toEqual({ status: 'active' });
  });

  it('asks no figures of a city', async () => {
    const { sb, updates } = db({
      city_tour_assemblies: { ...CUT, city_id: 'city' },
    });
    expect(await putOnShow(sb, CITY_TOUR, 'cut')).toEqual({ ok: true });
    expect(updates.map((u) => u.table)).toEqual(['city_tour_assemblies', 'cities']);
  });

  it('is refused for a cut already on show', async () => {
    const { sb } = db({
      metro_area_tour_assemblies: { ...CUT, created_at: '2026-12-29T00:00:00Z' },
      metro_areas: { page_data: CARD },
    });
    expect(await putOnShow(sb, AREA_TOUR, 'cut')).toMatchObject({ error: 'on_show' });
  });
});
