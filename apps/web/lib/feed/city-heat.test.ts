import { describe, expect, it } from 'vitest';
import { cityHeat } from './city-heat';

describe('cityHeat', () => {
  it('follows the homes sold, and Atlanta does not drown the rest', () => {
    const atlanta = cityHeat({ sales: 19_625, people: 894_000 }) as number;
    const alpharetta = cityHeat({ sales: 3_398 }) as number;
    const forsyth = cityHeat({ sales: 22 }) as number;
    expect(atlanta).toBeGreaterThan(0.95);
    expect(alpharetta).toBeGreaterThan(0.4);
    expect(forsyth).toBeLessThan(0.05);
    expect(cityHeat({ sales: 50_000 })).toBe(1);
  });

  it('is read off the people where no sales are counted', () => {
    const seattle = cityHeat({ people: 737_000 }) as number;
    const woodinville = cityHeat({ people: 13_000 }) as number;
    expect(seattle).toBeGreaterThan(0.8);
    expect(woodinville).toBeLessThan(0.2);
  });

  it('is absent with neither', () => {
    expect(cityHeat({})).toBeUndefined();
    expect(cityHeat({ sales: 0 })).toBeUndefined();
  });
});
