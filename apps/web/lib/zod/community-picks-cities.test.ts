import { describe, expect, it } from 'vitest';
import {
  pickCreateSchema,
  pickExploreParamsSchema,
  pickReactSchema,
  pickSeenSchema,
} from './community-picks';

const C = '0f8fad5b-d9cb-469f-a165-70867728950e';
const create = (communityIds: string[], cityIds: string[]) => ({
  saved: {
    name: 'x',
    filters: {},
    communityIds,
    cityIds,
    reasons: { 'city:suwanee-ga': 'Trail' },
  },
  clients: [{ name: 'Lily' }],
});

describe('cities in the picks schemas (phase916)', () => {
  it('takes a list of cities alone, by their city ids', () => {
    expect(pickCreateSchema.safeParse(create([], ['city:suwanee-ga'])).success).toBe(true);
  });
  it('wants one to ten places in all: a list made when the limit was ten is still taken', () => {
    expect(pickCreateSchema.safeParse(create([], [])).success).toBe(false);
    const ten = Array.from({ length: 10 }, () => C);
    expect(pickCreateSchema.safeParse(create(ten, [])).success).toBe(true);
    expect(pickCreateSchema.safeParse(create(ten, ['city:roswell-ga'])).success).toBe(false);
  });
  it('refuses a city id that is not one', () => {
    expect(pickCreateSchema.safeParse(create([], ['Suwanee'])).success).toBe(false);
  });
  it('lets the page answer and watch a city, and still a community', () => {
    expect(
      pickReactSchema.safeParse({ communityId: 'city:milton-ga', verdict: 'like' }).success,
    ).toBe(true);
    expect(pickSeenSchema.safeParse({ communityId: 'city:milton-ga', watched: true }).success).toBe(
      true,
    );
    expect(pickReactSchema.safeParse({ communityId: C, verdict: 'pass' }).success).toBe(true);
  });
});

describe('the explore route params (phase923)', () => {
  it('takes a community uuid or a city id with a list code', () => {
    expect(pickExploreParamsSchema.safeParse({ code: 'abc234xy', placeId: C }).success).toBe(true);
    expect(
      pickExploreParamsSchema.safeParse({ code: 'abc234xy', placeId: 'city:suwanee-ga' }).success,
    ).toBe(true);
  });
  it('refuses anything else', () => {
    expect(
      pickExploreParamsSchema.safeParse({ code: 'abc234xy', placeId: 'Suwanee' }).success,
    ).toBe(false);
    expect(pickExploreParamsSchema.safeParse({ code: 'ABC', placeId: C }).success).toBe(false);
  });
});
