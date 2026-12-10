/**
 * The names a city's neighbourhood is looked up under in the feed (phase866):
 * research said "White Columns Country Club", FMLS files it "White Columns".
 */
import { describe, expect, it } from 'vitest';
import { subdivisionNames } from './city-homes';

describe('subdivisionNames', () => {
  it('tries the name as given, then without a club suffix', () => {
    expect(subdivisionNames('White Columns Country Club')).toEqual([
      'White Columns Country Club',
      'White Columns',
    ]);
    expect(subdivisionNames('St. Ives Golf & Country Club')).toEqual([
      'St. Ives Golf & Country Club',
      'St. Ives',
    ]);
    expect(subdivisionNames('Crooked Creek Subdivision')).toEqual([
      'Crooked Creek Subdivision',
      'Crooked Creek',
    ]);
  });

  it('leaves a plain name alone', () => {
    expect(subdivisionNames('Martin’s Landing')).toEqual(['Martin’s Landing']);
    expect(subdivisionNames('Country Club')).toEqual(['Country Club']);
  });
});
