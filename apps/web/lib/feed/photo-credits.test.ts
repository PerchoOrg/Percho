import { describe, expect, it } from 'vitest';
import { creditOf, photoCredits } from './photo-credits';

describe('creditOf (phase1067)', () => {
  it("credits a Google photo's first author", () => {
    expect(
      creditOf({
        source: 'google_places',
        attribution: { authorAttributions: [{ displayName: ' Swapnil L ' }, { displayName: 'B' }] },
      }),
    ).toBe('Swapnil L');
  });

  it('credits nothing else', () => {
    expect(creditOf({ source: 'community_site', attribution: null })).toBeNull();
    expect(creditOf({ source: 'google_places', attribution: {} })).toBeNull();
    expect(
      creditOf({ source: 'google_places', attribution: { authorAttributions: [{}] } }),
    ).toBeNull();
  });
});

describe('photoCredits (phase1067)', () => {
  const clips = [
    { duration_s: 4.5, credit: null },
    { duration_s: 3.5, credit: 'H O' },
    { duration_s: 4.5, skipped: true, credit: 'gone' },
    { duration_s: 4.5, credit: 'Swapnil L' },
  ];

  it('times each credited clip as a fraction of the film, skipped clips left out', () => {
    // 4.5 + 3.5 + 4.5 − two crossfades = 11.5 s, no end card (body).
    const got = photoCredits(clips, true);
    expect(got.map((c) => c.text)).toEqual(['H O', 'Swapnil L']);
    // "H O" starts at 4.0 s (after one crossfade), shown 4.25–7.25 s.
    expect(got[0]?.from).toBeCloseTo(4.25 / 11.5, 3);
    expect(got[0]?.to).toBeCloseTo(7.25 / 11.5, 3);
    // The next starts at 7.0 s, shown 7.25–11.25 s.
    expect(got[1]?.from).toBeCloseTo(7.25 / 11.5, 3);
    expect(got[1]?.to).toBeCloseTo(11.25 / 11.5, 3);
  });

  it('is empty for a film with no credits or an unreadable list', () => {
    expect(photoCredits([{ duration_s: 4 }], true)).toEqual([]);
    expect(photoCredits('nope', true)).toEqual([]);
  });
});
