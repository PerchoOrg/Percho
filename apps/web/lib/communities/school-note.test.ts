import { describe, expect, it } from 'vitest';
import { gradesLine, schoolNote, schoolOnList } from './school-note';

/** Lines that were on show on 2026-12-24, and what each says now. */
const SAID: [was: string, now: string][] = [
  ['Zoned middle school for every Tuxford address', 'Middle school nearby'],
  ['Zoned high school; a key draw in listings', 'High school nearby'],
  [
    'Zoned elementary on Barnwell Road, a short drive',
    'Elementary school on Barnwell Road, a short drive',
  ],
  [
    'Zoned elementary (Forsyth County), about a half-mile away',
    'Elementary school (Forsyth County), about a half-mile away',
  ],
  [
    'Zoned middle school, next to the elementary on Majors Road',
    'Middle school, next to the elementary on Majors Road',
  ],
  [
    'Zoned high school known for strong academics and athletics.',
    'High school known for strong academics and athletics.',
  ],
  [
    'Zoned middle school serving sixth through eighth grades.',
    'Middle school serving sixth through eighth grades.',
  ],
  [
    'The assigned public middle school for grades six through eight.',
    'Public middle school for grades six through eight.',
  ],
  [
    'Top-rated zoned elementary school serving Windermere neighborhood children.',
    'Top-rated elementary school.',
  ],
  [
    "The neighborhood's assigned elementary school on Honey Creek Road.",
    'Elementary school on Honey Creek Road.',
  ],
  ['Builder lists it as the zoned high school', 'High school nearby'],
  ['Zoned middle school in recent listings; opened 2021', 'Middle school, opened 2021'],
  ['Zoned elementary on recent listings; STEM-certified', 'Elementary school, STEM-certified'],
  ['Zoned elementary; some streets go to Sagamore Hills instead', 'Elementary school nearby'],
  ['Zoned per MLS; district reviewing its zone for 2026–27', 'School nearby'],
  [
    'Zoned high school, next door to Mill Creek Middle',
    'High school, next door to Mill Creek Middle',
  ],
];

describe('schoolNote', () => {
  it.each(SAID)('%s', (was, now) => {
    expect(schoolNote(was)).toBe(now);
  });

  it('leaves a line that claims nothing as it is', () => {
    for (const line of [
      'Middle school with a STEM lab, half a mile up Majors Road',
      'Elementary for grades K–5, rebuilt in 2020',
      'High school known for its marching band',
    ])
      expect(schoolNote(line)).toBe(line);
  });

  it('says the same thing twice over', () => {
    for (const [, now] of SAID) expect(schoolNote(now)).toBe(now);
  });
});

describe('gradesLine', () => {
  it('says the grades of a public school the list holds', () => {
    expect(gradesLine('3-5')).toBe('Public school, grades 3 to 5');
    expect(gradesLine('6-6')).toBe('Public school, grade 6 only');
    expect(gradesLine('PK-2')).toBe('Public school, pre-K to grade 2');
    expect(gradesLine('PK-K')).toBe('Public school, pre-K to kindergarten');
    expect(gradesLine('K-8', true)).toBe('Public charter school, kindergarten to grade 8');
  });

  it('is left as it is by schoolNote, and is nothing for a range it cannot read', () => {
    expect(schoolNote('Public school, grades 3 to 5')).toBe('Public school, grades 3 to 5');
    expect(gradesLine(null)).toBeNull();
    expect(gradesLine('UG')).toBeNull();
  });
});

describe('schoolOnList', () => {
  const at = (city: string) => `100 Main St, ${city}, WA 98000, USA`;
  const list = [
    { name: 'Lake Hills Elementary', city: 'Bellevue' },
    { name: 'Interlake Senior High School', city: 'Bellevue' },
    { name: 'Woodinville HS', city: 'Woodinville' },
    { name: 'Meadowdale Elementary', city: 'Lynnwood' },
    { name: 'Meadowdale High School', city: 'Lynnwood' },
    { name: 'Lincoln Elementary', city: 'Olympia' },
    { name: 'Lincoln Elementary School', city: 'Olympia' },
  ];
  const found = (name: string, city: string) =>
    schoolOnList({ name, address: at(city) }, list)?.name ?? null;

  it('finds a school however the list writes its name', () => {
    expect(found('Lake Hills Elementary School', 'Bellevue')).toBe('Lake Hills Elementary');
    expect(found('Interlake High School', 'Bellevue')).toBe('Interlake Senior High School');
    expect(found('Woodinville High School', 'Woodinville')).toBe('Woodinville HS');
    expect(found('Meadowdale High School', 'Lynnwood')).toBe('Meadowdale High School');
  });

  it('takes the name as written before another like it, and never guesses', () => {
    expect(found('Lincoln Elementary School', 'Olympia')).toBe('Lincoln Elementary School');
    expect(found('Lincoln Elementary School', 'Bellevue')).toBeNull();
    expect(found('Meadowdale Middle School', 'Lynnwood')).toBeNull();
    expect(found('Heritage Christian Academy', 'Bellevue')).toBeNull();
  });
});
