/** Which nearby schools a film names without a picture (`unseenSchoolsOf`). */
import { describe, expect, it } from 'vitest';
import { isNamedSchool } from './plan';

describe('isNamedSchool', () => {
  it('names a school with grades', () => {
    expect(isNamedSchool('Berkeley Lake Elementary School')).toBe(true);
    expect(isNamedSchool('Norcross High School')).toBe(true);
  });

  it('leaves out a tutor and a nursery', () => {
    expect(isNamedSchool('Mathnasium')).toBe(false);
    expect(isNamedSchool('Legacy Academy of Berkeley Lake')).toBe(false);
  });

  it('leaves out the county’s school for pupils sent away from their own', () => {
    expect(isNamedSchool('Give West High School')).toBe(false);
    expect(isNamedSchool('GIVE Center East')).toBe(false);
  });
});
