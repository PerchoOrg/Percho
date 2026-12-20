import { describe, expect, it } from 'vitest';
import { notThePlace } from './photo-pool';

describe('notThePlace', () => {
  it("drops what a community's film drops as not the place (phase1069.3)", () => {
    expect(
      notThePlace(
        'Panoramic view of a baseball field at Etowah High School seen through protective netting.',
        'Etowah High School',
      ),
    ).toMatch(/through a net/);
    expect(notThePlace('A close-up of a tree trunk with a plaque', 'Heritage Park')).toMatch(
      /close-up/,
    );
    expect(
      notThePlace(
        'Exterior view of the River Ridge High School entrance.',
        'Woodstock High School',
      ),
    ).toMatch(/another school/);
  });

  it("leaves a landmark's entrance sign and a plain view to the city", () => {
    expect(
      notThePlace(
        'The monument brick sign at the entrance of the Martin Luther King, Jr. National Historical Park',
        'Martin Luther King, Jr. National Historical Park',
      ),
    ).toBeNull();
    expect(notThePlace('A calm lake at dusk ringed by trees.', 'Dupree Park')).toBeNull();
  });
});
