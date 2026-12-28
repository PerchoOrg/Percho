/** One card a line: a line's figures are a list that arrives once and stays (phase1424). */
import { describe, expect, it } from 'vitest';
import { listOf, oneCardALine } from './held-cards';

const stat = (big: string, label: string, source = 'Zillow, November 2026') =>
  ({ type: 'stat', big, label, source }) as const;

describe('listOf', () => {
  it('says once what the rows share, at either end of their labels', () => {
    expect(
      listOf([stat('$470K', 'Tacoma · typical home'), stat('$570K', 'Federal Way · typical home')]),
    ).toEqual({
      type: 'list',
      heading: 'Typical home',
      rows: [
        { big: '$470K', label: 'Tacoma' },
        { big: '$570K', label: 'Federal Way' },
      ],
      source: 'Zillow, November 2026',
    });
    expect(
      listOf([stat('4.99%', 'Georgia · income tax'), stat('8.9%', 'Georgia · sales tax')]),
    ).toMatchObject({
      heading: 'Georgia',
      rows: [
        { big: '4.99%', label: 'income tax' },
        { big: '8.9%', label: 'sales tax' },
      ],
    });
  });

  it('leaves labels whole that share nothing, and names each publisher once', () => {
    const list = listOf([
      stat('3.1 million', 'Greater Atlanta · payroll jobs', 'BLS, 2026'),
      stat('42,000', 'Delta Air Lines · local jobs', 'Metro Atlanta Chamber, 2025'),
      stat('32,000', 'Northside Hospital · local jobs', 'Metro Atlanta Chamber, 2025'),
    ]);
    expect(list.heading).toBeUndefined();
    expect(list.rows[1]).toEqual({ big: '42,000', label: 'Delta Air Lines · local jobs' });
    expect(list.source).toBe('BLS, 2026 · Metro Atlanta Chamber, 2025');
  });
});

describe('oneCardALine', () => {
  const shot = (photo: string, callout?: ReturnType<typeof stat>) => ({
    photo,
    ...(callout ? { callout } : {}),
  });

  it('holds a line’s figures as one list from the first to the line’s end, a row a clip', () => {
    const shots = [
      shot('a'),
      shot('b', stat('$470K', 'Tacoma · typical home')),
      shot('c', stat('$570K', 'Federal Way · typical home')),
      shot('d'),
      shot('e', stat('57°F', 'July · average overnight low')),
    ];
    const out = oneCardALine(shots, [
      { startClip: 0, endClip: 3 },
      { startClip: 4, endClip: 4 },
    ]);
    expect(out[0]?.callout).toBeUndefined();
    expect(out.slice(1, 4).map((s) => s.callout)).toMatchObject([
      { type: 'list', heading: 'Typical home', up: 0, to: 1 },
      { type: 'list', up: 1, to: 2 },
      { type: 'list', up: 2, to: 2 },
    ]);
    // A line's one figure is the card it was.
    expect(out[4]?.callout).toEqual(shots[4]?.callout);
    expect(shots[1]?.callout?.type).toBe('stat');
  });

  it('draws no card that is not a figure', () => {
    const out = oneCardALine(
      [
        shot('a', stat('North', 'Roswell · Alpharetta')),
        shot('b', stat('Intown', 'Atlanta · Decatur')),
      ],
      [{ startClip: 0, endClip: 1 }],
    );
    expect(out.every((s) => !s.callout)).toBe(true);
  });
});
