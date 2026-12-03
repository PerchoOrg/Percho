import { describe, expect, it } from 'vitest';
import { ContributionCreate } from './contributions';

const CITY = '646ff814-8927-427d-9a7e-43cb1d89d1fe';
const base = {
  rightsConfirmed: true,
  items: [{ kind: 'photo', mime: 'image/jpeg', bytes: 1000 }],
  creditName: null,
};

describe('ContributionCreate', () => {
  it("takes a city's id from its Explore page (phase646)", () => {
    expect(ContributionCreate.parse({ ...base, cityId: CITY }).cityId).toBe(CITY);
  });

  it('refuses a city id that is not a uuid', () => {
    expect(ContributionCreate.safeParse({ ...base, cityId: 'suwanee' }).success).toBe(false);
  });

  it('still takes a send that names no place', () => {
    expect(ContributionCreate.safeParse(base).success).toBe(true);
  });
});
