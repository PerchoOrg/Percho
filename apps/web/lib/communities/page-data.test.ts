import { describe, expect, it } from 'vitest';
import { PAGE_DATA_KINDS, changesSince } from './page-data';

describe('what a save of a community’s page data writes', () => {
  const before = {
    avensong: JSON.stringify({ road: 'GA-400', minutes: 6 }),
    windward: JSON.stringify({ road: 'GA-400', minutes: 4 }),
    'lake-heights': JSON.stringify({ road: 'I-85', minutes: 9 }),
  };

  it('writes only the communities that are new or other than they were', () => {
    const now = {
      avensong: { road: 'GA-400', minutes: 6 },
      windward: { road: 'GA-400', minutes: 5 },
      'lake-heights': { road: 'I-85', minutes: 9 },
      'mill-run': { road: 'I-75', minutes: 3 },
    };
    expect(changesSince(before, now)).toEqual({ write: ['mill-run', 'windward'], remove: [] });
  });

  it('removes a community the importer took out', () => {
    const now = { avensong: { road: 'GA-400', minutes: 6 } };
    expect(changesSince(before, now)).toEqual({ write: [], remove: ['lake-heights', 'windward'] });
  });

  it('writes nothing when nothing changed', () => {
    const now = Object.fromEntries(Object.entries(before).map(([k, v]) => [k, JSON.parse(v)]));
    expect(changesSince(before, now)).toEqual({ write: [], remove: [] });
  });

  it('knows every kind the page is computed from', () => {
    expect(PAGE_DATA_KINDS).toEqual([
      'safety',
      'values',
      'highway',
      'commute',
      'police',
      'visit',
      'shares',
    ]);
  });
});
