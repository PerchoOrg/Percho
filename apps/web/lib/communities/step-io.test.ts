import { describe, expect, it } from 'vitest';
import { type CommunityStepContext, communityStepIO } from './step-io';

const run = {
  agent_research: {
    community: { name: 'Evanshire', city: 'Duluth', zip: '30096' },
    agents: {
      gemini_a: {
        ok: true,
        mode: 'grounded',
        model: 'gpt-6.3-astra',
        usage: { output_tokens: 15086 },
        parsed: {
          narrative_angle: 'A new gated neighborhood.',
          community_site: 'https://a',
          pois: [
            {
              name: 'Harris Elementary School',
              bucket: 'schools',
              why: 'Zoned elementary.',
              source: 'https://b',
              approx_miles: 0.3,
            },
            { name: 'Town Green', bucket: 'outdoor', source: 'google_top_rated' },
          ],
          around: [{ name: 'Kroger', highlight: 'Open late.', approx_miles: 2.8 }],
          buckets_deliberately_skipped: [{ bucket: 'transit', why: 'No rail.' }],
        },
      },
    },
  },
  resolve: {
    resolved: [{ place_id: 'g1', name: 'Town Green', bucket: 'outdoor', distance_m: 1609 }],
    dropped: [],
  },
  ingest: {
    added: 33,
    pages_done: 2,
    pages: [
      { label: 'Home', url: 'https://a', found: 73, added: 33, skipped: 40 },
      { label: 'Gone', url: 'https://c', error: 'HTTP 404' },
    ],
  },
  filter: { kept: 98 },
  around: { added: 30, highlights: { p1: 'Open late.', p9: 'Unlinked since.' } },
  place_facts: {
    neighborhood: [{ fact: 'Four properties.', source: 'https://d' }],
    places: { p1: { facts: [{ fact: 'Opened in 1990.', source: 'https://e' }] } },
  },
  photos: {
    results: {
      g1: { fetched: 3, reused: 1, skipped: 0 },
      p1: { fetched: 0, reused: 0, skipped: 0 },
      g3: { skipped: 'poi upsert failed: x' },
    },
    story: { key: 'town', why: 'town: shops' },
    shots: [
      { label: 'Entrance', bucket: 'amenities', engine: 'kenburns', duration_s: 3.6 },
      { label: 'Pool', bucket: 'amenities', engine: 'kenburns', duration_s: 4 },
    ],
    dropped: [{ reason: 'a copy' }, { reason: 'far' }, { reason: 'a copy' }],
    narration: {
      voice: 'Kore',
      segments: [{ index: 0, startS: 0, endS: 6.6, text: 'Evanshire is new.' }],
      sections: [{ index: 0, places: ['Entrance', 'Pool'] }],
      warnings: ['distance-heavy'],
    },
  },
};
const ctx: CommunityStepContext = {
  placeNames: { p1: 'Kroger' },
  photos: [
    { id: 'a', status: 'rejected', reviewed_by: 'u1', poi_name: 'Pool', rejection_reason: 'blur' },
    { id: 'b', status: 'rejected', reviewed_by: null, poi_name: 'Gym' },
    { id: 'c', status: 'approved', reviewed_by: 'u1', poi_name: 'Pool' },
  ],
  rejectedHere: [
    { id: 'a', place: 'Pool' },
    { id: 'd', place: 'Kroger', description: 'A shop front.' },
  ],
};
const rows = (step: string, title: string, of: unknown = run) =>
  communityStepIO(step, of, ctx)?.sections.find((s) => s.title === title)?.rows ?? [];

describe('communityStepIO', () => {
  it("shows research's places and links only a source that is an address", () => {
    expect(rows('research', 'Places')).toMatchObject([
      { title: 'Harris Elementary School', note: 'schools · 0.3 mi', href: 'https://b' },
      { title: 'Town Green', href: undefined },
    ]);
    expect(rows('research', 'Not filled')[0]).toMatchObject({ title: 'transit' });
  });
  it('says why a search that stopped left nothing', () => {
    const io = communityStepIO(
      'research',
      { research_progress: { status: 'failed', error: 'allowance spent' } },
      ctx,
    );
    expect(io?.summary).toEqual([['Error', 'allowance spent']]);
  });
  it('tells a place with nothing fetched from one that failed', () => {
    expect(rows('photos', "Google's photos per place")).toEqual([
      { title: 'Town Green', text: '3 fetched, 1 used again' },
      {
        title: 'Kroger',
        text: 'nothing fetched: it has photos from before, or Google has none',
        tone: 'muted',
      },
      { title: 'g3', text: 'poi upsert failed: x', tone: 'bad' },
    ]);
  });
  it('marks a page that could not be read', () => {
    expect(rows('ingest', 'Pages')[1]).toMatchObject({ text: 'HTTP 404', tone: 'bad' });
  });
  it('names a place kept by id, and leaves the id of one no longer linked', () => {
    expect(rows('around', "Each place's sentence").map((x) => x.title)).toEqual(['Kroger', 'p9']);
  });
  it("counts a person's verdicts, not the pipeline's, and a photo once", () => {
    const io = communityStepIO('review', run, ctx);
    expect(io?.reads[0]).toBe('Tag & Filter: 98 photos kept');
    expect(io?.summary).toEqual([
      ['Approved by hand', '1'],
      ['Rejected everywhere', '1'],
      ['Rejected here only', '1'],
    ]);
    expect(rows('review', 'Rejected everywhere')).toMatchObject([{ title: 'Pool', note: 'blur' }]);
    expect(rows('review', 'Rejected here only')).toEqual([
      { title: 'Kroger', text: 'A shop front.' },
    ]);
  });
  it("shows the plan's lines over their places, its facts and what was left out", () => {
    expect(rows('plan', 'Narration')[0]).toEqual({
      title: '0–6.6 s',
      text: 'Evanshire is new.',
      note: 'Entrance, Pool',
    });
    expect(rows('plan', 'Facts it was given').map((x) => x.title)).toEqual([
      'The neighborhood',
      'Kroger',
    ]);
    expect(rows('plan', 'Why photos were left out')).toEqual([
      { title: 'a copy', note: '2' },
      { title: 'far', note: '1' },
    ]);
  });
  it('takes the way a film is told from the run, with no reason that is not its own', () => {
    const told = { ...run, telling: { key: 'neighbor' } };
    expect(communityStepIO('plan', told, ctx)?.summary).toContainEqual(['Told as', 'neighbor']);
    expect(rows('plan', 'Why it is told this way', told)).toEqual([]);
    expect(rows('plan', 'Why it is told this way')).toEqual([
      { title: 'Reason', text: 'town: shops' },
    ]);
  });
  it('says why a plan was refused, and does not pass the first arrangement off as one', () => {
    const { narration, ...draft } = run.photos;
    expect(narration).toBeDefined();
    const refused = {
      ...run,
      photos: draft,
      plan: { error: 'no_community_footage', message: 'no shot from the community itself' },
    };
    const io = communityStepIO('plan', refused, ctx);
    expect(io?.summary[0]).toEqual([
      'Error',
      'no_community_footage: no shot from the community itself',
    ]);
    expect(rows('plan', 'Shots', refused)).toEqual([]);
    expect(rows('plan', 'Why photos were left out', refused)).toEqual([]);
    expect(communityStepIO('generate', refused, ctx)?.reads).toEqual([
      'plan: refused, no shot list',
    ]);
  });
  it('shows every step of an empty run as not run, and none it does not know', () => {
    const steps = ['research', 'resolve', 'photos', 'ingest', 'listings', 'schools', 'tag'];
    const later = ['fingerprint', 'around', 'plan', 'generate', 'explore', 'assemble'];
    for (const step of [...steps, ...later]) {
      const io = communityStepIO(step, {}, ctx);
      expect(io?.reads.length, step).toBeGreaterThan(0);
      expect(
        io?.sections.every((s) => s.rows.length === 0),
        step,
      ).toBe(true);
    }
    expect(communityStepIO('script', run, ctx)).toBeNull();
  });
});
