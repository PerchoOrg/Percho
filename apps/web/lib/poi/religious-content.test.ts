import { describe, expect, it } from 'vitest';
import { isReligiousPhoto, isReligiousPlace, photoTitle } from './religious-content';

describe('isReligiousPlace', () => {
  it('catches the temple that reached Aberdeen', () => {
    // NASSTA arrived as a name the research agent proposed, with Google
    // returning it under a non-religious primary type.
    expect(
      isReligiousPlace({
        name: 'North America Shirdi Sai Temple Of Atlanta (NASSTA)',
        bucket: 'faith',
        primaryType: 'tourist_attraction',
        types: ['tourist_attraction', 'point_of_interest'],
      }),
    ).toBe(true);
  });

  it('catches a place by Google type even when the name is secular', () => {
    expect(isReligiousPlace({ name: 'Riverstone Center', primaryType: 'church' })).toBe(true);
    expect(isReligiousPlace({ name: 'Community Hall', types: ['place_of_worship'] })).toBe(true);
  });

  it('catches a place by name even when Google has no religious type', () => {
    for (const name of [
      'St. Brigid Catholic Church',
      'Masjid Al-Farooq',
      'Temple Kol Emeth',
      'Guru Nanak Gurdwara',
      'Holy Trinity Chapel',
    ]) {
      expect(isReligiousPlace({ name, primaryType: 'point_of_interest' })).toBe(true);
    }
  });

  it('catches anything still tagged into the faith bucket', () => {
    expect(isReligiousPlace({ name: 'Unnamed', bucket: 'faith' })).toBe(true);
  });

  it('leaves ordinary places alone', () => {
    for (const name of [
      'Sharon Elementary School',
      'Publix Super Market at The Village Shoppes at Windermere',
      'Sims Lake Park',
      'MOTW Coffee and Pastries',
      'Saints Row Bistro', // the one street-name exception the pattern allows
    ]) {
      expect(isReligiousPlace({ name, primaryType: 'point_of_interest' })).toBe(false);
    }
  });

  it('errs toward exclusion on an ambiguous name', () => {
    // "Temple Coffee" loses one candidate out of a dozen; a missed place of
    // worship is a fair-housing exposure. The trade is deliberate.
    expect(isReligiousPlace({ name: 'Temple Coffee Roasters' })).toBe(true);
  });
});

describe('isReligiousPhoto', () => {
  it('catches the shrine that shipped in Aberdeen, tagged only as a celebration', () => {
    expect(
      isReligiousPhoto({
        description:
          'A cultural celebration featuring a decorated shrine placed in the center of a school gymnasium.',
        tags: ['event', 'school-gym', 'cultural-celebration', 'community-gathering'],
      }),
    ).toBe(true);
  });

  it('catches it from the tags alone', () => {
    expect(isReligiousPhoto({ description: 'A gathering', tags: ['hindu', 'festival'] })).toBe(
      true,
    );
  });

  it('catches a picture whose subject is a place of worship, by its tag or its first words', () => {
    expect(
      isReligiousPhoto({
        description:
          'A tall, white church with red trim and a steeple against a clear blue sky, situated next to some residential houses.',
        tags: ['church', 'architecture', 'sunny', 'community'],
      }),
    ).toBe(true);
    expect(isReligiousPhoto({ description: 'The stone chapel at the end of the lawn.' })).toBe(
      true,
    );
    // A square with a church somewhere behind it is still the square.
    expect(
      isReligiousPhoto({
        description: 'Marietta Square at dusk, the fountain lit, a church spire beyond the trees.',
        tags: ['square', 'fountain'],
      }),
    ).toBe(false);
  });

  it('leaves an ordinary school photo alone', () => {
    expect(
      isReligiousPhoto({
        description: 'Aerial view of Lambert High School campus, featuring the football stadium.',
        tags: ['school', 'aerial', 'stadium'],
      }),
    ).toBe(false);
  });

  it('is false for an empty annotation rather than throwing', () => {
    expect(isReligiousPhoto({})).toBe(false);
    expect(isReligiousPhoto({ description: null, tags: null })).toBe(false);
  });
});

describe("a photo's own title (phase872)", () => {
  it('catches the church labyrinth the tagger called a park', () => {
    const attribution = {
      commons_title: 'File:Unitarian Universalist Metro Atlanta North labyrinth, Roswell GA.jpg',
    };
    expect(
      isReligiousPhoto({
        description:
          'A stone-paved labyrinth in a park setting featuring a bench under a small wooden pergola.',
        tags: ['park', 'labyrinth'],
        title: photoTitle(attribution),
      }),
    ).toBe(true);
    expect(isReligiousPhoto({ title: 'https://example.org/first-baptist-church-gallery' })).toBe(
      true,
    );
  });
  it('leaves a secular title alone', () => {
    expect(
      isReligiousPhoto({
        description: 'A street in downtown Roswell',
        title: photoTitle({ commons_title: 'File:Downtown Roswell GA, Dec 2016 1.jpg' }),
      }),
    ).toBe(false);
    expect(photoTitle({ source_page: 'https://www.roswellgov.com' })).toBe(
      'https://www.roswellgov.com',
    );
    expect(photoTitle(null)).toBeNull();
  });
});
