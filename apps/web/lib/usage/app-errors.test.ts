import { describe, expect, it } from 'vitest';
import { appErrorRows } from './app-errors';

const row = (person_id: string, at: string, payload: object) => ({ person_id, at, payload });

describe('appErrorRows', () => {
  it('puts one fault in one row, the most phones first', () => {
    const bad = {
      name: 'TypeError',
      message: 'no price',
      screen: 'listing/[id]',
      version: '1.4.0',
    };
    const rows = appErrorRows([
      row('a', '2027-01-03T00:00:00Z', { name: 'Error', message: 'offline', fatal: true }),
      row('b', '2027-01-02T00:00:00Z', { ...bad, stack: 'newest' }),
      row('a', '2027-01-01T00:00:00Z', { ...bad, stack: 'older', version: '1.3.0' }),
      row('a', '2027-01-01T00:00:00Z', { ...bad, stack: 'older', version: '1.3.0' }),
    ]);
    expect(rows).toHaveLength(2);
    expect(rows[0]).toEqual({
      what: 'TypeError: no price',
      times: 3,
      phones: 2,
      fatal: 0,
      screens: ['listing/[id]'],
      versions: ['1.4.0', '1.3.0'],
      lastAt: '2027-01-02T00:00:00Z',
      stack: 'newest',
    });
    expect(rows[1]).toMatchObject({ what: 'Error: offline', fatal: 1, phones: 1 });
  });
});
