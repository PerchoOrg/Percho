/**
 * The kind a beat's place is searched as when the beat has too few places
 * (phase868: Milton's horse-country beat stood on one stable).
 */
import { describe, expect, it } from 'vitest';
import { kindOf } from './city-shots';

describe('kindOf', () => {
  it('searches a Google type as a plural', () => {
    expect(kindOf('stable')).toBe('stables');
    expect(kindOf('park')).toBe('parks');
    expect(kindOf('hiking_area')).toBe('hiking areas');
    expect(kindOf('library')).toBe('libraries');
  });
  it('has no kind for a generic type or a business', () => {
    expect(kindOf(null)).toBeNull();
    expect(kindOf('point_of_interest')).toBeNull();
    expect(kindOf('restaurant')).toBeNull();
    expect(kindOf('book_store')).toBeNull();
  });
});
