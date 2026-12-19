/**
 * The two things narration must never get wrong: WHEN a line is spoken, and
 * what it claims about a school.
 */

import { describe, expect, it } from 'vitest';
import {
  MIN_SECTION_SECONDS,
  buildNarrationPrompt,
  buildSections,
  chainSection,
  mergeShortSections,
  parseNarration,
} from './narration';
import { findSchoolAssignment } from './school-language';

const clip = (bucket: string, poi_name: string, duration_s: number) => ({
  bucket,
  poi_name,
  duration_s,
});

describe('buildSections', () => {
  it('anchors each section to the run of clips it describes', () => {
    const sections = buildSections([
      clip('amenities', 'Clubhouse', 4),
      clip('amenities', 'Pool', 4),
      clip('schools', 'Sharon Elementary', 6),
      clip('outdoor', 'Sims Lake Park', 5),
    ]);
    // On the CROSSFADED timeline, which is the one audio is placed against:
    // each transition overlaps the outgoing clip by half a second, so 19s of
    // clips is a 17.5s film and a section ends when the next takes the screen.
    expect(sections.map((s) => [s.bucket, s.startS, s.endS])).toEqual([
      ['amenities', 0, 7.5],
      ['schools', 7.5, 13],
      ['outdoor', 13, 17.5],
    ]);
  });

  it('matches the worker, which is what actually places the audio', () => {
    // These are Bellmoore Park's own clip lengths and the offsets the render
    // worker's ffmpeg command line was built from (2026-08-23). The sections
    // used to be measured on the raw sum, which put the last section at
    // 86-90s when the film only runs to 75.7s.
    const durations = [
      4, 3.5, 2, 4, 3.5, 2, 2, 3, 4, 2, 3.5, 3.5, 3.5, 2, 3.5, 4, 3.5, 3.5, 3, 3.5, 3.5, 2, 3, 2, 2,
      2, 2, 2, 2, 2, 4,
    ];
    const sections = buildSections(durations.map((d, i) => clip(`b${i}`, `P${i}`, d)));
    expect(durations.reduce((a, b) => a + b, 0)).toBe(90);
    expect(sections.at(-1)?.endS).toBeCloseTo(75, 3);
    expect(sections[29]?.startS).toBeCloseTo(70, 3);
    expect(sections[30]?.startS).toBeCloseTo(71.5, 3);
  });

  it('does not give a two-second clip two seconds of narration', () => {
    // Clip 29 of that film — "Try beloved Breakfast Bar." was written to a
    // budget of 2.0s and had 1.5s of screen time, which is how the last two
    // lines ended up spoken on top of each other.
    const sections = buildSections([
      clip('shopping', 'H Mart', 4),
      clip('other', 'The Breakfast Bar', 2),
      clip('pets', 'Newtown Dream Dog Park', 4),
    ]);
    expect(sections[1]!.endS - sections[1]!.startS).toBeCloseTo(1.5, 6);
    expect(sections[1]!.endS - sections[1]!.startS).toBeLessThan(MIN_SECTION_SECONDS);
  });

  it('anchors to clip indices, which is what the worker places audio from', () => {
    const sections = buildSections([
      clip('amenities', 'Clubhouse', 4),
      clip('amenities', 'Pool', 4),
      clip('schools', 'Sharon Elementary', 6),
    ]);
    expect(sections.map((s) => [s.startClip, s.endClip])).toEqual([
      [0, 1],
      [2, 2],
    ]);
  });

  it('collects the distinct places on screen in each section', () => {
    const sections = buildSections([
      clip('schools', 'Sharon Elementary', 3),
      clip('schools', 'Sharon Elementary', 3),
      clip('schools', 'Lambert High', 3),
    ]);
    expect(sections).toHaveLength(1);
    expect(sections[0]?.places).toEqual(['Sharon Elementary', 'Lambert High']);
  });

  it('re-opens a section when a bucket recurs later in the cut', () => {
    // Aberdeen does exactly this: shopping appears at Halcyon and again on the
    // closing Publix shot, 60 seconds apart. They are not one section.
    const sections = buildSections([
      clip('shopping', 'Halcyon', 6),
      clip('outdoor', 'Sims Lake Park', 6),
      clip('shopping', 'Publix', 4),
    ]);
    expect(sections).toHaveLength(3);
    expect(sections[2]?.startS).toBe(11.5);
  });

  it('sizes the word budget from real duration, so a longer cut says more', () => {
    const short = buildSections([clip('amenities', 'Pool', 6)])[0];
    const long = buildSections([clip('amenities', 'Pool', 26)])[0];
    expect(short?.wordBudget).toBe(12);
    expect(long?.wordBudget).toBe(53);
    expect(long?.wordBudget).toBeGreaterThan((short?.wordBudget ?? 0) * 3);
  });
});

describe('mergeShortSections', () => {
  it("speaks a run of short sections as one line (St Marlo's tail)", () => {
    const sections = mergeShortSections(
      buildSections([
        clip('dining', 'Aji-Katsu', 8),
        clip('shopping', 'Publix', 2.5),
        clip('shopping', 'Publix', 2.5),
        clip('asian_community', 'H Mart', 2.5),
        clip('other', 'Patel Brothers', 2.5),
        clip('healthcare', 'Emory Johns Creek Hospital', 3.5),
      ]),
    );
    expect(sections.map((s) => s.places)).toEqual([
      ['Aji-Katsu'],
      ['Publix', 'H Mart', 'Patel Brothers', 'Emory Johns Creek Hospital'],
    ]);
    expect(sections[1]?.bucket).toBe('shopping + asian_community + other + healthcare');
    expect(sections[1]?.startClip).toBe(1);
    expect(sections[1]?.endClip).toBe(5);
    expect(sections.map((s) => s.index)).toEqual([0, 1]);
    // ~11s of footage: a sentence, not four fragments.
    expect(sections[1]?.wordBudget).toBeGreaterThan(20);
  });

  it('never folds a school into its neighbours', () => {
    const sections = mergeShortSections(
      buildSections([
        clip('kids', 'Sharon Forks Library', 3),
        clip('schools', 'Haw Creek Elementary', 2.5),
        clip('schools', 'South Forsyth High', 2.5),
        clip('shopping', 'Sagar Fresh Market', 3),
      ]),
    );
    expect(sections.map((s) => s.bucket)).toEqual(['kids', 'schools', 'shopping']);
  });

  it('leaves a short section between two long ones alone', () => {
    const before = buildSections([
      clip('outdoor', 'Cauley Creek Park', 8),
      clip('fitness', 'Life Time', 3.5),
      clip('kids', 'Railway Museum', 8),
    ]);
    expect(mergeShortSections(before).map((s) => s.places)).toEqual(before.map((s) => s.places));
  });
});

describe('parseNarration', () => {
  const sections = buildSections([
    clip('amenities', 'Clubhouse', 10),
    clip('schools', 'Sharon Elementary', 10),
    clip('pets', 'Caney Creek', 1.2),
  ]);

  it('places each line at its own section start, not at a running total', () => {
    const raw = JSON.stringify({
      lines: [
        { index: 0, text: 'The clubhouse anchors the neighborhood.' },
        { index: 1, text: 'Sharon Elementary sits a mile north.' },
      ],
    });
    const { segments } = parseNarration(raw, sections);
    expect(segments.map((s) => s.startS)).toEqual([0, 10]);
  });

  it('drops a section too short to say anything in', () => {
    const raw = JSON.stringify({ lines: [{ index: 2, text: 'The dog park.' }] });
    expect(parseNarration(raw, sections).segments).toHaveLength(0);
  });

  it('keeps a two-second section — four words fit in two seconds', () => {
    // At the old 2.5s threshold the Aberdeen cut lost three of these in a row,
    // and four of its ninety seconds went quiet on a threshold alone.
    const short = buildSections([clip('pets', 'Caney Creek', 2)]);
    const raw = JSON.stringify({ lines: [{ index: 0, text: 'Walk dogs at Caney Creek.' }] });
    expect(parseNarration(raw, short).segments).toHaveLength(1);
  });

  it('trims an over-budget line by whole sentences, so it stays speakable', () => {
    // Two sentences, the first of which fits: the tail is dropped and what
    // remains is a whole sentence.
    const budget = sections[0]?.wordBudget ?? 0;
    const head = `${'word '.repeat(Math.max(1, budget - 2)).trim()}.`;
    const { segments, warnings } = parseNarration(
      JSON.stringify({ lines: [{ index: 0, text: `${head} And a tail that pushes it over.` }] }),
      sections,
    );
    expect(segments[0]?.text).toBe(head);
    expect(warnings.join()).toContain('trimmed');
  });

  it('DROPS a line when no whole sentence fits, rather than clipping a word', () => {
    // The fallback used to be `slice(0, wordBudget)`, which guillotines a
    // single long sentence and hands the fragment to the TTS — Bellmoore Park
    // got "Further out, H Mart stands as a massive specialty", spoken exactly
    // like that (2026-08-23). Silence over those clips is the better failure.
    const oneLongSentence = `${'word '.repeat(60).trim()}.`;
    const { segments, warnings } = parseNarration(
      JSON.stringify({ lines: [{ index: 0, text: oneLongSentence }] }),
      sections,
    );
    expect(segments).toHaveLength(0);
    expect(warnings.join()).toContain('dropped');
  });

  it('keeps a line a word or two over budget whole', () => {
    // The budget is 92% of the section by construction, so a hair past it eats
    // air rather than the next line. Dropping these is how short sections went
    // silent in the Aberdeen cut.
    const budget = sections[0]?.wordBudget ?? 0;
    const justOver = `${'word '.repeat(budget + 1).trim()}.`;
    const { segments } = parseNarration(
      JSON.stringify({ lines: [{ index: 0, text: justOver }] }),
      sections,
    );
    expect(segments).toHaveLength(1);
    expect(segments[0]?.words).toBe(budget + 1);
  });

  it('ignores a line pointing at a section that does not exist', () => {
    const raw = JSON.stringify({ lines: [{ index: 47, text: 'Somewhere else entirely.' }] });
    expect(parseNarration(raw, sections).segments).toHaveLength(0);
  });

  it('survives a model that wraps its JSON in prose', () => {
    const raw = `Here you go:\n{"lines":[{"index":0,"text":"The clubhouse anchors it."}]}\nHope that helps.`;
    expect(parseNarration(raw, sections).segments).toHaveLength(1);
  });

  it('strips school-assignment phrasing and says so', () => {
    const raw = JSON.stringify({
      lines: [
        { index: 1, text: 'Homes here are zoned for Sharon Elementary. It sits a mile north.' },
      ],
    });
    const { segments, warnings } = parseNarration(raw, sections);
    expect(segments[0]?.text).toBe('It sits a mile north.');
    expect(warnings.join()).toContain('school-assignment');
  });
});

describe('school progression phrasing', () => {
  it('catches the line the original six patterns let through', () => {
    // Produced verbatim by the narration model on 2026-08-20.
    expect(
      findSchoolAssignment(
        'Sharon Elementary and Riverwatch Middle lead directly to Lambert High School.',
      ),
    ).toContain('progresses_to');
  });

  it('catches the other ways of saying the same thing', () => {
    for (const line of [
      'Riverwatch Middle feeds into Lambert High School.',
      'It is the feeder school for the area.',
      'Students then go on to Lambert.',
      'Kids move straight into Lambert High School from there.',
      'Morning routines here flow smoothly toward Sharon Elementary and Lambert High.',
      'Families walk to school in under ten minutes.',
    ]) {
      expect(findSchoolAssignment(line).length, line).toBeGreaterThan(0);
    }
  });

  it('leaves ordinary location language alone', () => {
    for (const line of [
      'Sharon Elementary, Riverwatch Middle, and Lambert High School stand along South Forsyth.',
      // The closing line of a real film, deleted by an over-broad school rule.
      'Publix handles the daily run.',
      'The morning routine here starts with coffee at Peony.',
      'The trail leads to Sims Lake Park.',
      'Quiet paths wind through the grounds and continue on to the pool.',
      'Lambert High School is two miles east.',
    ]) {
      expect(findSchoolAssignment(line), line).toEqual([]);
    }
  });
});

describe('buildNarrationPrompt — schools with no picture (phase837)', () => {
  const base = {
    communityName: 'Twin Lakes',
    city: 'Hoschton',
    state: 'GA',
    sections: buildSections([clip('amenities', 'Pool', 20)]),
  };
  it('asks for every school the film cannot show, with its distance', () => {
    const prompt = buildNarrationPrompt({
      ...base,
      unseenSchools: [
        { name: 'West Jackson Elementary School', miles: 1.8 },
        { name: 'Jackson County High School', miles: 4.4 },
      ],
    });
    expect(prompt).toContain('West Jackson Elementary School (1.8 mi)');
    expect(prompt).toContain('Jackson County High School (4.4 mi)');
  });
  it('says nothing about schools when the film shows them', () => {
    expect(buildNarrationPrompt(base)).not.toContain('SCHOOLS WITH NO PICTURE');
  });
});

describe('chainSection (phase1065.2)', () => {
  it('is the longest line over shops that has room for a sentence', () => {
    const sections = buildSections([
      clip('amenities', 'Pool', 14),
      clip('outdoor', 'Henderson Park', 12),
      clip('shopping', 'Plaza Fiesta', 7),
      clip('dining', 'Verde Taqueria', 9),
    ]);
    expect(chainSection(sections)?.places).toEqual(['Verde Taqueria']);
  });

  it('is the longest line over the surroundings when the shops have no room', () => {
    // West Highlands' close: four seconds over a market and a gym.
    const sections = buildSections([
      clip('amenities', 'Lake', 14),
      clip('outdoor', 'Westside Park', 12),
      clip('schools', 'Boyd Elementary School', 20),
      clip('shopping', 'Ponce City Market', 4),
    ]);
    expect(chainSection(sections)?.places).toEqual(['Westside Park']);
  });

  it('is never the schools or the community itself', () => {
    const sections = buildSections([
      clip('amenities', 'Entrance', 20),
      clip('schools', 'Lakeside High School', 20),
    ]);
    expect(chainSection(sections)).toBeUndefined();
  });
});

describe('parseNarration — the chains are said once (phase1065.2)', () => {
  const sections = buildSections([
    clip('outdoor', 'Henderson Park', 12),
    clip('dining', 'Verde Taqueria', 12),
  ]);
  const raw = (a: string, b: string) =>
    JSON.stringify({
      lines: [
        { index: 0, text: a },
        { index: 1, text: b },
      ],
    });
  const chains = { names: ['Publix', 'The Home Depot'], line: 1 };

  it('is quiet when one line names them', () => {
    const { warnings } = parseNarration(
      raw(
        'Henderson Park keeps a deck over the lake.',
        'Verde Taqueria is dinner, with Publix and Home Depot close.',
      ),
      sections,
      chains,
    );
    expect(warnings.filter((w) => w.startsWith('chains'))).toEqual([]);
  });

  it('says so when no line does, or two do', () => {
    const none = parseNarration(
      raw('Henderson Park keeps a deck over the lake.', 'Verde Taqueria is dinner.'),
      sections,
      chains,
    );
    expect(none.warnings).toContain('chains: named in 0 lines, asked for one');
    const two = parseNarration(
      raw('Henderson Park is past the Publix.', 'Verde Taqueria sits by The Home Depot.'),
      sections,
      chains,
    );
    expect(two.warnings).toContain('chains: named in 2 lines, asked for one');
  });

  it('says so when another line names them than the one chosen', () => {
    const { warnings } = parseNarration(
      raw('Henderson Park is a short way past Publix.', 'Verde Taqueria is dinner.'),
      sections,
      chains,
    );
    expect(warnings).toContain('chains: named in line 0, asked for line 1');
  });

  it('is not asked of a film with no chains to say', () => {
    const { warnings } = parseNarration(raw('Henderson Park.', 'Verde Taqueria.'), sections);
    expect(warnings.filter((w) => w.startsWith('chains'))).toEqual([]);
  });
});

describe('buildNarrationPrompt — chains said, not shown (phase1065)', () => {
  const base = {
    communityName: 'Bedford Estates',
    city: 'Atlanta',
    state: 'GA',
    sections: buildSections([clip('amenities', 'Entrance', 20)]),
  };
  it('asks for the nearby chains once, in passing', () => {
    const prompt = buildNarrationPrompt({
      ...base,
      unseenChains: [
        { name: 'Publix', miles: 1.9 },
        { name: 'Starbucks', miles: 0.8 },
      ],
    });
    expect(prompt).toContain('CHAINS NEARBY, NOT IN THE FILM: Publix (1.9 mi); Starbucks (0.8 mi)');
    expect(prompt).toContain('never a line of their own');
    // Only the community's own act is on screen: no line to name.
    expect(prompt).toContain('Say them ONCE, in the last line');
  });
  it('names the line that carries them', () => {
    const prompt = buildNarrationPrompt({
      ...base,
      sections: buildSections([
        clip('amenities', 'Entrance', 12),
        clip('outdoor', 'Welcome All Park', 8),
        clip('dining', 'Sandtown Pub', 9),
      ]),
      unseenChains: [{ name: 'Publix', miles: 1.9 }],
    });
    expect(prompt).toContain('Say them ONCE, in line 2:');
    expect(prompt).toMatch(/2\. .*dining: Sandtown Pub — THE CHAINS NEARBY ARE SAID IN THIS LINE/);
  });
  it('says nothing about chains when none is near', () => {
    expect(buildNarrationPrompt(base)).not.toContain('CHAINS NEARBY');
  });
});
