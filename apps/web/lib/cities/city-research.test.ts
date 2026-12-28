import { describe, expect, it } from 'vitest';
import {
  buildCityResearchPrompt,
  groundingRedirects,
  parseCityResearch,
  withPages,
} from './city-research';

const johnsCreek = { name: 'Johns Creek', state: 'GA', lat: 34.0607, lng: -84.1691 };
const redirect = (id: string) =>
  `https://vertexaisearch.cloud.google.com/grounding-api-redirect/${id}`;

describe('buildCityResearchPrompt', () => {
  const prompt = buildCityResearchPrompt(johnsCreek);
  it('asks about the city it is given', () => {
    expect(prompt).toContain(
      '* City: Johns Creek\n* State: GA\n* Reference center: 34.0607, -84.1691',
    );
    expect(prompt).not.toMatch(/\{\{[A-Z]+\}\}/);
  });
  it('asks for none of the fields nothing reads', () => {
    for (const field of [
      'media_rights',
      'name_verification',
      'boundary_verified',
      'filming_access',
      'research_summary',
      'coordinates',
    ]) {
      expect(prompt).not.toContain(`"${field}"`);
    }
  });
  it('asks for the places and the direction alone (version 3)', () => {
    // What the city's Facts and its figures are asked for by themselves.
    for (const gone of [
      'STORYTELLING',
      'LIVING TRADE-OFFS',
      'RESIDENTIAL CHARACTER',
      '"storytelling"',
      '"tradeoffs"',
      '"residential_character"',
      '"school_context"',
      '"comparison_cities"',
      '"skipped"',
      '"location_scope"',
      '"operating_status"',
      '"event_timing"',
      '"buyer_relevance"',
      'how it got its name',
    ]) {
      expect(prompt).not.toContain(gone);
    }
    expect(prompt).toContain('Do not research or report them here.');
    expect(prompt).toContain('Describe the city as it is to live in today.');
  });
  it('numbers its steps one to seven, none missing', () => {
    expect([...prompt.matchAll(/^STEP (\d+) — /gm)].map((m) => m[1])).toEqual([
      '1',
      '2',
      '3',
      '4',
      '5',
      '6',
      '7',
    ]);
  });
  it('keeps the evidence, the film priorities and the takeaways', () => {
    for (const field of ['quote', 'film_priority', 'visual_hook', 'three_takeaways']) {
      expect(prompt).toContain(`"${field}"`);
    }
  });
});

describe('groundingRedirects / withPages', () => {
  const answer = {
    highlights: [{ url: redirect('a'), source: redirect('b') }],
    differentiators: [{ evidence: [{ url: redirect('a') }, { url: 'https://example.com/x' }] }],
  };
  it('finds each search link once, and only those', () => {
    expect(groundingRedirects(answer)).toEqual([redirect('a'), redirect('b')]);
  });
  it('puts the page in place of each link it resolved', () => {
    const got = withPages(answer, new Map([[redirect('a'), 'https://city.gov/park']]));
    expect(got.highlights[0]).toEqual({ url: 'https://city.gov/park', source: redirect('b') });
    expect(got.differentiators[0]?.evidence[1]?.url).toBe('https://example.com/x');
  });
});

describe('parseCityResearch', () => {
  it('reads the places with what research said of them for the film', () => {
    const got = parseCityResearch({
      narrative_angle: 'A river city.',
      city_site: 'https://johnscreekga.gov',
      highlights: [
        {
          id: 'cauley-creek-park',
          name: 'Cauley Creek Park',
          kind: 'signature',
          fact: 'Opened in July 2023.',
          url: 'https://johnscreekga.gov/parks/cauley-creek-park',
          quote: 'opened in July 2023',
          film_priority: 'hero',
          visual_hook: 'A trail by the river.',
          buyer_relevance: 'A park on the river.',
        },
        { name: 'Odd', kind: 'nightlife', fact: 'A bar.' },
      ],
      known: [{ name: 'H Mart', kind: 'errands', highlight: 'Groceries.' }],
      skipped: [{ kind: 'landmark', why: 'Few historic sites.' }],
      tradeoffs: [{ fact: 'No rail.' }],
    });
    expect(got.highlights).toEqual([
      {
        name: 'Cauley Creek Park',
        kind: 'signature',
        fact: 'Opened in July 2023.',
        url: 'https://johnscreekga.gov/parks/cauley-creek-park',
        quote: 'opened in July 2023',
        research_id: 'cauley-creek-park',
        film_priority: 'hero',
        visual_hook: 'A trail by the river.',
        buyer_relevance: 'A park on the river.',
      },
    ]);
    expect(got.city_site).toBe('https://johnscreekga.gov');
    expect(got.known).toHaveLength(1);
    expect(got.skipped).toEqual([{ bucket: 'landmark', why: 'Few historic sites.' }]);
    expect(got.context.tradeoffs).toEqual([{ fact: 'No rail.' }]);
  });
});
