import { describe, expect, it } from 'vitest';
import { staleParts } from './kept-parts';

const NOW = Date.parse('2026-12-25T12:00:00Z');
const OLD = NOW - 2 * 86_400_000;
const uid = (c: string) => c.repeat(32);

describe('staleParts', () => {
  it('takes the parts of a film that no longer plays, once it has been so a day', () => {
    const folders = [
      { name: `${uid('a')}-b4-t0`, at: OLD },
      { name: `${uid('b')}-b4-t0`, at: OLD },
      { name: `${uid('c')}-b4-t2.4`, at: NOW - 3_600_000 },
    ];
    expect(staleParts(folders, new Set([uid('a')]), 4, NOW)).toEqual([`${uid('b')}-b4-t0`]);
  });

  it('takes an older design and one left half made, and nothing it does not know', () => {
    const folders = [
      { name: `${uid('a')}-b3-t0`, at: OLD },
      { name: 'making-x1', at: OLD },
      { name: 'making-x2', at: NOW },
      { name: 'notes', at: OLD },
      { name: '.DS_Store', at: OLD },
    ];
    expect(staleParts(folders, new Set([uid('a')]), 4, NOW)).toEqual([
      `${uid('a')}-b3-t0`,
      'making-x1',
    ]);
  });
});
