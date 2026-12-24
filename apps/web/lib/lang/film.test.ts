import { lineEm } from '@percho/shared/subtitle-lines';
import { describe, expect, it } from 'vitest';
import {
  type FilmLine,
  MAX_EM,
  filmLinesProblem,
  filmSource,
  putOnFilm,
  sha,
  spaced,
  strangeWord,
  tooWide,
} from './film';

const subtitles = [
  { from: 0, to: 0.03, text: 'Past the stone gates and flower' },
  { from: 0.03, to: 0.05, text: 'beds of White Columns' },
  { from: 0.05, to: 0.08, text: 'the clubhouse waits with its red' },
];

describe('a film’s translated lines', () => {
  const lines: FilmLine[] = [
    [0, 1, '穿过石门和花坛'],
    [2, 2, 'White Columns 的会所就在眼前'],
  ];

  it('are shown while the English they stand for is spoken', () => {
    expect(putOnFilm(subtitles, lines)).toEqual([
      [0, 0.05, '穿过石门和花坛'],
      [0.05, 0.08, 'White Columns 的会所就在眼前'],
    ]);
  });

  it('are refused when they skip, repeat or run past the English', () => {
    expect(filmLinesProblem(3, lines)).toBeNull();
    expect(
      filmLinesProblem(3, [
        [0, 0, 'a'],
        [2, 2, 'b'],
      ]),
    ).toMatch(/starts at 2, not 1/);
    expect(
      filmLinesProblem(3, [
        [0, 1, 'a'],
        [1, 2, 'b'],
      ]),
    ).toMatch(/starts at 1, not 2/);
    expect(filmLinesProblem(3, [[0, 1, 'a']])).toMatch(/end at 1 of 2/);
    expect(filmLinesProblem(3, [[0, 3, 'a']])).toMatch(/end at 3 of 2/);
    expect(putOnFilm(subtitles, [[0, 1, 'a']])).toBeNull();
  });

  it('are refused when the phone would cut them off', () => {
    expect(filmLinesProblem(1, [[0, 0, '一'.repeat(20)]])).toBeNull();
    expect(filmLinesProblem(1, [[0, 0, '一'.repeat(21)]])).toMatch(/too wide/);
  });

  it('belong to the words, not to the cut', () => {
    const recut = subtitles.map((s) => ({ ...s, from: s.from / 2, to: s.to / 2 }));
    expect(sha(filmSource(recut))).toBe(sha(filmSource(subtitles)));
  });
});

describe('strangeWord', () => {
  it('finds a word that is not one of the English’s', () => {
    const source = 'Dalton State is a public college\nin Ellijay';
    expect(strangeWord(source, 'Dalton State는 공립대학입니다')).toBeNull();
    expect(strangeWord(source, '공립대학입니status')).toBe('status');
    expect(strangeWord('At Roswell and Abernathy roads', 'Abernathy Road 路口')).toBeNull();
  });
  it('finds a word of the sentence left in English, and not one inside a name', () => {
    const source = 'Benjamin Banneker is less than 2 miles from here\nThe Collection at the Avenue';
    expect(strangeWord(source, '在 Feldwood 路上，距 here不到2英里')).toBe('here');
    expect(strangeWord(source, '去 The Collection at the Avenue 购物')).toBeNull();
  });
});

describe('spaced', () => {
  it('sets a name off from the Chinese beside it, and leaves figures as they are', () => {
    expect(spaced('在Burdett Park踢球')).toBe('在 Burdett Park 踢球');
    expect(spaced('Lambert 高中于2009年开校')).toBe('Lambert 高中于2009年开校');
  });
});

describe('tooWide', () => {
  it('names the lines the phone would cut off', () => {
    const long: FilmLine = [1, 1, 'Central Park tiene fútbol en césped artificial'];
    expect(tooWide([[0, 0, 'En Central Park hay fútbol'], long])).toEqual([long]);
  });
});

describe('lineEm', () => {
  it('counts a line that fits the card as fitting', () => {
    // Measured in Chrome at 15 px: 246 is the card's room.
    expect(lineEm('White Columns 的会所就在眼前')).toBeLessThanOrEqual(MAX_EM);
    expect(lineEm('穿过石门和花坛')).toBe(7);
    expect(lineEm('Pasando los portones de piedra')).toBeLessThanOrEqual(MAX_EM);
  });
});
