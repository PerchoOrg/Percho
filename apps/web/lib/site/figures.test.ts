import { describe, expect, it } from 'vitest';
import { atLeast } from './figures';

describe('atLeast', () => {
  it('prints the hundred passed, never more than there is', () => {
    expect(atLeast(858)).toBe('800+');
    expect(atLeast(1000)).toBe('1,000+');
    expect(atLeast(4159)).toBe('4,100+');
    expect(atLeast(64)).toBe('64');
    expect(atLeast(255, 50)).toBe('250+');
  });
});
