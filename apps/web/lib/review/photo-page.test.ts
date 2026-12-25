import { describe, expect, it } from 'vitest';
import {
  MARK_REASON,
  type PhotoPage,
  marksOf,
  pageHtml,
  readLine,
  unseenShots,
  writeLine,
} from './photo-page';

const shot = (position: number, photoId: string) => ({
  position,
  photoId,
  label: `place ${position}`,
  line: 'A line.',
  url: `https://x/${photoId}.jpg`,
});
const page: PhotoPage = {
  name: 'photo-review-007',
  films: [
    {
      slug: 'deerlake',
      name: 'Deerlake',
      city: 'Alpharetta',
      board: 'b1',
      photoIds: ['a', 'b', 'c'],
      was: null,
      shown: [shot(1, 'a'), shot(2, 'b'), shot(3, 'c')],
    },
    {
      slug: 'haynes-manor',
      name: 'Haynes Manor',
      city: 'Atlanta',
      board: 'b2',
      photoIds: ['p', 'q', 'r'],
      was: 2,
      shown: [shot(3, 'r')],
    },
  ],
};

describe('unseenShots', () => {
  it('is the shots he has not seen, by their number on the board', () => {
    expect(unseenShots(['p', 'q', 'r'], new Set(['p', 'q']))).toEqual([3]);
    expect(unseenShots(['p', 'q'], new Set(['p', 'q']))).toEqual([]);
  });
});

describe('his line', () => {
  it('is read back as it was written', () => {
    const line = writeLine('photo-review-007', ['deerlake#2'], ['haynes-manor#3']);
    expect(line).toBe('照片审核 photo-review-007 | 不行: deerlake#2 | 不在这部: haynes-manor#3');
    expect(readLine(line)).toEqual({
      page: 'photo-review-007',
      bad: ['deerlake#2'],
      off: ['haynes-manor#3'],
    });
    expect(readLine(writeLine('photo-review-007', [], []))).toEqual({
      page: 'photo-review-007',
      bad: [],
      off: [],
    });
  });

  it('is not taken from anything else', () => {
    expect(readLine('补照片v1 | 全部可以')).toBeNull();
    expect(readLine('照片审核 photo-review-007')).toBeNull();
    expect(readLine('照片审核 photo-review-007 | 好')).toBeNull();
  });
});

describe('marksOf', () => {
  it('passes a film with no mark and sends back the marked shots of another, by his two kinds', () => {
    const { films, unknown } = marksOf(page, { bad: ['deerlake#2'], off: ['deerlake#3'] });
    expect(unknown).toEqual([]);
    expect(films[0]?.marks).toEqual([
      { position: 2, reason: MARK_REASON.bad },
      { position: 3, reason: MARK_REASON.off },
    ]);
    expect(films[1]?.marks).toEqual([]);
  });

  it('names a key the page never showed', () => {
    // Haynes Manor's first two shots are its film on show: they were not on the page.
    expect(marksOf(page, { bad: ['haynes-manor#1', 'elsewhere#4'], off: [] }).unknown).toEqual([
      'haynes-manor#1',
      'elsewhere#4',
    ]);
  });
});

describe('pageHtml', () => {
  it('shows each picture under its key, and says which page its line is of', () => {
    const html = pageHtml(page);
    expect(html).toContain('data-key="deerlake#2"');
    expect(html).toContain('data-key="haynes-manor#3"');
    expect(html).not.toContain('data-key="haynes-manor#1"');
    expect(html).toContain('2 个小区，4 张照片');
    expect(html).toContain('"照片审核 photo-review-007 | "');
    expect(html).toContain('已上线 2 张 → 3 张');
  });
});
