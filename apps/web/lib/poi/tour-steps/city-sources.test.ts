import { runsOnMac } from '@/lib/worker-hub/mac-steps';
import { describe, expect, it } from 'vitest';
import { namesPlace } from './city-commons';
import { figuresOf, passagesAbout, tellsNothing } from './city-facts';
import { officialPage, pageNaming, siteOf } from './city-sites';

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
});

describe('runsOnMac', () => {
  it("leaves a city's fetch steps to the Mac and a community's site ingest to the request", () => {
    for (const step of ['ingest', 'commons', 'listings', 'schools', 'profile', 'script']) {
      expect(runsOnMac('city', step)).toBe(true);
    }
    expect(runsOnMac('community', 'ingest')).toBe(false);
    expect(runsOnMac('community', 'commons')).toBe(false);
    expect(runsOnMac('community', 'listings')).toBe(true);
    expect(runsOnMac('city', 'photos')).toBe(false);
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

describe('figuresOf', () => {
  it('reads a figure beside its ordinal, and keeps a separator', () => {
    expect(figuresOf('the 26th president, born 1858, on 2,325 acres')).toEqual([
      '26',
      '1858',
      '2,325',
    ]);
  });
});

describe('passagesAbout', () => {
  const article =
    'Roswell is a city in Fulton County. Bulloch Hall was built in 1839. It is where Martha Bulloch married Theodore Roosevelt Sr. The city has many parks. Barrington Hall was completed in 1842.';
  it('keeps the sentences naming the place, each with the one after it', () => {
    expect(passagesAbout(article, 'Bulloch Hall')).toBe(
      'Bulloch Hall was built in 1839. It is where Martha Bulloch married Theodore Roosevelt Sr. The city has many parks.',
    );
  });
  it('wants every word of a name made of common words', () => {
    expect(
      passagesAbout(
        'The town grew. The old square is busy. Town Square has a bandstand. It dates from 1905.',
        'Town Square',
      ),
    ).toBe('Town Square has a bandstand. It dates from 1905.');
  });
  it('is empty when the text never names the place', () => {
    expect(passagesAbout(article, 'Azalea Park')).toBe('');
  });
});

describe('tellsNothing', () => {
  it('refuses hours, admission, the operator, and "is a school in"', () => {
    for (const fact of [
      'Old Mill Park along Vickery Creek is open from sunrise to sunset every day of the year with free admission.',
      'The East Roswell Branch is operated by the Atlanta-Fulton Public Library System.',
      'Mountain Park Elementary is an elementary school located in Roswell, Georgia.',
      'Crabapple Middle School is a Fulton County public school located in Roswell, Georgia.',
    ]) {
      expect(tellsNothing(fact), fact).toBe(true);
    }
  });
  it('keeps a fact with something in it', () => {
    for (const fact of [
      'Bulloch Hall is where Martha Bulloch married Theodore Roosevelt Sr., father of the 26th U.S. president.',
      'Completed in 1842 for Barrington King, Barrington Hall features one of the oldest public gardens in the Atlanta area.',
      'The park spans 107 acres with three loop trails, a fishing pond and an off-leash dog park.',
      'Azalea Park at 203 Azalea Drive offers a canoe and kayak launch, river access and fishing.',
      'Opened on Scott Road in 1997, Centennial High School was named after the 1996 Olympic Games in Atlanta.',
    ]) {
      expect(tellsNothing(fact), fact).toBe(false);
    }
  });
});
