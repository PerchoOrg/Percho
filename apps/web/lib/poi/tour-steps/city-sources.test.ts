import { runsOnMac } from '@/lib/worker-hub/mac-steps';
import { describe, expect, it } from 'vitest';
import { isPageOf, namesPlace } from './city-commons';
import { officialPage, pageNaming, placesOwn, siteOf } from './city-sites';

describe('officialPage', () => {
  const official = new Set(['roswellgov.com', 'visitroswellga.com']);
  it("reads the city's and the visitors' site, on any subdomain", () => {
    expect(siteOf('https://www.roswellgov.com/parks/azalea')).toBe('roswellgov.com');
    expect(officialPage('https://www.roswellgov.com/parks/azalea', official)).toBe(true);
    expect(officialPage('https://events.visitroswellga.com/x', official)).toBe(true);
  });
  it('reads a .gov page, and no business or venue site', () => {
    expect(officialPage('https://www.nps.gov/chat/vickery-creek.htm', official)).toBe(true);
    expect(officialPage('https://www.chattnaturecenter.org/visit', official)).toBe(false);
    expect(officialPage('https://roswelljunction.com', official)).toBe(false);
    expect(officialPage(undefined, official)).toBe(false);
    expect(officialPage('not a url', official)).toBe(false);
  });
});

describe('namesPlace', () => {
  it("takes a file whose title carries the place's distinctive words", () => {
    expect(namesPlace('File:Bulloch Hall, Roswell GA.jpg', 'Bulloch Hall', 'Roswell')).toBe(true);
    expect(namesPlace('File:Barrington Hall front.jpg', 'Bulloch Hall', 'Roswell')).toBe(false);
  });
  it('wants the city beside a name made of common words', () => {
    expect(namesPlace('File:Roswell Town Square bandstand.jpg', 'Town Square', 'Roswell')).toBe(
      true,
    );
    expect(namesPlace('File:Town Square, Marietta.jpg', 'Town Square', 'Roswell')).toBe(false);
    expect(namesPlace('File:Roswell City Hall.jpg', 'Roswell City Hall', 'Roswell')).toBe(true);
  });
  it('wants those common words together, not anywhere in the title (phase1518)', () => {
    const wrong: Array<[string, string, string]> = [
      ['File:New Georgia Public Library, Dallas.jpg', 'Dallas Public Library', 'Dallas'],
      ['File:Bay Creek Park field, Grayson.jpg', 'Grayson Park', 'Grayson'],
      [
        'File:Catalogue of Monroe Female College and high school, Area 1876.jpg',
        'Monroe Area High School',
        'Monroe',
      ],
    ];
    for (const [title, place, city] of wrong) expect(namesPlace(title, place, city)).toBe(false);
    expect(namesPlace('File:Grayson Park pavilion.jpg', 'Grayson Park', 'Grayson')).toBe(true);
    expect(
      namesPlace('File:Woodstock Library, Georgia.jpg', 'Woodstock Public Library', 'Woodstock'),
    ).toBe(true);
  });
});

describe('namesPlace, another place of the same kind (phase1572)', () => {
  it('refuses the school, the library or the hall whose own name stands before the common words', () => {
    const wrong: Array<[string, string, string]> = [
      [
        'File:Centennial High School (Roswell, Georgia), May 2017.jpg',
        'Roswell High School',
        'Roswell',
      ],
      [
        'File:Blessed Trinity Catholic High School, Roswell GA.jpg',
        'Roswell High School',
        'Roswell',
      ],
      ['File:Cambridge High School, Milton, GA March 2017.jpg', 'Milton High School', 'Alpharetta'],
      [
        'File:Rosenwald School Community Center, Acworth GA.jpg',
        'Acworth Community Center',
        'Acworth',
      ],
      ['File:Barrow County Courthouse, Winder GA.jpg', 'Barrow County Museum', 'Winder'],
      [
        'File:The Ridge Ferry exhibit panel at the Chieftains Museum, Rome, Georgia.jpg',
        'Ridge Ferry Park',
        'Rome',
      ],
      [
        'File:Legacy Plaza at the Aviation History and Technology Center, Marietta GA.jpg',
        'Marietta History Center',
        'Marietta',
      ],
    ];
    for (const [title, place, city] of wrong) {
      expect(namesPlace(title, place, city), title).toBe(false);
    }
  });

  it('keeps the place under its short name, its older one and with words around it', () => {
    const right: Array<[string, string, string]> = [
      ['File:Apalachee HS.jpg', 'Apalachee High School', 'Winder'],
      ['File:Milton High School (Milton GA) 02.JPG', 'Milton High School', 'Alpharetta'],
      ['File:Old Roswell High School.jpg', 'Roswell High School', 'Roswell'],
      ['File:Grady Hospital, Atlanta, GA.jpg', 'Grady Memorial Hospital', 'Atlanta'],
      ['File:Murphey Candler Lake 2024.jpg', 'Murphey Candler Park', 'Brookhaven'],
      ['File:Big Creek Greenway Mile 3.0, Alpharetta GA.jpg', 'Big Creek Greenway', 'Alpharetta'],
      ['File:Snellville City Hall and Senior Center.jpg', 'Snellville City Hall', 'Snellville'],
      [
        'File:Frankie Arnold Stage and Courtyard.jpg',
        'Frankie Arnold Stage & Courtyard',
        'Fairburn',
      ],
    ];
    for (const [title, place, city] of right) {
      expect(namesPlace(title, place, city), title).toBe(true);
    }
    const hall = 'File:Milton, Georgia City Hall, March 2017.jpg';
    expect(namesPlace(hall, 'Milton City Hall', 'Milton', 'Georgia')).toBe(true);
  });
});

describe('isPageOf', () => {
  it("takes the site's own name for a place, and an ordinal either way", () => {
    expect(isPageOf('/depot-park Depot Park', 'Depot Park History Center', 'Acworth')).toBe(true);
    expect(
      isPageOf('/directory/third-street-park/ Third Street Park', '3rd street park', 'Macon'),
    ).toBe(true);
  });
  it('is not a page about another place, nor the front page', () => {
    expect(isPageOf('/ R3 Master Plan | Union City, GA', 'Ronald Bridges Park', 'Union City')).toBe(
      false,
    );
    expect(isPageOf('/ Lilburn, GA - Official Website', 'Lilburn City Park', 'Lilburn')).toBe(
      false,
    );
    expect(isPageOf('/577/Parks-and-Facilities', 'Greenville Street Park', 'Newnan')).toBe(false);
  });
});

describe('placesOwn (phase1518)', () => {
  const picture = (name: string) => ({ url: `https://city.gov/uploads/${name}` });
  const page = (path: string, place: string, heading: string, ...names: string[]) => ({
    page: `https://city.gov${path}`,
    place,
    heading,
    images: names.map(picture),
  });
  const own = (its: ReturnType<typeof page>, ...others: Array<ReturnType<typeof page>>) =>
    placesOwn(its, [its, ...others], 'Macon').map((i) => i.url.split('/').pop());

  const hay = page('/hay-house', 'Hay House', 'Hay House', 'IMG_1.jpg', 'banner.jpg');

  it("leaves out what also stands on another place's page or on the front page", () => {
    const park = page('/amerson', 'Amerson River Park', 'Amerson River Park', 'banner-800x600.jpg');
    const front = page('', 'Macon', 'Visit Macon', 'banner.jpg');
    expect(own(hay, park)).toEqual(['IMG_1.jpg']);
    expect(own(hay, front)).toEqual(['IMG_1.jpg']);
  });

  it('keeps what stands on another page of its own, and a picture named after it', () => {
    const again = page('/visit/hay-house', 'Hay House', 'Hay House', 'IMG_1.jpg');
    const depot = page('/depot', 'Train Depot', 'Train Depot', 'Hay%20House-2.jpg');
    const named = page('/hay-house', 'Hay House', 'Hay House', 'Hay%20House-2.jpg');
    expect(own(hay, again)).toEqual(['IMG_1.jpg', 'banner.jpg']);
    expect(own(named, depot)).toEqual(['Hay%20House-2.jpg']);
  });

  it('takes from a page that never names the place only the pictures that do', () => {
    const front = page('/', 'Ronald Bridges Park', 'R3 Master Plan', 'Gateway-Park-11.jpg');
    expect(own(front)).toEqual([]);
    const both = page('/', 'Gateway Park', 'R3 Master Plan', 'Gateway-Park-11.jpg', 'IMG_9.jpg');
    expect(own(both)).toEqual(['Gateway-Park-11.jpg']);
    const joined = page('/', 'Gateway Park', 'R3 Master Plan', 'GatewayPark.Chairs.002.jpg');
    expect(own(joined)).toEqual(['GatewayPark.Chairs.002.jpg']);
  });

  it("does not hold a place's own front page against it", () => {
    const its = page('/', 'Hay House', 'Hay House', 'IMG_1.jpg');
    const front = { ...page('', 'Macon', '', 'IMG_1.jpg'), page: 'https://www.city.gov' };
    expect(own(its, front)).toEqual(['IMG_1.jpg']);
  });
});

describe('runsOnMac', () => {
  it("leaves a city's fetch steps to the Mac and a community's site ingest to the request", () => {
    for (const step of ['ingest', 'commons', 'listings', 'schools', 'profile', 'script']) {
      expect(runsOnMac('city', step)).toBe(true);
    }
    expect(runsOnMac('community', 'ingest')).toBe(false);
    expect(runsOnMac('community', 'commons')).toBe(false);
    expect(runsOnMac('community', 'listings')).toBe(true);
    // A city's Place Photos and Tag & Dedupe chips end on the Mac (phase886).
    expect(runsOnMac('city', 'photos')).toBe(true);
    expect(runsOnMac('city', 'tag')).toBe(true);
    expect(runsOnMac('community', 'photos')).toBe(false);
  });
});

describe('pageNaming', () => {
  const links = [
    'https://www.visitroswellga.com/things-to-do/history-tours',
    'https://www.visitroswellga.com/listing/bulloch-hall/3096/',
    'https://www.visitroswellga.com/listing/bulloch-hall/3096/photos/gallery',
    'https://www.visitroswellga.com/listing/cultural-arts-center/12/',
    'https://www.visitroswellga.com/calendar/bulloch-hall-meeting',
  ];
  it("finds the page whose address carries the place's name, the shortest one", () => {
    expect(pageNaming('Bulloch Hall', 'Roswell', links)).toBe(
      'https://www.visitroswellga.com/listing/bulloch-hall/3096/',
    );
  });
  it("looks for the name without the city's in front", () => {
    expect(pageNaming('Roswell Cultural Arts Center', 'Roswell', links)).toBe(
      'https://www.visitroswellga.com/listing/cultural-arts-center/12/',
    );
  });
  it('finds nothing for a place no address names, or a one-word name', () => {
    expect(pageNaming('Azalea Park', 'Roswell', links)).toBeNull();
    expect(pageNaming('Roswell Museum', 'Roswell', ['https://x.com/museum'])).toBeNull();
  });
});
