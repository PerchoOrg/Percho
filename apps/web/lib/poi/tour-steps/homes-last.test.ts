import type { Amenity } from '@/lib/poi/tour-orchestrator/amenity';
/**
 * A film never opens on houses (phase366.6). Towne Village's first cut opened
 * on its townhomes because a new community has no amenity to lead with.
 */
import { describe, expect, it } from 'vitest';
import { homesLast, namesCommunity, openerFirst } from './shots';

const shot = (photo_id: string, sort_order: number) => ({ photo_id, sort_order });
const amenity = (map: Record<string, Amenity>) => (id: string) => map[id];

describe('homesLast', () => {
  it('moves an act of homes alone to the end', () => {
    const out = homesLast(
      [shot('homes', 0), shot('park', 1), shot('school', 2)],
      amenity({ homes: 'streetscape' }),
    );
    expect(out.map((s) => s.photo_id)).toEqual(['park', 'school', 'homes']);
    expect(out.map((s) => s.sort_order)).toEqual([0, 1, 2]);
  });

  it('leaves an act with a real amenity where it is', () => {
    const shots = [shot('pool', 0), shot('homes', 1), shot('park', 2)];
    expect(homesLast(shots, amenity({ pool: 'pool', homes: 'streetscape' }))).toBe(shots);
  });

  it('leaves a film that is nothing but the act alone', () => {
    const shots = [shot('homes', 0)];
    expect(homesLast(shots, amenity({ homes: 'streetscape' }))).toBe(shots);
  });
});

describe('namesCommunity', () => {
  it("is an agent's video whose name sign was found at ingest", () => {
    expect(namesCommunity({ source: 'agent_upload', footage: { name_at_s: 0.5 } })).toBe(true);
    expect(namesCommunity({ source: 'agent_upload', footage: {} })).toBe(false);
    expect(namesCommunity({ source: 'agent_upload', footage: null })).toBe(false);
    expect(namesCommunity({ source: 'google_places', footage: { name_at_s: 2 } })).toBe(false);
  });
});

describe('openerFirst', () => {
  const shots = ['gate', 'pool', 'clubhouse', 'school'].map((photo_id, sort_order) => ({
    photo_id,
    sort_order,
    poi_name: `New ${photo_id}`,
    engine: 'kenburns',
  }));
  const live = {
    photo_id: 'clubhouse',
    poi_name: 'Windward Clubhouse',
    engine: 'depthflow',
    vo_line: 'old',
  };

  it("opens a re-cut on the live film's opening shot, cut and named as it was", () => {
    const out = openerFirst(shots, live);
    expect(out.map((s) => s.photo_id)).toEqual(['clubhouse', 'gate', 'pool', 'school']);
    expect(out.map((s) => s.sort_order)).toEqual([0, 1, 2, 3]);
    expect(out[0]).toEqual({
      photo_id: 'clubhouse',
      sort_order: 0,
      poi_name: 'Windward Clubhouse',
      engine: 'depthflow',
    });
    expect(out[1]?.poi_name).toBe('New gate');
  });

  it('leaves the cut alone when that photo is gone or there is no live film', () => {
    expect(openerFirst(shots, { photo_id: 'deleted' })).toBe(shots);
    expect(openerFirst(shots, undefined)).toBe(shots);
  });
});
