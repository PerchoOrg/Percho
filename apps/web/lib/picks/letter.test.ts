import {
  type PersonSaid,
  clientNames,
  greetingName,
  letterNote,
  letterTitle,
  linkTitle,
  picksName,
  placeSaid,
  placesWords,
} from '@percho/shared/picks';
import { describe, expect, it } from 'vitest';

describe('greetingName', () => {
  it('takes a first name, or both first names of a couple', () => {
    expect(greetingName('Marcus Reed')).toBe('Marcus');
    expect(greetingName('Lily & Tom Chen')).toBe('Lily & Tom');
    expect(greetingName('Lily & Tom')).toBe('Lily & Tom');
    expect(greetingName('Priya and Jay Patel')).toBe('Priya and Jay');
    expect(greetingName('  Ana  ')).toBe('Ana');
  });
});

describe('letterTitle / letterNote', () => {
  it('names the client and counts the communities', () => {
    expect(letterTitle('Lily & Tom Chen', 4)).toBe(
      "Lily & Tom, 4 communities I'd love to show you",
    );
    expect(letterTitle('Marcus Reed', 1)).toBe("Marcus, a community I'd love to show you");
  });
  it('greets the client and signs with the agent first name', () => {
    const note = letterNote('Lily & Tom Chen', 'Dana Cole');
    expect(note.startsWith('Hi Lily & Tom,')).toBe(true);
    expect(note.endsWith('— Dana')).toBe(true);
  });
});

describe('picksName', () => {
  it('names the picks after the clients, the conditions in brackets', () => {
    expect(
      picksName(['Lily & Tom Chen'], {
        where: ['Suwanee'],
        price: ['to750'],
        kinds: [],
      }),
    ).toBe('Community picks for Lily & Tom (Suwanee, $500K – $750K)');
    expect(
      picksName(['Lily & Tom Chen', 'Marcus Reed'], {
        where: ['Suwanee', 'Johns Creek', 'Cumming', 'Duluth'],
        price: [],
        kinds: ['house'],
      }),
    ).toBe('Community picks for Lily & Tom and Marcus (Suwanee, Johns Creek +2, Houses)');
    expect(picksName([], { where: [], price: [], kinds: [] })).toBe('Community picks');
    // Search's conditions (phase1127): a part of the metro, the drive, a range.
    expect(
      picksName(['Lily'], {
        where: ['|north', 'Suwanee|northeast', 'Suwanee|north'],
        price: [],
        kinds: [],
        budget: { min: null, max: 900_000 },
        commute: { to: 'perimeter', max: 45 },
      }),
    ).toBe('Community picks for Lily (North Atlanta, Suwanee, 45 min to Perimeter, up to $900K)');
  });
  it('says city or both by what the picks hold (phase919)', () => {
    const f = { where: ['Suwanee'], price: [], kinds: [] };
    expect(picksName(['Lily'], f, { communities: 0, cities: 2 })).toBe(
      'City picks for Lily (Suwanee)',
    );
    expect(picksName(['Lily'], f, { communities: 3, cities: 1 })).toBe(
      'City & community picks for Lily (Suwanee)',
    );
    expect(picksName(['Lily'], f, { communities: 3, cities: 0 })).toBe(
      'Community picks for Lily (Suwanee)',
    );
  });
});

describe('placesWords / letterTitle with cities (phase916)', () => {
  it('names communities, cities, or places when both', () => {
    expect(placesWords(3, 0)).toBe('3 communities');
    expect(placesWords(0, 1)).toBe('1 city');
    expect(placesWords(0, 2)).toBe('2 cities');
    expect(placesWords(2, 1)).toBe('3 places');
    expect(placesWords(1, 0, 'a')).toBe('a community');
  });
  it('titles a list of cities alone', () => {
    expect(letterTitle('Lily & Tom Chen', 0, 1)).toBe("Lily & Tom, a city I'd love to show you");
    expect(letterTitle('Marcus Reed', 2, 2)).toBe("Marcus, 4 places I'd love to show you");
  });
});

describe('a link for several people (phase1636)', () => {
  it('greets nobody by name', () => {
    expect(linkTitle(4)).toBe("4 communities I'd love to show you");
    expect(linkTitle(1)).toBe("A community I'd love to show you");
    expect(linkTitle(0, 1)).toBe("A city I'd love to show you");
    expect(letterNote(null, 'Dana Cole').startsWith('Hi,\n')).toBe(true);
  });
  it('reads the clients apart at the commas, and a couple as one', () => {
    expect(clientNames('Lily, Daniel,Mei')).toEqual(['Lily', 'Daniel', 'Mei']);
    expect(clientNames('张岩，尚妍、Mei；Tom')).toEqual(['张岩', '尚妍', 'Mei', 'Tom']);
    expect(clientNames('Lily & Tom Chen, Priya and Jay Patel')).toEqual([
      'Lily & Tom Chen',
      'Priya and Jay Patel',
    ]);
    expect(clientNames(' Lily ,, lily,\n Mei  Wong ')).toEqual(['Lily', 'Mei Wong']);
    expect(clientNames('  ')).toEqual([]);
  });
});

describe('what everybody on a link said of one place', () => {
  const said = (placeId: string, over: Partial<PersonSaid['answers'][number]>) => ({
    placeId,
    answer: null,
    passReason: null,
    note: null,
    ...over,
  });
  const people: PersonSaid[] = [
    {
      name: 'Lily Chen',
      answers: [said('a', { answer: 'like', note: 'Near my sister.' })],
    },
    {
      name: null,
      answers: [said('a', { answer: 'like' }), said('b', { note: 'Schools?' })],
    },
    {
      name: 'Tom',
      answers: [said('a', { answer: 'pass', passReason: 'price' })],
    },
  ];

  it('adds up, each by their first name; who has not said theirs is counted', () => {
    expect(placeSaid(people, 'a')).toEqual({
      like: { count: 2, names: ['Lily'] },
      maybe: { count: 0, names: [] },
      pass: { count: 1, names: ['Tom'] },
      notes: [
        { name: 'Lily', reason: null, note: 'Near my sister.' },
        { name: 'Tom', reason: 'price', note: null },
      ],
    });
  });

  it('has a note with no answer, and is null where nobody said anything', () => {
    expect(placeSaid(people, 'b')?.notes).toEqual([{ name: null, reason: null, note: 'Schools?' }]);
    expect(placeSaid(people, 'c')).toBeNull();
  });
});
