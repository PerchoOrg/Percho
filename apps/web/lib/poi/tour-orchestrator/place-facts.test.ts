import { describe, expect, it } from 'vitest';
import { asChecked, listFacts, passageFor, readCheck, readFacts } from './place-facts';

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

describe('passageFor', () => {
  it('finds the stretch of a page that speaks of the fact', () => {
    const page = `${'menu home about '.repeat(200)}In 1918 a hospital opened on Hill Street.${' footer'.repeat(300)}`;
    expect(passageFor(page, 'In 1918 a hospital opened here.')).toContain('Hill Street');
    expect(passageFor(page, 'Bands play porches in October.')).toBe('');
  });
});
