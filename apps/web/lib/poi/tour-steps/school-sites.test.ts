import { describe, expect, it } from 'vitest';
import { sameDistrict } from './school-sites';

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
