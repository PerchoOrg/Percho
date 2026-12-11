import { describe, expect, it } from 'vitest';
import { dropShownCards, sectionNamed, sectionRange } from './city-section';

describe('sectionNamed', () => {
  it('takes a key or a label', () => {
    expect(sectionNamed('homes')?.key).toBe('homes');
    expect(sectionNamed('Overview')?.key).toBe('about');
    expect(sectionNamed('nope')).toBeNull();
  });
});

describe('sectionRange', () => {
  const film = [
    { chapter: 'overview' },
    { chapter: 'history' },
    { chapter: 'schools' },
    { chapter: 'outdoor' },
    { chapter: 'daily' },
    { chapter: 'homes' },
    { chapter: 'homes' },
  ];
  it("finds a section's block of lines across its chapters", () => {
    expect(sectionRange(film, 'about')).toEqual({ start: 0, end: 2 });
    expect(sectionRange(film, 'life')).toEqual({ start: 3, end: 5 });
    expect(sectionRange(film, 'homes')).toEqual({ start: 5, end: 7 });
  });
  it('is null for a section the film lacks or splits', () => {
    expect(sectionRange(film, 'commute')).toBeNull();
    expect(sectionRange([...film, { chapter: 'schools' }], 'schools')).toBeNull();
  });
});

describe('dropShownCards', () => {
  it('takes off a card the rest of the film already shows', () => {
    const card = (big: string) => ({ type: 'stat', big, label: 'x' });
    const out = dropShownCards(
      [
        {
          say: 'a',
          shots: [
            { photo: 'p1', callout: card('32 min') },
            { photo: 'p2', callout: card('$1,613') },
          ],
        },
      ],
      [{ say: 'b', shots: [{ photo: 'p3', callout: card('32 min') }] }],
    );
    expect(out[0]?.shots?.map((s) => s.callout?.big ?? null)).toEqual([null, '$1,613']);
  });
});
