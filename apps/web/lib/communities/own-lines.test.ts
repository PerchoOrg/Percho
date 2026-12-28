import { describe, expect, it } from 'vitest';
import {
  OWN_LINES_PRINTED,
  OWN_LINE_MAX,
  OWN_LINE_PRINTED_MAX,
  buildFactsPrompt,
  cleanOwnLines,
} from './own-lines';

const line = (
  text: string,
  source = 'https://example-hoa.org/rules',
  why = 'One plain sentence.',
) => ({
  line: text,
  why,
  source,
});

describe('cleanOwnLines', () => {
  it('keeps a sourced line and takes the full stop off', () => {
    const out = cleanOwnLines({ good: [line('Private 200-acre lake.')], watch: [] });
    expect(out.good).toEqual([line('Private 200-acre lake')]);
    expect(out.watch).toEqual([]);
  });

  it('keeps a line that rests on the material', () => {
    expect(
      cleanOwnLines({ good: [line('Kroger outside the gate', 'material')] }).good,
    ).toHaveLength(1);
  });

  it('leaves out a line over a row, without a why or without a source', () => {
    const out = cleanOwnLines({
      watch: [
        line('Exterior changes always need approval from the board first'),
        line('HOA approves remodels', 'https://example-hoa.org', ''),
        line('Rentals are capped', 'the HOA told me'),
        line('Pool is a private club'),
      ],
    });
    expect(out.watch.map((w) => w.line)).toEqual(['Pool is a private club']);
  });

  it('does not take a listing portal for a source', () => {
    const out = cleanOwnLines({
      watch: [
        line('HOA caps rentals', 'https://www.redfin.com/GA/Suwanee/1-Main-St/home/1'),
        line('HOA restricts rentals', 'https://www.compass.com/homedetails/x'),
        line('HOA initiation fee', 'https://www.homes.com/property/x'),
      ],
    });
    expect(out.watch).toEqual([]);
  });

  it("takes a builder's own page whose name ends as a portal's does", () => {
    const out = cleanOwnLines({
      watch: [
        line('Homes still being built', 'https://www.atlantatownhomes.com/project/windcroft/'),
      ],
    });
    expect(out.watch).toHaveLength(1);
  });

  it('leaves drive times to the page, and who lives there out', () => {
    const out = cleanOwnLines({
      good: [line('Safe, quiet streets'), line('Loved by young families')],
      watch: [line('77 minutes downtown at rush hour'), line('Rail line at the east edge')],
    });
    expect(out.good).toEqual([]);
    expect(out.watch.map((w) => w.line)).toEqual(['Rail line at the east edge']);
  });

  it('takes an agency by its own name: "Public Safety" says nothing of how safe a place is', () => {
    const employers = {
      line: 'Kennestone Hospital employs 4,255 people',
      why: 'Dobbins Air Reserve Base employed 2,000 and Cobb County Public Safety employed 1,600.',
      source: 'https://www.mariettaga.gov/report',
    };
    const out = cleanOwnLines(
      { good: [employers, { ...employers, line: 'Public safety is strong here' }] },
      { inPlainWords: true },
    );
    expect(out.good.map((g) => g.line)).toEqual(['Kennestone Hospital employs 4,255 people']);
  });

  it('takes how often a bus comes and a road slow at rush hour: neither is a drive in minutes', () => {
    const out = cleanOwnLines({
      good: [line('Catch a bus to the train every 15 minutes')],
      watch: [
        line('Buses come 40 minutes or more apart'),
        line('Bouldercrest buses run 40 minutes apart'),
        line('Expect rush-hour traffic on US 278'),
        line('Get 30 minutes of repair work each month'),
        line('12 min to I-85'),
        line('A 20-minute drive to the grocery store'),
        line('Downtown is 25 minutes away'),
        line('The drive takes about 30 minutes'),
      ],
    });
    expect(out.good).toHaveLength(1);
    expect(out.watch.map((w) => w.line)).toEqual([
      'Buses come 40 minutes or more apart',
      'Bouldercrest buses run 40 minutes apart',
      'Expect rush-hour traffic on US 278',
      'Get 30 minutes of repair work each month',
    ]);
  });

  it('prints a line a word over what was asked for, and not one far over', () => {
    const over = 'Pool, golf and even the playground cost extra';
    const far = 'Pool, golf, tennis and even the playground all cost extra here';
    expect(over.length).toBeGreaterThan(OWN_LINE_MAX);
    expect(far.length).toBeGreaterThan(OWN_LINE_PRINTED_MAX);
    const out = cleanOwnLines({ watch: [line(over), line(far)] });
    expect(out.watch.map((w) => w.line)).toEqual([over]);
  });

  it('drops a list of the usual amenities from "good" but keeps a caution about one', () => {
    const out = cleanOwnLines({
      good: [line('Pool, clubhouse and tennis courts'), line('Sports park with two dog runs')],
      watch: [line('Pool and tennis cost extra')],
    });
    expect(out.good.map((g) => g.line)).toEqual(['Sports park with two dog runs']);
    expect(out.watch.map((w) => w.line)).toEqual(['Pool and tennis cost extra']);
  });

  it('says a fact once, under "watch", and prints every one of a side, eight at most', () => {
    const out = cleanOwnLines({
      good: [
        line('Two HOAs on some streets'),
        line('A'),
        line('a'),
        ...['B', 'C', 'D', 'E', 'F', 'G', 'H', 'I'].map((l) => line(l)),
      ],
      watch: [line('Two HOAs on some streets')],
    });
    expect(out.watch).toHaveLength(1);
    expect(out.good.map((g) => g.line)).toEqual(['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H']);
    expect(out.good).toHaveLength(OWN_LINES_PRINTED);
  });

  it('says a school as near, never as zoned, and drops a line that still claims a zone', () => {
    const out = cleanOwnLines({
      good: [
        line(
          'Walk to Mimosa Elementary',
          'https://example-hoa.org',
          'The zoned elementary school is about 0.2 miles from the gate.',
        ),
        line('All 3 zoned schools within 1.6 mi'),
      ],
      watch: [
        line(
          'Atlanta city limits despite name',
          'https://example.org',
          'The neighbourhood is in the City of Atlanta and zoned for Atlanta Public Schools.',
        ),
        line(
          '10% rental cap on detached homes',
          'https://example.org',
          'City zoning conditions limit rentals to one in ten detached homes.',
        ),
      ],
    });
    expect(out.good).toEqual([
      line(
        'Walk to Mimosa Elementary',
        'https://example-hoa.org',
        'The elementary school is about 0.2 miles from the gate.',
      ),
      line('All 3 schools within 1.6 mi'),
    ]);
    expect(out.watch.map((w) => w.line)).toEqual(['10% rental cap on detached homes']);
  });

  it('reads nothing from an answer that is not shaped as asked', () => {
    expect(cleanOwnLines(null)).toEqual({ good: [], watch: [] });
    expect(cleanOwnLines({ good: 'a lake', watch: [null, 'x', 3] })).toEqual({
      good: [],
      watch: [],
    });
  });
});

describe('buildFactsPrompt', () => {
  it('names the place and its own website, and asks what six months there would teach', () => {
    const prompt = buildFactsPrompt({
      name: 'Windward',
      city: 'Alpharetta',
      state: 'GA',
      website: 'https://windwardhomesga.com',
    });
    expect(prompt).toContain('Neighbourhood: Windward, Alpharetta, GA\nIts website: https://');
    expect(prompt).toContain('learn only after living there for six\nmonths');
    // The kind of place first, the four questions, and the test a fact has to pass.
    for (const part of [
      '"lake", on a lake',
      'IS IT MINE TO USE?',
      '"dealbreaker"',
      'How much the HOA dues are',
    ])
      expect(prompt).toContain(part);
    expect(buildFactsPrompt({ name: 'Hillbrooke', city: null, state: null })).toContain(
      'Neighbourhood: Hillbrooke\n',
    );
  });
});
