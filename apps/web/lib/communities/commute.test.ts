import { describe, expect, it } from 'vitest';
import { drivesOf } from './commute';

const at = (minutes: number) => ({ minutes, miles: 10 });

describe("a community's drives to work", () => {
  it('are one figure each, in both of the places the apps read', () => {
    expect(drivesOf(['downtown', 'airport'], [at(41), at(0)])).toEqual({
      downtown: { offPeak: 41, rush: 41 },
      airport: { offPeak: 1, rush: 1 },
    });
  });

  it('leave out a place no road goes to, and one too far to work at', () => {
    expect(drivesOf(['downtown', 'airport', 'buckhead'], [null, at(91), at(90)])).toEqual({
      buckhead: { offPeak: 90, rush: 90 },
    });
  });
});
