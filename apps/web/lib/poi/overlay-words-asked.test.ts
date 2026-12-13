import { describe, expect, it } from 'vitest';
import { needsWordsAsked } from './overlay-text';

describe('needsWordsAsked (phase1031)', () => {
  it('asks again for a photo described with words on it and never asked', () => {
    // Village at Deaton Creek's shot 12, 「12 去文字」.
    expect(
      needsWordsAsked({
        description:
          'Aerial view of Cherokee Bluff High School campus with overlaid text and logo.',
      }),
    ).toBe(true);
  });
  it('leaves a photo already asked, or one with nothing on it', () => {
    expect(needsWordsAsked({ description: 'Aerial with overlaid text', text: [] })).toBe(false);
    expect(needsWordsAsked({ description: 'Aerial view of the school campus' })).toBe(false);
    expect(needsWordsAsked(null)).toBe(false);
  });
});
