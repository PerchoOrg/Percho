import { describe, expect, it } from 'vitest';
import { rateLimiter } from './rate-limit';

describe('rateLimiter', () => {
  it('lets a key through up to the limit, then refuses within the minute', () => {
    const limited = rateLimiter(2);
    expect(limited('a', 1_000)).toBe(false);
    expect(limited('a', 2_000)).toBe(false);
    expect(limited('a', 3_000)).toBe(true);
  });

  it('counts each key on its own, and forgets after a minute', () => {
    const limited = rateLimiter(1);
    expect(limited('a', 1_000)).toBe(false);
    expect(limited('b', 1_000)).toBe(false);
    expect(limited('a', 30_000)).toBe(true);
    expect(limited('a', 61_001)).toBe(false);
  });

  it('keeps two limiters apart', () => {
    const one = rateLimiter(1);
    const two = rateLimiter(1);
    expect(one('a', 1_000)).toBe(false);
    expect(two('a', 1_000)).toBe(false);
  });
});
