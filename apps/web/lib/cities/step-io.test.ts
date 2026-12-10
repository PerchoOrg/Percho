import { describe, expect, it } from 'vitest';
import { cityStepIO, costOf } from './step-io';

const run = {
  agent_research: {
    agents: {
      gemini_a: {
        ok: true,
        model: 'gemini-4-carbon',
        seconds: 606,
        usage: { input: 7178, output: 34603, thinking: 0 },
        links: { found: 60, resolved: 58, failed: 2 },
        parsed: {
          narrative_angle: 'A river city.',
          highlights: [
            {
              name: 'Cauley Creek Park',
              kind: 'signature',
              fact: 'Opened in 2023.',
              film_priority: 'hero',
              url: 'https://a',
            },
            { name: 'Medlock Bridge', kind: 'homes', fact: '640 homes.' },
          ],
          known: [{ name: 'H Mart', kind: 'errands', highlight: 'Groceries.' }],
          buckets_deliberately_skipped: [{ bucket: 'landmark', why: 'Few.' }],
          context: { tradeoffs: [{ fact: 'No rail.', evidence: [{ url: 'https://b' }] }] },
        },
      },
    },
  },
  resolve: {
    resolved: [{ place_id: 'g1', name: 'Cauley Creek Park', bucket: 'other', distance_m: 3218 }],
    dropped: [{ name: 'Far Place', reason: 'too far' }],
  },
  story: {
    model: 'gemini-4-neon',
    usage: { asked: 2, input: 20000, output: 10000, thinking: 5000, seconds: 300 },
    order: 'Overview → Life → Schools → Homes → Commute',
    seconds: 104,
    highlights: [
      {
        id: 'R1',
        name: 'Cauley Creek Park',
        chapter: 'signature',
        facts: [{ text: 'Opened in 2023.' }],
      },
    ],
    beats: [
      {
        chapter: 'overview',
        seconds: 12,
        say: 'Johns Creek.',
        highlights: ['R1'],
        shots: ['the river'],
      },
    ],
  },
  photos: { results: { g1: { fetched: 3, reused: 5 } } },
};

describe('costOf', () => {
  it('prices tokens at the model, thinking as output', () => {
    expect(costOf('gemini-4-carbon', { input: 1_000_000, output: 0, thinking: 100_000 })).toBe(
      '$6.00',
    );
    expect(costOf('unknown-model', { input: 1 })).toBeUndefined();
  });
});

describe('cityStepIO', () => {
  it("shows research's places, neighbourhoods, trade-offs and what it cost", () => {
    const io = cityStepIO('research', run);
    expect(io?.summary).toContainEqual(['Cost', '$0.72']);
    expect(io?.summary).toContainEqual(['Time', '10 min 6 s']);
    expect(io?.summary).toContainEqual(['Search links resolved', '58 of 60']);
    const section = (t: string) => io?.sections.find((s) => s.title === t)?.rows ?? [];
    expect(section('Places')[0]).toMatchObject({
      title: 'Cauley Creek Park',
      note: 'signature · hero',
    });
    expect(section('Neighbourhoods')).toHaveLength(1);
    expect(section('Trade-offs')[0]).toEqual({ title: 'No rail.', href: 'https://b' });
  });
  it("names a story beat's places by research's names", () => {
    const io = cityStepIO('story', run);
    const beats = io?.sections.find((s) => s.title === 'Beats')?.rows ?? [];
    expect(beats[0]).toMatchObject({
      title: '1 · overview · 12 s',
      note: 'Cauley Creek Park — the river',
    });
    expect(io?.reads).toEqual(['research: 2 places with their facts', 'profile: not run yet']);
  });
  it("names Google's photo results by place, not by id", () => {
    const rows = cityStepIO('photos', run)?.sections[0]?.rows ?? [];
    expect(rows[0]).toEqual({ title: 'Cauley Creek Park', text: '3 fetched, 5 already held' });
  });
  it("shows a merged chip's two parts as one, the second named (phase886)", () => {
    const io = cityStepIO('photos', {
      ...run,
      commons: { added: 4, places: [{ place: 'Cauley Creek Park', found: 6, added: 4 }] },
    });
    expect(io?.summary).toContainEqual(['Commons: Photos added', '4']);
    expect(io?.sections.map((s) => s.title)).toEqual([
      "Google's photos per place",
      'Commons — What it found',
    ]);
    expect(io?.reads).toContain('Wikimedia Commons: licensed photos, one search per place');
  });
  it('shows a step not run yet as empty, and nothing for a step it does not know', () => {
    expect(cityStepIO('script', {})?.sections.every((s) => s.rows.length === 0)).toBe(true);
    expect(cityStepIO('review', run)).toBeNull();
  });
});
