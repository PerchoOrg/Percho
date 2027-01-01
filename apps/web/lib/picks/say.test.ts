import { LANGS, type Lang } from '@percho/shared/lang';
import { txKnown, txLetter } from '@percho/shared/lang-tx';
import { letterNote, letterTitle } from '@percho/shared/picks';
import { describe, expect, it } from 'vitest';
import { basisWords, briefWords, homeTags } from '../buyer-briefs/page';
import { criteriaWords } from './rules';

const OTHERS = LANGS.filter((l): l is Exclude<Lang, 'en'> => l !== 'en');

describe('the letter', () => {
  it('is turned while it is the one the app drafts', () => {
    const note = letterNote('Lily & Tom Chen', 'Vivian Zhang');
    const said = txLetter(note, 'zh').split('\n');
    expect(said[0]).toBe('Lily & Tom，你好：');
    expect(said[2]).toMatch(/^这些是我想着你的情况挑的/);
    expect(said.at(-1)).toBe('— Vivian');
    expect(txLetter(note, 'en')).toBe(note);
  });

  it('claims no line under each place, and turns the one that did', () => {
    expect(letterNote('Ana', 'Vivian Zhang')).not.toMatch(/line under each/);
    const before =
      "I went through these myself with what you told me in mind, and left a line under each one on why I picked it. Watch the tours when you have ten minutes, tap ♥ on the ones you'd like to see in person, and I'll set up the visits.";
    for (const lang of OTHERS)
      expect(txLetter(`${before}\n\n— Vivian`, lang)).not.toMatch(/myself/);
  });

  it('stays the agent’s own words once they changed a line of it', () => {
    const note = 'Hi Ana,\n\nThe second one backs onto the park.\n\n— Vivian';
    for (const lang of OTHERS) expect(txLetter(note, lang)).toBe(note);
  });

  it('has its title in every language', () => {
    for (const lang of OTHERS) {
      for (const [n, cities] of [
        [4, 0],
        [1, 0],
        [0, 2],
        [0, 1],
        [3, 1],
      ] as const) {
        expect(txKnown(letterTitle('Lily & Tom', n, cities), lang)).toBe(true);
      }
    }
  });
});

describe('what the server words on the page', () => {
  it('is in the dictionary, every line of it', () => {
    const lines = [
      ...criteriaWords({
        kinds: ['house', 'townhome', 'condo'],
        budget: { min: null, max: 750_000 },
        bedsMin: 4,
        sqftMin: 2000,
        lotMin: 0.5,
        builtSince: 2010,
        features: ['mainBedroom', 'basement', 'garage3'],
        newHomes: true,
        duesMax: 200,
        districts: ['Gwinnett County'],
        grade: 3,
        minutes: 10,
        commute: { to: 'perimeter', max: 45 },
      }),
      ...briefWords({
        price: { min: 0, max: 600_000 },
        bedsMin: 4,
        high: ['Northview', 'Lambert'],
        middle: ['River Trail'],
        builtSince: 2015,
        builtRequired: false,
        anchor: { name: 'Duluth', lat: 0, lng: 0, minutes: 20 },
        oneLevel: true,
        noHoa: true,
      }),
      ...basisWords(
        {
          built: { from: 2019, to: 2022 },
          sold: 4,
          soldNew: 0,
          drive: { min: 12, max: 20 },
          oneLevel: 3,
          noHoa: 2,
        },
        'Duluth',
        { oneLevel: true, noHoa: true },
      ),
      ...basisWords({ built: { from: 2019, to: 2019 }, sold: 1, soldNew: 0 }, undefined, {
        noHoa: true,
        duesMonthly: 125,
      }),
      ...homeTags(
        { oneLevel: true, hoa: { none: false, monthly: 150 } },
        { oneLevel: true, noHoa: true },
      ),
      'No HOA',
    ];
    expect(lines.length).toBeGreaterThan(25);
    for (const lang of OTHERS) expect(lines.filter((l) => !txKnown(l, lang))).toEqual([]);
  });
});
