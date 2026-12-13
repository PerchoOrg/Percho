import { describe, expect, it } from 'vitest';
import { isSignOfPlace } from './shots';

describe('isSignOfPlace (phase1030)', () => {
  it("drops a sign that is the photo's subject", () => {
    // Chateau Elan's shot 9, the owner's 「不要第九的标牌」.
    expect(
      isSignOfPlace('The entrance sign for Duncan Creek Park located on Braselton Highway.'),
    ).toBe(true);
    expect(isSignOfPlace('Historical marker for the Hoschton train depot')).toBe(true);
    expect(isSignOfPlace('A scoreboard at Archer High School at night')).toBe(true);
    expect(isSignOfPlace('Welcome signage at the park entrance')).toBe(true);
  });

  it('keeps a place with a sign in it', () => {
    expect(isSignOfPlace('A covered pavilion beside the lake with the park sign in front')).toBe(
      false,
    );
    expect(
      isSignOfPlace('Brick facade of Mill Creek High School with its name above the doors'),
    ).toBe(false);
    expect(isSignOfPlace('Skate park with ramps and a basketball court')).toBe(false);
    expect(isSignOfPlace(undefined)).toBe(false);
  });
});
