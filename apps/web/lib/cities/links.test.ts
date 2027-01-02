import { describe, expect, it } from 'vitest';
import { cityForecast } from './forecasts';
import {
  areaViolentCrime,
  articleLinks,
  cityCrime,
  cityEveryday,
  cityHazards,
  cityLinks,
  citySchools,
  cityViolentCrime,
  crimeLevel,
  schoolSite,
} from './links';
import { missingTools } from './page-check';

describe('cityLinks', () => {
  const links = cityLinks({
    name: 'Johns Creek',
    county: 'Fulton',
    lat: 34.06,
    lng: -84.17,
    website: 'https://johnscreekga.gov',
  });
  const at = (label: string) => links.find((l) => l.label === label)?.url;

  it('puts every link under a heading', () => {
    expect([...new Set(links.map((l) => l.group))]).toEqual([
      'City',
      'Homes',
      'Schools',
      'Safety',
      'Community',
    ]);
  });

  it("addresses each site to the city, by its own name or Redfin's id", () => {
    // "City of Johns Creek" is past the pill's 18 characters.
    expect(at('Johns Creek')).toBe('https://johnscreekga.gov');
    expect(at('Fulton County')).toBe('https://www.fultoncountyga.gov/');
    expect(at('Wikipedia')).toBe('https://en.wikipedia.org/wiki/Johns_Creek%2C_Georgia');
    expect(at('Redfin')).toBe('https://www.redfin.com/city/33537/GA/Johns-Creek');
    expect(at('Trulia')).toBe('https://www.trulia.com/GA/Johns_Creek/');
    expect(at('Homes.com')).toBe('https://www.homes.com/johns-creek-ga/');
    expect(at('Homes on Zillow')).toBe('https://www.zillow.com/homes/Johns-Creek-GA_rb/');
    expect(at('School district')).toBe('https://www.fultonschools.org/');
  });

  it('links crime out to the agencies’ map, and opens FEMA’s on the city', () => {
    expect(at('Crime map')).toBe('https://communitycrimemap.com/?address=Johns%20Creek%2C%20GA');
    expect(at('FEMA flood map')).toContain('center=-84.17,34.06&level=13');
  });

  it('addresses a city outside Georgia to its own state (phase1454)', () => {
    const bothell = cityLinks({
      name: 'Bothell',
      state: 'WA',
      county: 'King',
      lat: 47.76,
      lng: -122.21,
      website: 'https://www.bothellwa.gov/',
    });
    const url = (label: string) => bothell.find((l) => l.label === label)?.url;
    expect(missingTools(bothell)).toEqual([]);
    expect(url('Wikipedia')).toBe('https://en.wikipedia.org/wiki/Bothell%2C_Washington');
    expect(url('Redfin')).toBe('https://www.redfin.com/city/29439/WA/Bothell');
    expect(url('GreatSchools')).toBe('https://www.greatschools.org/washington/bothell/');
    expect(url('School district')).toBe('https://www.nsd.org/');
    expect(bothell.map((l) => l.url).join(' ')).not.toMatch(/georgia|[-/]ga\b|\bGA\b/i);
    // Georgia's Jackson County is not another state's.
    const other = cityLinks({
      name: 'Jackson',
      state: 'WY',
      county: 'Jackson',
      lat: null,
      lng: null,
      website: null,
    });
    expect(other.some((l) => l.label === 'Property records')).toBe(false);
  });

  it.each([
    ['Edmonds', 'Snohomish', 'https://www.edmonds.wednet.edu/'],
    ['Lynnwood', 'Snohomish', 'https://www.edmonds.wednet.edu/'],
    ['Mercer Island', 'King', 'https://www.mercerislandschools.org/'],
    ['Renton', 'King', 'https://www.rentonschools.us/'],
    ['Shoreline', 'King', 'https://www.shorelineschools.org/'],
    ['Woodinville', 'King', 'https://www.nsd.org/'],
  ])('has every tool for %s, WA (phase1464)', (name, county, district) => {
    const found = cityLinks({
      name,
      state: 'WA',
      county,
      lat: 47.7,
      lng: -122.3,
      website: 'https://x.gov/',
    });
    expect(missingTools(found)).toEqual([]);
    expect(found.find((l) => l.label === 'School district')?.url).toBe(district);
  });

  it('leaves out what it has no verified page for', () => {
    const bare = cityLinks({ name: 'Nowhere', county: null, lat: null, lng: null, website: null });
    expect(bare.map((l) => l.label)).toEqual([
      'Wikipedia',
      'Google Maps',
      'Homes on Zillow',
      'GreatSchools',
      'Crime map',
      'FEMA Risk Index',
      'Nextdoor',
      'Reddit',
      'YouTube',
    ]);
  });

  it("leads Schools with GreatSchools and Community with Nextdoor, as a community's Tools do", () => {
    expect(at('GreatSchools')).toBe('https://www.greatschools.org/georgia/johns-creek/');
    expect(at('Nextdoor')).toBe('https://nextdoor.com/city/johns-creek--ga/');
    const labels = links.map((l) => l.label);
    expect(labels.indexOf('GreatSchools')).toBeLessThan(labels.indexOf('School district'));
    expect(labels.indexOf('Nextdoor')).toBeLessThan(labels.indexOf('Niche reviews'));
  });

  it("gives Atlanta its own district and Redfin's page, not Fulton's district", () => {
    const atlanta = cityLinks({
      name: 'Atlanta',
      county: 'Fulton',
      lat: 33.7484,
      lng: -84.3903,
      website: 'https://www.atlantaga.gov',
    });
    const url = (label: string) => atlanta.find((l) => l.label === label)?.url;
    expect(url('School district')).toBe('https://www.atlantapublicschools.us/');
    expect(url('Redfin')).toBe('https://www.redfin.com/city/30756/GA/Atlanta');
    expect(url('Trulia')).toBe('https://www.trulia.com/GA/Atlanta/');
    expect(url('Homes.com')).toBe('https://www.homes.com/atlanta-ga/');
  });

  // phase1485: Oakwood's film was rendered and kept off show, its Tools three
  // links short; so were the other twenty of the KW list's cities.
  it.each([
    ['Austell', 'Cobb'],
    ['Berkeley Lake', 'Gwinnett'],
    ['Bethlehem', 'Barrow'],
    ['Carrollton', 'Carroll'],
    ['Cedartown', 'Polk'],
    ['Clarkston', 'DeKalb'],
    ['Cleveland', 'White'],
    ['Dunwoody', 'DeKalb'],
    ['Forsyth', 'Monroe'],
    ['Hampton', 'Henry'],
    ['Hiram', 'Paulding'],
    ['Holly Springs', 'Cherokee'],
    ['Jonesboro', 'Clayton'],
    ['Macon', 'Bibb'],
    ['Newnan', 'Coweta'],
    ['Oakwood', 'Hall'],
    ['Pendergrass', 'Jackson'],
    ['Riverdale', 'Clayton'],
    ['Senoia', 'Coweta'],
    ['Union City', 'Fulton'],
    ['Warner Robins', 'Houston'],
  ])("has every one of %s's Tools", (name, county) => {
    const links = cityLinks({ name, county, lat: 33.7, lng: -84.4, website: null });
    expect(missingTools(links)).toEqual([]);
  });

  it("gives Carrollton its own district, not Carroll County's", () => {
    const links = cityLinks({
      name: 'Carrollton',
      county: 'Carroll',
      lat: 33.58,
      lng: -85.08,
      website: null,
    });
    expect(links.find((l) => l.label === 'School district')?.url).toBe(
      'https://www.carrolltoncityschools.net/',
    );
  });

  // phase1499: a city nobody has filmed near. Its pages are looked up.
  it('has every tool of a city the tables have no row for, from what was looked up', () => {
    const milltown = {
      name: 'Milltown',
      county: 'Mill',
      lat: 33.7,
      lng: -84.4,
      website: null,
    };
    expect(missingTools(cityLinks(milltown))).toEqual([
      'Redfin',
      'Trulia',
      'Homes.com',
      'Property records',
      'School district',
    ]);
    const city = {
      redfin: 'https://www.redfin.com/city/777/GA/Milltown',
      site: 'https://milltownga.gov/',
      district: null,
    };
    const county = {
      site: 'https://mill.gov/',
      assessor: 'https://mill.gov/tax',
      district: 'https://mill.k12.ga.us/',
    };
    const url = (links: ReturnType<typeof cityLinks>, label: string) =>
      links.find((l) => l.label === label)?.url;
    const found = cityLinks(milltown, { city, county });
    expect(missingTools(found)).toEqual([]);
    expect(url(found, 'City of Milltown')).toBe('https://milltownga.gov/');
    expect(url(found, 'Mill County')).toBe('https://mill.gov/');
    expect(url(found, 'School district')).toBe('https://mill.k12.ga.us/');
    // A city that runs its own schools; and a county with no page of its own to give.
    const own = { ...city, district: 'https://milltown.k12.ga.us/' };
    expect(url(cityLinks(milltown, { city: own, county }), 'School district')).toBe(
      'https://milltown.k12.ga.us/',
    );
    const bare = { site: null, assessor: null, district: null };
    expect(missingTools(cityLinks(milltown, { city: own, county: bare }))).toEqual([
      'Property records',
    ]);
  });

  it("keeps the tables' page where they have one, whatever was looked up", () => {
    const links = cityLinks(
      { name: 'Roswell', county: 'Fulton', lat: 34, lng: -84.3, website: null },
      {
        city: { redfin: 'https://www.redfin.com/city/1/GA/Roswell', site: null, district: null },
        county: { site: 'https://x.gov/', assessor: 'https://x.gov/a', district: null },
      },
    );
    const url = (label: string) => links.find((l) => l.label === label)?.url;
    expect(url('Redfin')).toBe('https://www.redfin.com/city/17232/GA/Roswell');
    expect(url('Property records')).toBe('https://fultonassessor.org/');
  });

  it("gives Woodstock Redfin's page and the homes sites with it", () => {
    const woodstock = cityLinks({
      name: 'Woodstock',
      county: 'Cherokee',
      lat: 34.088,
      lng: -84.4808,
      website: null,
    });
    const url = (label: string) => woodstock.find((l) => l.label === label)?.url;
    expect(url('Redfin')).toBe('https://www.redfin.com/city/20749/GA/Woodstock');
    expect(url('Trulia')).toBe('https://www.trulia.com/GA/Woodstock/');
    expect(url('Homes.com')).toBe('https://www.homes.com/woodstock-ga/');
  });

  it('links what residents wrote on Niche, by city and county', () => {
    expect(at('Niche reviews')).toBe('https://www.niche.com/places-to-live/johns-creek-fulton-ga/');
  });
});

describe('articleLinks', () => {
  const src = (name: string, url?: string) => ({ name, ...(url ? { url } : {}) });
  it('takes the pieces the profile cites, and no figures, official pages or school rankings', () => {
    const links = articleLinks({
      rankings: [
        {
          rank: '#1',
          scope: '',
          title: 'Best Places to Live',
          detail: '',
          source: src('Fortune', 'https://fortune.com/a'),
        },
        {
          rank: '#6',
          scope: '',
          title: 'Daves Creek Elementary School',
          detail: '',
          source: src('U.S. News', 'https://usnews.com/b'),
        },
      ],
      education: {
        schools: [
          { level: 'elementary', name: 'Daves Creek Elementary', detail: '', source: src('x') },
        ],
        measure: '',
        rows: [],
        note: '',
      },
      sources: [
        src('Wikipedia — Cumming, Georgia', 'https://en.wikipedia.org/wiki/Cumming'),
        src('U.S. Census Bureau ACS — Cumming', 'https://census.gov/x'),
        src('AJC — Inside the Alpha Loop', 'https://ajc.com/c'),
        src('Forsyth County News — Overlook groundbreaking', 'http://insecure.example/d'),
        src('Fortune — Best Places to Live for Families 2024', 'https://fortune.com/a'),
        src('Drive times: Google Routes'),
      ],
    });
    expect(links).toEqual([
      { group: 'Articles', label: 'Fortune: Best Places to Live', url: 'https://fortune.com/a' },
      { group: 'Articles', label: 'AJC — Inside the Alpha Loop', url: 'https://ajc.com/c' },
    ]);
  });
});

describe('citySchools', () => {
  it('lists a city’s schools best first within each level', () => {
    const list = citySchools('cumming-ga') ?? [];
    expect(list.length).toBeGreaterThan(10);
    const elementary = list.filter((s) => s.level === 'elementary').map((s) => s.share);
    expect(elementary).toEqual([...elementary].sort((a, b) => a - b));
    expect(list.every((s) => s.share >= 1 && s.share <= 100)).toBe(true);
    expect(citySchools('nowhere-ga')).toBeUndefined();
  });
});

describe('cityHazards', () => {
  const RATINGS = [
    'Very Low',
    'Relatively Low',
    'Relatively Moderate',
    'Relatively High',
    'Very High',
  ];

  it('rates the composite and each hazard in FEMA’s words, highest first, and nothing about crime', () => {
    const h = cityHazards('duluth-ga');
    expect(RATINGS).toContain(h?.overall);
    const rows = h?.rows ?? [];
    expect(rows.map((r) => r.label)).toContain('Flood');
    const levels = rows.map((r) => RATINGS.indexOf(r.rating));
    expect(levels.every((l) => l >= 0)).toBe(true);
    expect(levels).toEqual([...levels].sort((a, b) => b - a));
    expect(h?.tracts).toBeGreaterThan(5);
    expect(JSON.stringify(h)).not.toMatch(/crime|police/i);
    expect(cityHazards('nowhere-ga')).toBeUndefined();
  });
});

describe('cityCrime', () => {
  it('puts a rate into words against the state’s', () => {
    expect(crimeLevel(40, 305)).toBe('Well below');
    expect(crimeLevel(152, 305)).toBe('Well below');
    expect(crimeLevel(173, 305)).toBe('Below');
    expect(crimeLevel(300, 305)).toBe('Near');
    expect(crimeLevel(335, 305)).toBe('Near');
    expect(crimeLevel(400, 305)).toBe('Above');
    expect(crimeLevel(460, 305)).toBe('Well above');
  });

  it('sends words, a year and a source — never a count or a rate', () => {
    const crime = cityCrime('duluth-ga');
    expect(crime?.against).toBe('Georgia');
    expect(crime?.agency).toBe('Duluth Police Department');
    expect(crime?.source.url).toMatch(/^https:\/\//);
    // The year is the only number on the wire.
    expect(JSON.stringify({ ...crime, year: 0 })).not.toMatch(/[1-9]/);
  });

  it('says nothing for a city with no police department of its own', () => {
    expect(cityCrime('sugar-hill-ga')).toBeUndefined();
    expect(cityCrime('buford-ga')).toBeUndefined();
    expect(cityCrime('nowhere-ga')).toBeUndefined();
  });

  it('keeps the word for the four cities that had it, and sends none for a city added since', () => {
    expect(cityCrime('suwanee-ga')?.violent).toBe('Well below');
    // Atlanta's figure is over the state's: the app before phase1398 is never sent "Above".
    expect(cityViolentCrime('atlanta-ga')).toBeDefined();
    expect(cityCrime('atlanta-ga')).toBeUndefined();
  });
});

describe('cityViolentCrime', () => {
  it('sends the figure with the state’s and the country’s beside it, the year and who reported it', () => {
    expect(cityViolentCrime('duluth-ga')).toEqual({
      rate: 167,
      stateRate: 297,
      usRate: 328,
      against: 'Georgia',
      year: 2025,
      agency: 'Duluth Police Department',
      source: { name: 'FBI Crime Data Explorer', url: 'https://cde.ucr.cjis.gov/' },
    });
  });

  it('says nothing for a city with no department of its own, or under 10,000 residents', () => {
    expect(cityViolentCrime('sugar-hill-ga')).toBeUndefined();
    expect(cityViolentCrime('lithonia-ga')).toBeUndefined();
    expect(cityViolentCrime('nowhere-ga')).toBeUndefined();
  });
});

describe('areaViolentCrime', () => {
  const north = ['alpharetta-ga', 'milton-ga', 'johns-creek-ga', 'roswell-ga', 'duluth-ga'];

  it('sends the cities’ rates, lowest first, and no city’s name', () => {
    expect(areaViolentCrime([...north, 'cumming-ga'])).toEqual({
      year: 2025,
      rates: [34, 40, 111, 167, 219],
      cities: 6,
      against: 'Georgia',
      stateRate: 297,
      usRate: 328,
    });
  });

  it('says nothing for a handful, and keeps two states’ cities apart', () => {
    expect(areaViolentCrime(north.slice(1))).toBeUndefined();
    expect(areaViolentCrime([])).toBeUndefined();
    expect(areaViolentCrime([...north, 'seattle-wa'])?.rates).toHaveLength(5);
  });
});

describe('cityEveryday', () => {
  it('lists everyday places by kind, nearest first, groceries leading and the hospital last', () => {
    const kinds = cityEveryday('duluth-ga') ?? [];
    expect(kinds[0]?.kind).toBe('Groceries');
    expect(kinds[kinds.length - 1]?.kind).toBe('Hospital');
    for (const k of kinds) {
      expect(k.places.length).toBeGreaterThan(0);
      expect(k.places.length).toBeLessThanOrEqual(5);
      const miles = k.places.map((p) => p.miles);
      expect(miles).toEqual([...miles].sort((a, b) => a - b));
      expect(new Set(k.places.map((p) => p.name)).size).toBe(k.places.length);
    }
    expect(cityEveryday('nowhere-ga')).toBeUndefined();
  });

  it("gives a hospital's and a library's name in the length the phone draws", () => {
    const named = (kind: string, name: string) =>
      cityEveryday('nowhere-ga', {
        places: { everyday: [{ kind, places: [{ name, miles: 1 }] }], schoolSites: {} },
      })?.[0]?.places[0]?.name;
    expect(named('Hospital', 'WellStar Spalding Regional Hospital')).toBe(
      'WellStar Spalding Regional',
    );
    expect(named('Hospital', 'Northeast Georgia Medical Center Barrow')).toBe(
      'Northeast Georgia Barrow',
    );
    expect(named('Hospital', 'Tanner Medical Center/Villa Rica')).toBe('Tanner/Villa Rica');
    expect(named('Library', 'Griffin-Spalding County Library')).toBe('Griffin-Spalding County');
    expect(named('Library', 'Gwinnett County Public Library Norcross Branch')).toBe(
      'Norcross Branch',
    );
    expect(named('Library', 'Ocee Branch - Fulton County Library')).toBe('Ocee Branch');
    expect(named('Hospital', 'Kaiser Permanente Medical Center')).toBeUndefined();
    // Short enough as it is, or of another kind: as it stands.
    expect(named('Hospital', 'Emory Decatur Hospital')).toBe('Emory Decatur Hospital');
    expect(named('Park', 'Rockmart Veterans Memorial Park')).toBe(
      'Rockmart Veterans Memorial Park',
    );
  });
});

describe('schoolSite', () => {
  it('finds a school by its name with or without "School"', () => {
    const site = schoolSite('duluth-ga', 'Peachtree Ridge High');
    expect(site).toMatch(/^https:\/\//);
    expect(schoolSite('duluth-ga', 'Peachtree Ridge High School')).toBe(site);
    expect(schoolSite('duluth-ga', 'No Such Academy')).toBeUndefined();
  });
});

describe('cityForecast', () => {
  it("gives the county's published 2050 forecast, named as the county's", () => {
    expect(cityForecast('Forsyth')).toMatchObject({
      area: 'Forsyth County',
      year: 2050,
      value: 450124,
      baseValue: 251283,
      takeaway: '+79% from 2020',
    });
    expect(cityForecast('Gwinnett')?.takeaway).toBe('+25% from 2020');
    expect(cityForecast('Fulton')?.takeaway).toBe('+24% from 2020');
    expect(cityForecast('Hall')).toBeUndefined();
    expect(cityForecast(null)).toBeUndefined();
  });
});
