import { describe, expect, it } from 'vitest';
import {
  asChecked,
  forTheBuyer,
  listFacts,
  passageFor,
  readCheck,
  readFacts,
  tellsOfItsOwner,
} from './place-facts';

const places = [
  { id: 'solarium', name: 'The Solarium', address: null, seen: ['a sign'] },
  { id: 'market', name: 'Farmers Market', address: null, seen: ['stalls'] },
];
const answer = `Here it is:
{"neighborhood": [{"fact": "A trolley line split here in 1893.", "source": "https://a.org/x"}],
 "places": [
  {"n": 1, "facts": [{"fact": "It was a hospital for children.", "source": "https://b.org/y"}]},
  {"n": 2, "facts": [], "warning": "It moved to Mead Road in November 2026."},
  {"n": 9, "facts": [{"fact": "Nowhere.", "source": "https://c.org/z"}]}]}`;

describe('readFacts', () => {
  it('reads the answer by place, and nothing for a place not asked about', () => {
    const f = readFacts(answer, places);
    expect(f?.places.solarium?.facts).toHaveLength(1);
    expect(f?.places.market?.warning).toContain('Mead Road');
    expect(Object.keys(f?.places ?? {})).toEqual(['solarium', 'market']);
    expect(readFacts('no json', places)).toBeNull();
  });
});

describe('the check', () => {
  it('keeps what was found again, as far as the words carry it', () => {
    const f = readFacts(answer, places);
    if (!f) throw new Error('unread');
    const all = listFacts(f);
    const ok = readCheck(
      '{"checked": [{"n": 1, "found": true, "quote": ""}, {"n": 2, "found": true, "note": "It was a hospital.", "quote": "a 50-bed hospital"}]}',
      all,
    );
    if (!ok) throw new Error('unread');
    const left = asChecked(f, ok);
    expect(left.neighborhood).toEqual([]);
    expect(left.places.solarium?.facts).toEqual([
      { fact: 'It was a hospital.', source: 'https://b.org/y' },
    ]);
    // The note that it moved is not a fact to say but a warning to keep.
    expect(left.places.market?.warning).toContain('Mead Road');
    expect(readCheck('sorry', all)).toBeNull();
  });
});

describe('what a writer is given of a place (phase1385)', () => {
  const said = (fact: string, kind?: string) => ({ fact, source: 'https://a.org', kind });

  it('is what one can do at a business, never whose it is or how it began', () => {
    const taproom = {
      facts: [
        said('On the first Saturday rescue dogs come to the patio.', 'event'),
        said('Ashley Derrick brought clients here long before she bought the shop.', 'people'),
        said('It started as a weekly pop-up at a restaurant called Gato.', 'history'),
        said('The owner roasts the beans.', 'use'),
      ],
      warning: 'Taproom changed hands in July 2025.',
    };
    const line = 'Order an espresso.';
    expect(forTheBuyer(taproom, { kind: 'eat', line })).toEqual({
      facts: [said('On the first Saturday rescue dogs come to the patio.', 'event')],
    });
    // Nothing left that says what to do there: the place's own sentence does.
    expect(forTheBuyer({ facts: taproom.facts.slice(1) }, { kind: 'eat', line }).facts).toEqual([
      { fact: 'What one goes there for: Order an espresso.', source: '' },
    ]);
  });

  it('keeps the past of a public place, that it moved, and gives a school no such sentence', () => {
    const park = {
      facts: [said('Neighbors stopped an expressway here.', 'history')],
      warning: 'The playground was rebuilt in 2025.',
    };
    expect(forTheBuyer(park, { kind: 'outdoors' })).toEqual(park);
    expect(
      forTheBuyer({ facts: [] }, { kind: 'schools', line: 'This school serves students.' }).facts,
    ).toEqual([]);
  });

  it('knows an owner of a place from the owner of a dog or a home', () => {
    expect(tellsOfItsOwner("Fellini's cofounder played hard rock.")).toBe(true);
    expect(tellsOfItsOwner('Then she bought the place.')).toBe(true);
    expect(tellsOfItsOwner('Dog owners meet here, and homeowners may dock a boat.')).toBe(false);
  });
});

describe('passageFor', () => {
  it('finds the stretch of a page that speaks of the fact', () => {
    const page = `${'menu home about '.repeat(200)}In 1918 a hospital opened on Hill Street.${' footer'.repeat(300)}`;
    expect(passageFor(page, 'In 1918 a hospital opened here.')).toContain('Hill Street');
    expect(passageFor(page, 'Bands play porches in October.')).toBe('');
  });
});
