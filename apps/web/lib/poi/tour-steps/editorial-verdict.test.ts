import { describe, expect, it } from 'vitest';
import { showsAChain } from '../chains';
import {
  EDITORIAL_DROP_REASON,
  NO_PICTURE_DROP_REASON,
  initialVerdict,
  isEditorialReject,
  isNoPicture,
  isNotOwnPlace,
  sameScene,
  showsAnotherBusiness,
  showsPeople,
} from './shots';

const photo = (tags: Record<string, unknown>, source?: string) => ({
  ai_tags: { description: 'x', usable: true, residential_scope: 'none', ...tags },
  width_px: 1920,
  height_px: 1080,
  storage_path: 'poi/x/y.jpg',
  ...(source ? { source } : {}),
});

describe("initialVerdict — a community film's rule (phase1063.19)", () => {
  const life = { life: true };

  it('keeps food and the inside of a business — Old Town Suwanee, taken back by the owner', () => {
    for (const tags of [
      {
        primary_category: 'food',
        description:
          'A plate of fried calamari served with lemon wedges and dipping sauce at an Italian restaurant.',
      },
      {
        primary_category: 'interior',
        description:
          'Produce section inside an H Mart grocery store, featuring bins of fruit and produce displays.',
      },
      {
        primary_category: 'interior',
        description:
          'Wide-angle interior view of the Gwinnett County Public Library Suwanee Branch, showing high vaulted ceilings.',
      },
    ]) {
      expect(initialVerdict(photo(tags), life)).toEqual({ ok: true });
      expect(initialVerdict(photo(tags)).ok).toBe(false);
    }
  });

  it('still drops what is no picture of the place', () => {
    for (const description of [
      "Trader Joe's logo on a black background",
      'Informational map sign for Big Creek Greenway',
      'A French Bulldog standing on the tiled floor of a veterinary clinic',
      'Row of townhomes under construction by Stanley Martin Homes.',
    ]) {
      expect(initialVerdict(photo({ primary_category: 'interior', description }), life)).toEqual({
        ok: false,
        reason: NO_PICTURE_DROP_REASON,
      });
    }
  });

  it('still drops what the tagger calls unusable, and one house', () => {
    expect(initialVerdict(photo({ usable: false }), life)).toEqual({
      ok: false,
      reason: 'tagger-unusable',
    });
    expect(initialVerdict(photo({ residential_scope: 'single_home' }), life).ok).toBe(false);
  });

  it('takes a dog park, or a walker with a dog far off, for the park and not a pet', () => {
    expect(
      isNoPicture({
        description:
          'A paved path leading to a fenced-in dog park area at Settles Bridge Park under a blue sky with clouds.',
      }),
    ).toBe(false);
    expect(
      isNoPicture({
        description:
          'A gravel trail winding through a wooded area in a park with a person walking a dog in the distance.',
      }),
    ).toBe(false);
    expect(isNoPicture({ description: 'A golden retriever sitting in a dog park.' })).toBe(true);
  });

  it('drops a drawing of a place, and keeps a mural and a drawing room (phase1588)', () => {
    for (const description of [
      'Architectural rendering of a modern townhome community courtyard with residents walking and a central lawn.',
      'Street view of a row of brick townhomes under a clear blue sky, likely an architectural rendering.',
      'Architectural survey drawing of the 1957 Telephone Exchange Building in Braselton, GA.',
      'A vintage postcard illustration of the Metropolitan Center in downtown Seattle.',
    ]) {
      expect(isNoPicture({ description })).toBe(true);
    }
    for (const description of [
      "A mural on a building wall in Virginia-Highland, featuring 'Welcome to the VaHi' text and a tree illustration.",
      'Elegant, furnished historical drawing room at the Swan House, featuring mint green walls and a fireplace.',
      'An interior shot of an art class in progress, with canvases and painting supplies.',
    ]) {
      expect(isNoPicture({ description })).toBe(false);
    }
  });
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
      // A bus shelter's movie poster stayed here until phase825 (`AD_IN_FRAME`).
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
    expect(said('A quiet street with a car parked under a tree.')).toBe(false);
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

describe('batch 3 re-plans, phase825: what the contact sheets still showed', () => {
  const said = (description: string) =>
    isEditorialReject({ primary_category: 'landscape', description });

  it('drops a building site, a parking lot and an advert', () => {
    expect(said('Aerial view of the East Forsyth High School campus under construction.')).toBe(
      true,
    );
    expect(said('Row of townhomes under construction by Stanley Martin Homes.')).toBe(true);
    expect(said('Parking lot with painted paw prints leading toward the athletic fields.')).toBe(
      true,
    );
    expect(
      said('Bus stop shelter with a movie poster advertisement at the Mansell Park & Ride.'),
    ).toBe(true);
    expect(said('A wooden boardwalk past a parking area at the trailhead.')).toBe(false);
  });

  it('counts a crowd the Curator filed as background', () => {
    expect(
      showsPeople(
        { has_visible_people: true, people_prominence: 'background' },
        { description: 'Wide-angle view of the Ameris Bank Amphitheatre during an evening event.' },
      ),
    ).toBe(true);
  });

  it('keeps a shop out of the community act', () => {
    expect(
      isNotOwnPlace({
        primary_category: 'street_perspective',
        description:
          'Storefront of Crate & Barrel in an outdoor mixed-use retail and residential area.',
      }),
    ).toBe(true);
    expect(
      isNotOwnPlace({
        primary_category: 'open_space',
        description:
          'Public plaza area within a mixed-use development featuring a large metal sculpture.',
      }),
    ).toBe(true);
  });

  it('knows one lawn from two sources', () => {
    expect(
      sameScene(
        'A wide exterior shot of the IveyBrooke residential community showing a large manicured lawn, landscaping, and apartment/townhome buildings in the background.',
        'A wide, grassy community lawn area with a residential building and a pergola-covered patio in the background.',
        'IveyBrooke',
      ),
    ).toBe(true);
    expect(
      sameScene(
        'A wide exterior shot of the IveyBrooke residential community showing a large manicured lawn, landscaping, and apartment/townhome buildings in the background.',
        'A wide, grassy community lawn area in front of multi-story residential buildings and a pergola at IveyBrooke Community.',
        'IveyBrooke',
      ),
    ).toBe(true);
  });

  it('knows one pergola from two sources', () => {
    expect(
      sameScene(
        'A community amenity area featuring a paved patio with a dark wood pergola, a stone fire pit, and landscaped green space with a wooded backdrop.',
        'A pergola over a paved patio area with a fire pit in a community greenspace.',
        'IveyBrooke',
      ),
    ).toBe(true);
    expect(
      sameScene(
        'Aerial view of a community swimming pool and clubhouse.',
        'Aerial view of community tennis courts surrounded by trees.',
        'Harlow',
      ),
    ).toBe(false);
  });
});

describe('a photo the tagger judged as a picture (phase1066)', () => {
  const judged = { picture_rule: 2 };

  it('is not refused for being food or an interior — in a city, on a tile or on the wall either', () => {
    for (const primary_category of ['food', 'interior']) {
      expect(isEditorialReject({ primary_category, description: 'x' })).toBe(true);
      expect(isEditorialReject({ primary_category, description: 'x', ...judged })).toBe(false);
      expect(initialVerdict(photo({ primary_category, ...judged }))).toEqual({ ok: true });
    }
  });

  it('is not refused for a dog by its word — the tagger has looked', () => {
    const description = 'A dog wading in a creek within Nickajack Park, surrounded by foliage.';
    expect(isNoPicture({ description })).toBe(true);
    expect(isNoPicture({ description, ...judged })).toBe(false);
    expect(
      isNoPicture({
        description: 'Outdoor patio seating area of the Olde Blind Dog Irish Pub.',
        ...judged,
      }),
    ).toBe(false);
  });

  it('is still refused as a logo, a plan or a building site, and when the tagger says so', () => {
    expect(isNoPicture({ description: 'Logo for La Grotta Ristorante Italiano', ...judged })).toBe(
      true,
    );
    expect(initialVerdict(photo({ primary_category: 'food', usable: false, ...judged }))).toEqual({
      ok: false,
      reason: 'tagger-unusable',
    });
  });
});

describe('a chain shown, another business under the name (phase1066)', () => {
  it("finds the chain a centre's photo is of", () => {
    expect(
      showsAChain(
        'Storefront entrance of a Target store at twilight with illuminated signage.',
        'Camp Creek Marketplace',
      ),
    ).toBe('Target');
    expect(
      showsAChain(
        'Storefront of a Publix grocery store at dusk, with illuminated signage.',
        'Cumming 400 Shopping Center',
      ),
    ).toBe('Publix');
    expect(
      showsAChain(
        'Storefronts of Marshalls and Five Below at the Monroe Pavilion',
        'Monroe Pavilion',
      ),
    ).toBe('Marshalls');
  });

  it('leaves a place whose subject is itself, with a chain only nearby', () => {
    expect(
      showsAChain(
        'Exterior view of Ponce City Market brick building with a CVS pharmacy at the base.',
        'Ponce City Market',
      ),
    ).toBeNull();
    expect(
      showsAChain('The famous Big Chicken landmark sign at a KFC restaurant.', 'The big chicken'),
    ).toBeNull();
    expect(
      showsAChain(
        'Exterior view of the Village Shoppes at Gainesville retail strip center at dusk, featuring Starbucks',
        'Village Shoppes at Gainesville',
      ),
    ).toBeNull();
  });

  it('does not take a word for a brand', () => {
    expect(
      showsAChain('Interior view of the Fancy Flea home goods store with furniture.', 'Fancy Flea'),
    ).toBeNull();
    expect(showsAChain('Subway station platform interior at night', 'Five Points')).toBeNull();
    expect(
      showsAChain('Interior counter of Cast Iron Creamery with white subway tiles', 'Cast Iron'),
    ).toBeNull();
  });

  it("finds a neighbour's front under a one-business place", () => {
    expect(
      showsAnotherBusiness(
        'Storefront of Shibam Coffee, a cafe with outdoor seating',
        'Raduni Indian Bangladeshi Cuisine',
        'indian_restaurant',
      ),
    ).toBe(true);
    expect(
      showsAnotherBusiness(
        'Storefront facade of Shibam Coffee shop on a sunny day',
        'Shibam Coffee',
        'coffee_shop',
      ),
    ).toBe(false);
    // A centre or a district shows the businesses in it.
    expect(
      showsAnotherBusiness(
        'Exterior facade of Tin Cup Grill restaurant with patio seating',
        'Arden on Lanier',
        'park',
      ),
    ).toBe(false);
    // "a Mexican restaurant" is a kind, not a name.
    expect(
      showsAnotherBusiness(
        'interior view of a Mexican restaurant with patrons at tables',
        'México Lindo Restaurant',
        'mexican_restaurant',
      ),
    ).toBe(false);
  });
});
