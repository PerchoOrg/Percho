import { runsOnMac } from '@/lib/worker-hub/mac-steps';
import { describe, expect, it } from 'vitest';
import { namesPlace } from './city-commons';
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
