import { describe, expect, it } from 'vitest';
import { chainOf } from './chains';

describe('chainOf', () => {
  it('names the chain of a store, whatever its branch is called', () => {
    expect(chainOf('Publix Super Market at Shakerag Shopping Center')).toBe('publix');
    expect(chainOf('Publix Super Market at The Village Shoppes at Windermere')).toBe('publix');
    expect(chainOf('The Home Depot')).toBe('homedepot');
    expect(chainOf('Chick-fil-A')).toBe('chickfila');
    expect(chainOf('Trader Joe’s')).toBe('traderjoes');
  });

  it('is null for a place that is not a known chain', () => {
    expect(chainOf('Brunch at Peony')).toBeNull();
    expect(chainOf('Onelife Fitness - Windermere Gym')).toBeNull();
  });
});
