import { describe, expect, it } from 'vitest';
import { parsePoint } from './segment-points';

describe('parsePoint', () => {
  it('reads "(lng,lat)"', () => {
    expect(parsePoint('(-84.0741608,34.0751214)')).toEqual({ lat: 34.0751214, lng: -84.0741608 });
  });
  it('answers null for anything else', () => {
    expect(parsePoint(null)).toBeNull();
    expect(parsePoint('POINT(1 2)')).toBeNull();
  });
});
