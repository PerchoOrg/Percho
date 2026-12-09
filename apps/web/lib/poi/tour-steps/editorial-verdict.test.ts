import { describe, expect, it } from 'vitest';
import {
  EDITORIAL_DROP_REASON,
  initialVerdict,
  isEditorialReject,
  isNotOwnPlace,
  showsPeople,
} from './shots';

const photo = (tags: Record<string, unknown>, source?: string) => ({
  ai_tags: { description: 'x', usable: true, residential_scope: 'none', ...tags },
  width_px: 1920,
  height_px: 1080,
  storage_path: 'poi/x/y.jpg',
  ...(source ? { source } : {}),
});

describe('initialVerdict — the editorial rejects', () => {
  it('drops food and drink close-ups', () => {
    expect(initialVerdict(photo({ primary_category: 'food' }))).toEqual({
      ok: false,
      reason: EDITORIAL_DROP_REASON,
    });
  });

  it('drops the inside of a business', () => {
    expect(initialVerdict(photo({ primary_category: 'interior' }))).toEqual({
      ok: false,
      reason: EDITORIAL_DROP_REASON,
    });
  });

  it('drops a dog, whatever the category', () => {
    expect(
      initialVerdict(photo({ primary_category: 'landscape', description: 'a dog on the trail' })),
    ).toEqual({ ok: false, reason: EDITORIAL_DROP_REASON });
  });

  it('keeps storefronts, landscapes and words that only contain "cat"', () => {
    expect(initialVerdict(photo({ primary_category: 'storefront' }))).toEqual({ ok: true });
    expect(
      initialVerdict(photo({ primary_category: 'landscape', description: 'Catawba trail' })),
    ).toEqual({ ok: true });
  });

  it('drops logos and event flyers, keeps signs that merely show one', () => {
    for (const description of [
      'Logo for Tutu School, a dance studio for children.',
      "A digital flyer or announcement for a 'Letters to Santa' event.",
      'A poster for the summer concert series.',
      "Trader Joe's logo on a black background",
      "The Trader Joe's logo in red text against a black background.",
    ]) {
      expect(initialVerdict(photo({ primary_category: 'signage', description }))).toEqual({
        ok: false,
        reason: EDITORIAL_DROP_REASON,
      });
    }
    for (const description of [
      'A welcoming sign at Harvest Farm with the park logo in the center.',
      'Bus stop shelter with a movie poster advertisement.',
      'Stone entrance sign for Little Mulberry Park.',
      'Brick entrance wall with the community logo and a fountain.',
      'A storefront sign with the Kroger logo above the doors.',
    ]) {
      expect(initialVerdict(photo({ primary_category: 'signage', description }))).toEqual({
        ok: true,
      });
    }
  });

  it('drops a pet by its breed too (phase808)', () => {
    expect(
      isEditorialReject({
        primary_category: 'interior',
        description:
          'A French Bulldog standing on the tiled floor of a veterinary clinic waiting room.',
      }),
    ).toBe(true);
    expect(
      isEditorialReject({
        primary_category: 'storefront',
        description:
          'Exterior facade of Free Home Animal Hospital at dusk with warm interior lights.',
      }),
    ).toBe(false);
    expect(
      isEditorialReject({
        primary_category: 'landscape',
        description: 'A golden retriever on a park trail.',
      }),
    ).toBe(true);
    for (const description of [
      'Exterior of Riverside Elementary School featuring a Bulldog mascot statue.',
      "A night-time view of a high school football field with the school name 'BULLDOGS' painted in the end zone.",
    ]) {
      expect(isEditorialReject({ primary_category: 'landscape', description })).toBe(false);
    }
  });

  it('drops a map board, keeps a sign that names the place', () => {
    expect(
      isEditorialReject({
        primary_category: 'signage',
        description: 'Informational map sign for Big Creek Greenway located at Union Hill Park.',
      }),
    ).toBe(true);
    expect(
      isEditorialReject({
        primary_category: 'signage',
        description: 'Entrance sign for Union Hill Park beside a trail map.',
      }),
    ).toBe(false);
  });

  it('drops a map whose description opens on a hyphenated word, and a trail board with a map', () => {
    for (const description of [
      "A color-coded site map of the Martin's Landing community, highlighting various residential neighborhoods.",
      'Top-down architectural site plan rendering of a community clubhouse, swimming pool, tennis court.',
      'Information sign with a detailed trail map for Birmingham Park in Milton.',
    ]) {
      expect(isEditorialReject({ primary_category: 'other', description })).toBe(true);
    }
    expect(
      isEditorialReject({
        primary_category: 'signage',
        description: 'A stone entrance sign for Birmingham Park with landscaping.',
      }),
    ).toBe(false);
  });

  it("leaves an agent's own upload alone", () => {
    expect(initialVerdict(photo({ primary_category: 'interior' }, 'agent_upload'))).toEqual({
      ok: true,
    });
  });
});

describe("isNotOwnPlace — the community's own act", () => {
  const storefront = (description: string) =>
    isNotOwnPlace({ primary_category: 'storefront', description });

  it("drops a business's shopfront from a shopping centre's page", () => {
    expect(
      storefront('Exterior entrance to an Allstate insurance office located in a brick building.'),
    ).toBe(true);
    expect(
      storefront(
        'Storefront exterior of a State Farm insurance agency featuring classical columns and brick architecture.',
      ),
    ).toBe(true);
    expect(
      storefront('The front entrance and signage for Bryan White Art located in a brick building.'),
    ).toBe(true);
  });

  it('drops a site map, whatever the category', () => {
    expect(
      isNotOwnPlace({
        primary_category: 'other',
        description: 'A map of Vickery Village, illustrating the layout of buildings.',
      }),
    ).toBe(true);
    expect(
      isNotOwnPlace({
        primary_category: 'other',
        description:
          'A digital plot map/site plan of the Governors Preserve Paxton residential community.',
      }),
    ).toBe(true);
  });

  it("keeps the community's own buildings, which the tagger also files as storefronts", () => {
    expect(
      storefront(
        'Exterior view of the Aberdeen Clubhouse featuring stone architecture, a tower, and manicured landscaping.',
      ),
    ).toBe(false);
    expect(
      storefront(
        'The stone-faced entrance gatehouse of St Marlo Country Club with landscaping and guard booths.',
      ),
    ).toBe(false);
    expect(
      storefront(
        'Exterior view of the Medlock Bridge community amenity building with a large front porch and lawn.',
      ),
    ).toBe(false);
    expect(
      storefront(
        'The entrance to The Lodge at Village Center in Windermere, featuring a wooden pergola over the doorway.',
      ),
    ).toBe(false);
  });

  it('leaves everything that is not a storefront or a plan alone', () => {
    expect(
      isNotOwnPlace({
        primary_category: 'landscape',
        description: 'A pond with two chairs on the bank.',
      }),
    ).toBe(false);
    expect(
      isNotOwnPlace({
        primary_category: 'signage',
        description: 'A stone monument with a map pin logo.',
      }),
    ).toBe(false);
  });
});

describe("a car seat and a child's statue (phase825)", () => {
  const said = (description: string) =>
    isEditorialReject({ primary_category: 'landscape', description });

  it('drops a place seen from a car', () => {
    expect(said('Exterior view of Crabapple Middle School entrance captured from a car.')).toBe(
      true,
    );
    expect(said('A school entrance seen through the windshield, a cone on the road.')).toBe(true);
    expect(said('A parking lot with a car and a tree.')).toBe(false);
  });

  it('drops a statue of a child, not a statue', () => {
    expect(said('A bronze statue of a young boy fishing beside a small pond.')).toBe(true);
    expect(said('A bronze statue of a baseball player in front of a fence.')).toBe(false);
  });
});

describe('showsPeople (phase825)', () => {
  const none = { description: 'A park pond.', tags: ['park'] };
  it('drops people in the midground or foreground', () => {
    expect(showsPeople({ has_visible_people: true, people_prominence: 'foreground' }, none)).toBe(
      true,
    );
    expect(showsPeople({ has_visible_people: true, people_prominence: 'midground' }, none)).toBe(
      true,
    );
  });

  it('keeps a distant figure, except at a playground', () => {
    expect(showsPeople({ has_visible_people: true, people_prominence: 'background' }, none)).toBe(
      false,
    );
    expect(
      showsPeople(
        { has_visible_people: true, people_prominence: 'background' },
        { description: 'A playground with climbing structures and swings.', tags: ['park'] },
      ),
    ).toBe(true);
    expect(
      showsPeople(
        { has_visible_people: false, people_prominence: 'none' },
        { description: 'A playground with climbing structures and swings.', tags: ['playground'] },
      ),
    ).toBe(false);
  });

  it('keeps a photo the Curator has not tagged', () => {
    expect(showsPeople(null, none)).toBe(false);
  });
});
