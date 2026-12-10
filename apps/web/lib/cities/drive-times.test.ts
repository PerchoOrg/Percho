import { describe, expect, it } from 'vitest';
import { driveValue, nextWeekdayAt } from './drive-times';

const NY = 'America/New_York';
const TUESDAY = 2;

describe('nextWeekdayAt', () => {
  it('lands on the next Tuesday at the hour, in the city’s own time', () => {
    // Wednesday 2026-12-09, 23:00 UTC → Tuesday 2026-12-15, 10:00 EST.
    const at = nextWeekdayAt(new Date('2026-12-09T23:00:00Z'), NY, TUESDAY, 10);
    expect(at.toISOString()).toBe('2026-12-15T15:00:00.000Z');
  });

  it('skips a Tuesday less than a day away', () => {
    // Monday 2026-12-14, 20:00 EST: tomorrow 08:00 is under a day off.
    const at = nextWeekdayAt(new Date('2026-12-15T01:00:00Z'), NY, TUESDAY, 8);
    expect(at.toISOString()).toBe('2026-12-22T13:00:00.000Z');
  });

  it('keeps summer time when the Tuesday is in it', () => {
    // Saturday 2027-03-13; Sunday the clocks go forward → Tuesday 08:00 EDT.
    const at = nextWeekdayAt(new Date('2027-03-13T12:00:00Z'), NY, TUESDAY, 8);
    expect(at.toISOString()).toBe('2027-03-16T12:00:00.000Z');
  });
});

describe('driveValue', () => {
  it('words off-peak then rush as the hand-made cities do', () => {
    expect(driveValue({ min: 37, max: 55 })).toBe('~37 min · 55 at rush');
  });
});
