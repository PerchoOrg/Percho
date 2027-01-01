import { NO_FILTERS } from '@percho/shared/finder';
import { describe, expect, it } from 'vitest';
import { pickPreviewSchema, storedFilters } from './community-picks';

describe("the picks' conditions (phase1127)", () => {
  it("keeps every one of Search's, which used to be dropped", () => {
    const filters = {
      ...NO_FILTERS,
      where: ['|north', 'Suwanee|northeast'],
      budget: { min: 500_000, max: null },
      commute: { to: 'perimeter', max: 45 },
      bedsMin: 4,
      sqftMin: 2500,
      lotMin: 0.33,
      builtSince: 2010,
      duesMax: 200,
      features: ['basement'],
      newHomes: true,
      districts: ['Forsyth County'],
      amenities: ['trails', 'adult'],
      bathsMin: 3,
      traits: ['oneLevel', 'ownPool'],
      by: 'homes',
    };
    expect(pickPreviewSchema.parse({ filters }).filters).toEqual(filters);
  });

  it('reads what an older app sends, and a list made before, as they were', () => {
    const old = { where: ['Suwanee'], price: ['to750'], minutes: 10 };
    expect(storedFilters(old)).toEqual({ ...NO_FILTERS, ...old });
    expect(storedFilters(null)).toEqual(NO_FILTERS);
    expect(storedFilters('?')).toEqual(NO_FILTERS);
  });

  it('refuses a value that is not one of the few', () => {
    const bad = { filters: { commute: { to: 'the moon', max: 30 } } };
    expect(pickPreviewSchema.safeParse(bad).success).toBe(false);
    const shared = { filters: { amenities: ['moat'] } };
    expect(pickPreviewSchema.safeParse(shared).success).toBe(false);
  });
});
