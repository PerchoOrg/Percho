import { describe, expect, it } from 'vitest';
import { KEEP_FOR_OTHERS, allowanceIn, batchWait } from './feed-allowance';

const at = (hour: number, minute: number) => new Date(2026, 11, 30, hour, minute);
const MINUTE = 60_000;

describe('allowanceIn', () => {
  it('reads what the feed says is left and when it begins again', () => {
    const headers = new Headers({
      'application-ratelimit-remaining': '0',
      'application-ratelimit-reset': '2026-12-30T22:28:13.352Z',
    });
    expect(allowanceIn(headers)).toEqual({
      left: 0,
      resets: Date.parse('2026-12-30T22:28:13.352Z'),
    });
  });

  it('is null without the headers', () => {
    expect(allowanceIn(new Headers())).toBeNull();
  });
});

describe('batchWait', () => {
  it('goes when the hour has enough left', () => {
    expect(batchWait(at(15, 0), { left: 4_000, resets: at(15, 30).getTime() })).toBe(0);
    expect(batchWait(at(15, 0), null)).toBe(0);
  });

  it('waits for the next hour once only the others’ half is left', () => {
    const allowance = { left: KEEP_FOR_OTHERS, resets: at(15, 30).getTime() };
    expect(batchWait(at(15, 0), allowance)).toBe(30 * MINUTE);
    expect(batchWait(at(15, 31), allowance)).toBe(0);
  });

  it('rests from an hour before the refresh to an hour after it began', () => {
    expect(batchWait(at(18, 16), null)).toBe(0);
    expect(batchWait(at(18, 17), null)).toBe(120 * MINUTE);
    expect(batchWait(at(19, 17), null)).toBe(60 * MINUTE);
    expect(batchWait(at(20, 16), null)).toBe(MINUTE);
    expect(batchWait(at(20, 17), null)).toBe(0);
    expect(batchWait(at(0, 30), null)).toBe(107 * MINUTE);
  });
});
