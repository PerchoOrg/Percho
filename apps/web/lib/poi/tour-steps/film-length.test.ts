import { describe, expect, it } from 'vitest';
import { onScreenS } from '../tour-orchestrator/scheduler';
import { fitToSeconds, lengthBudget, materialSeconds, namedSeconds } from './film-length';

describe('namedSeconds', () => {
  it('reads the length named on a run', () => {
    expect(namedSeconds({ length: { seconds: 90 } })).toBe(90);
  });

  it('names none for a run without one, or one outside a film', () => {
    expect(namedSeconds({})).toBeNull();
    expect(namedSeconds(null)).toBeNull();
    expect(namedSeconds({ length: { seconds: 20 } })).toBeNull();
    expect(namedSeconds({ length: { seconds: 600 } })).toBeNull();
    expect(namedSeconds({ length: { seconds: '90' } })).toBeNull();
  });
});

describe('materialSeconds (phase1066)', () => {
  it('leaves a film its minute when nine places or fewer have a strong picture', () => {
    expect(materialSeconds({ places: 6, shops: 3 })).toBeNull();
    expect(materialSeconds({ places: 0, shops: 0 })).toBeNull();
    // One more place is not worth changing the film's length for.
    expect(materialSeconds({ places: 7, shops: 3 })).toBeNull();
  });

  it('grows with each further place that has one, to ninety seconds', () => {
    expect(materialSeconds({ places: 8, shops: 3 })).toBe(70);
    expect(materialSeconds({ places: 9, shops: 4 })).toBe(80);
    expect(materialSeconds({ places: 10, shops: 5 })).toBe(90);
    expect(materialSeconds({ places: 30, shops: 30 })).toBe(90);
  });

  it('does not count shops beyond the garnish they are', () => {
    expect(materialSeconds({ places: 4, shops: 20 })).toBeNull();
  });
});

describe('lengthBudget', () => {
  it("cuts Old Town Suwanee's ninety seconds from fourteen places and twenty-four shots around its three", () => {
    expect(lengthBudget(90, 3)).toEqual({ places: 14, surroundingShots: 24 });
  });

  it('leaves a community with many shots of its own fewer around it', () => {
    expect(lengthBudget(90, 8).surroundingShots).toBe(19);
    expect(lengthBudget(60, 30).surroundingShots).toBe(0);
  });
});

describe('fitToSeconds', () => {
  const cut = (n: number, duration_s: number, engine = 'kenburns') =>
    Array.from({ length: n }, () => ({ duration_s, engine }));

  it('lengthens the clips evenly until the film is the length named', () => {
    const out = fitToSeconds(cut(27, 3), 90);
    const total = onScreenS(out.map((s) => s.duration_s));
    expect(Math.abs(total - 90)).toBeLessThanOrEqual(0.5);
    const lengths = out.map((s) => s.duration_s);
    expect(Math.max(...lengths) - Math.min(...lengths)).toBeLessThanOrEqual(0.5);
  });

  it('shortens the longest first when the cut runs over', () => {
    const out = fitToSeconds([...cut(20, 4.5), ...cut(10, 3)], 90);
    expect(Math.abs(onScreenS(out.map((s) => s.duration_s)) - 90)).toBeLessThanOrEqual(0.5);
    expect(out.slice(20).every((s) => s.duration_s === 3)).toBe(true);
  });

  it('leaves a paid clip and footage at the length they were made', () => {
    const out = fitToSeconds(
      [...cut(2, 4, 'seedance'), ...cut(1, 12, 'footage'), ...cut(20, 3)],
      90,
    );
    expect(out.slice(0, 3).map((s) => s.duration_s)).toEqual([4, 4, 12]);
  });

  it('goes as far as the clips allow when there are too few', () => {
    const out = fitToSeconds(cut(10, 3), 90);
    expect(out.every((s) => s.duration_s === 4.5)).toBe(true);
  });

  it('leaves a cut already there alone', () => {
    const once = fitToSeconds(cut(27, 3), 90);
    expect(fitToSeconds(once, 90)).toEqual(once);
  });
});
