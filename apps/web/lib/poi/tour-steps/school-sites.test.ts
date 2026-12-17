import { describe, expect, it } from 'vitest';
import { sameDistrict, topsUpSchool } from './school-sites';

describe('sameDistrict', () => {
  it("follows a district page to its school's own subdomain", () => {
    expect(
      sameDistrict('https://www.jacksonschoolsga.org/wjms', 'https://wjms.jacksonschoolsga.org/'),
    ).toBe(true);
    expect(sameDistrict('https://fbhs.hallco.org/', 'https://fbhs.hallco.org/home')).toBe(true);
  });

  it('does not follow a link to another site', () => {
    expect(
      sameDistrict('https://www.jacksonschoolsga.org/wjms', 'https://www.facebook.com/wjms'),
    ).toBe(false);
    expect(sameDistrict('not a url', 'https://example.org')).toBe(false);
  });
});

describe('topsUpSchool (phase1058)', () => {
  it("fetches the rest of the nearest schools' photos when the plan has no school", () => {
    expect(topsUpSchool({ filmHasNoSchool: true, nearRank: 0 })).toBe(true);
    expect(topsUpSchool({ filmHasNoSchool: true, nearRank: 3 })).toBe(true);
    expect(topsUpSchool({ filmHasNoSchool: true, nearRank: 4 })).toBe(false);
  });

  it('leaves the schools of a film that shows one', () => {
    expect(topsUpSchool({ filmHasNoSchool: false, nearRank: 0 })).toBe(false);
  });
});
