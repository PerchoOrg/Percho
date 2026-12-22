import { describe, expect, it } from 'vitest';
import { chooseStory, parseUsd } from './story';

const place = (name: string, bucket: string, miles: number, type: string | null = null) => ({
  name,
  bucket,
  type,
  miles,
});

describe('chooseStory', () => {
  it('tells Avensong as what its price buys in Milton', () => {
    const s = chooseStory({
      ownWords: ['Avensong Pool', 'crape myrtles at the entrance'],
      places: [place('Avalon', 'shopping', 2.6, 'shopping_mall')],
      priceUsd: 442_000,
      townUsd: 936_770,
      townName: 'Milton',
      schoolPercentile: 95.7,
      highwayMin: 7,
      highwayName: 'GA-400',
    });
    expect(s.key).toBe('value');
    expect(s.lead[0]).toBe('schools');
    expect(s.brief).toContain('MILTON');
    expect(s.brief).toContain('GA-400 is 7 minutes away');
  });

  it('puts water first, then a club, whatever else is true', () => {
    expect(chooseStory({ ownWords: ['Sterling on the Lake boat dock'], places: [] }).key).toBe(
      'water',
    );
    expect(
      chooseStory({ ownWords: ['Echelon Golf Course'], places: [], priceUsd: 1, townUsd: 10 }).key,
    ).toBe('club');
  });

  it('a name is not a river; what the community has is', () => {
    const own = (name: string, words: string[]) =>
      chooseStory({ name, ownWords: words, places: [] }).key;
    expect(own('River Rock', ['River Rock Pool', 'River Rock Courts'])).toBe('everyday');
    expect(own('Cresswind at Lake Lanier', ['Cresswind at Lake Lanier Lake'])).toBe('water');
  });

  it('a pond next door is not a water story; a lake is', () => {
    const near = (name: string) =>
      chooseStory({ ownWords: ['pool'], places: [place(name, 'waterfront', 0.4)] }).key;
    expect(near('Trilith pond lookout')).toBe('everyday');
    expect(near('Lake Avondale')).toBe('water');
  });

  it('tells a community near a centre as quiet streets near it', () => {
    const s = chooseStory({
      ownWords: ['pool'],
      places: [
        place('Halcyon', 'shopping', 2.2, 'shopping_mall'),
        place('Avalon', 'shopping', 5, 'shopping_mall'),
      ],
    });
    expect(s.key).toBe('town');
    expect(s.why).toBe('town: Halcyon');
  });

  it('falls back through schools and parks to an ordinary week', () => {
    expect(chooseStory({ ownWords: [], places: [], schoolPercentile: 93 }).key).toBe('schools');
    expect(
      chooseStory({
        ownWords: [],
        places: [place('A', 'outdoor', 1), place('B', 'outdoor', 1.5), place('C', 'outdoor', 2)],
      }).key,
    ).toBe('outdoors');
    expect(chooseStory({ ownWords: [], places: [] }).key).toBe('everyday');
  });
});

describe('parseUsd', () => {
  it('reads the card figures', () => {
    expect(parseUsd('$442K')).toBe(442_000);
    expect(parseUsd('$1.2M')).toBe(1_200_000);
    expect(parseUsd('$937,000')).toBe(937_000);
    expect(parseUsd(null)).toBeNull();
  });
});
