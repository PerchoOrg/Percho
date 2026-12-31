import { describe, expect, it } from 'vitest';
import {
  commonsLicenceOk,
  commonsSearchUrl,
  isOfCity,
  isOfPlace,
  namesOtherTown,
  parseCommonsPages,
} from './commons';

describe('commonsLicenceOk', () => {
  it('accepts public domain, CC0 and CC BY', () => {
    for (const l of [
      'CC0',
      'Public domain',
      'CC BY 4.0',
      'CC BY 3.0',
      'CC BY 2.0',
      'CC BY 3.0 us',
    ]) {
      expect(commonsLicenceOk(l), l).toBe(true);
    }
  });

  it('refuses share-alike — a film is a derivative work', () => {
    for (const l of ['CC BY-SA 4.0', 'CC BY-SA 3.0', 'CC-BY-SA-2.5']) {
      expect(commonsLicenceOk(l), l).toBe(false);
    }
  });

  it('refuses non-commercial, no-derivatives, and anything it does not know', () => {
    for (const l of ['CC BY-NC 2.0', 'CC BY-ND 4.0', 'GFDL', 'Copyrighted free use', '', null]) {
      expect(commonsLicenceOk(l), String(l)).toBe(false);
    }
  });
});

describe('isOfCity (phase1485)', () => {
  const loganville = { name: 'Loganville', state: 'Georgia', code: 'GA', lat: 33.839, lng: -83.9 };
  const file = (title: string, about = '', at: { lat: number; lng: number } | null = null) => ({
    title,
    about,
    at,
  });

  it('refuses the town of the same name in another state, by where it was taken', () => {
    const wisconsin = file('File:Loganville.jpg', 'Georgia', { lat: 43.44, lng: -90.03 });
    expect(isOfCity(wisconsin, loganville)).toBe(false);
    const here = file('File:Loganville.jpg', '', { lat: 33.84, lng: -83.9 });
    expect(isOfCity(here, loganville)).toBe(true);
  });

  it("without coordinates, takes a file its page puts in the city's state", () => {
    const of = (title: string, about = '') => isOfCity(file(title, about), loganville);
    expect(
      of('File:Jonesboro High School.jpg', 'Public high schools in Georgia (U.S. state)'),
    ).toBe(true);
    expect(of('File:Main Street, Loganville GA.jpg')).toBe(true);
    expect(of('File:Henry County Tennessee Courthouse 24nov05.jpg', 'CC-Zero')).toBe(false);
    expect(of('File:Heritage High School Elevation.JPG', 'Leesburg, Virginia')).toBe(false);
    expect(of("File:Sant'Angelo bridge, dusk, Rome, Italy.jpg", 'Tiber in Rome')).toBe(false);
    expect(of('File:Main Street.jpg', 'Self-published work')).toBe(false);
  });
});

describe('a file of another place (phase1572)', () => {
  const georgia = { state: 'Georgia', code: 'GA' };
  const stockbridge = { ...georgia, name: 'Stockbridge', lat: 33.5443, lng: -84.2338 };
  const marietta = { ...georgia, name: 'Marietta', lat: 33.9526, lng: -84.5499 };
  const file = (title: string, at: { lat: number; lng: number } | null = null) => ({
    title,
    about: 'High schools in Georgia (U.S. state)',
    at,
  });

  it('reads the town a title puts its picture in', () => {
    const other = (title: string, name: string, known = '') =>
      namesOtherTown(title, { ...georgia, name, lat: null, lng: null }, known);
    expect(other('File:Dahlonega Highway, Cumming GA.jpg', 'Dahlonega')).toBe(true);
    expect(other('File:Marietta Street, Powder Springs, Georgia.JPG', 'Marietta')).toBe(true);
    expect(other('File:Dahlonega Mine Train - Six Flags Over Georgia.jpg', 'Dahlonega')).toBe(true);
    // Its own town, a county, a lake, a drawing's shelf mark, no state at all.
    for (const [title, name] of [
      ['File:Canton Theatre, Georgia.JPG', 'Canton'],
      ['File:Western Gwinnett Bikeway along Georgia State Route 141, Duluth, GA.jpg', 'Duluth'],
      ['File:Construction in Milton, GA March 2017.jpg', 'Milton'],
      ['File:Cochran Log House, Hoschton, Jackson County, GA HABS GA,7- ,1-.png', 'Hoschton'],
      ['File:Buford Dam, Lake Lanier, GA.jpg', 'Buford'],
      ['File:Jackson Street Bridge, Atlanta.jpg', 'Sugar Hill'],
    ] as const) {
      expect(other(title, name), title).toBe(false);
    }
    // The town its own address has.
    expect(other('File:Paul Duke STEM High School, Norcross GA.jpg', 'Peachtree Corners')).toBe(
      true,
    );
    expect(
      other(
        'File:Paul Duke STEM High School, Norcross GA.jpg',
        'Peachtree Corners',
        'Paul Duke STEM High School 5850 Peachtree Industrial Blvd, Norcross, GA 30071, USA',
      ),
    ).toBe(false);
  });

  it("refuses the other town's place of the same name, by its title or by where it was taken", () => {
    const woodland = {
      name: 'Woodland High School',
      address: '800 Moseley Dr, Stockbridge, GA 30281, USA',
      at: { lat: 33.5606, lng: -84.1953 },
    };
    const cartersville = { lat: 34.17, lng: -84.73 };
    const named = file('File:Woodland High School (Cartersville, Georgia) front entrance.jpg');
    expect(isOfPlace(named, woodland, stockbridge)).toBe(false);
    const unnamed = 'File:Woodland High School - panoramio.jpg';
    expect(isOfPlace(file(unnamed, cartersville), woodland, stockbridge)).toBe(false);
    expect(isOfPlace(file(unnamed, woodland.at), woodland, stockbridge)).toBe(true);
    expect(isOfPlace(file(unnamed), woodland, stockbridge)).toBe(true);
  });

  it('takes a trail anywhere along it, a building only where it stands', () => {
    const at = { lat: 33.9526, lng: -84.5499 };
    const off = { lat: 33.99, lng: -84.57 };
    const trail = { name: 'Mountain to River Trail', address: null, at };
    const museum = { name: 'Marietta History Center', address: null, at };
    expect(isOfPlace(file('File:Mountain to River Trail.jpg', off), trail, marietta)).toBe(true);
    expect(isOfPlace(file('File:History Center.jpg', off), museum, marietta)).toBe(false);
  });

  it("does not take a county of the city's name for the city", () => {
    const monroe = { ...georgia, name: 'Monroe', lat: 33.7948, lng: -83.7132 };
    const courthouse = file('File:Monroe County Georgia Courthosue.jpg', {
      lat: 33.03,
      lng: -83.94,
    });
    expect(isOfCity(courthouse, monroe)).toBe(false);
  });
});

describe('parseCommonsPages', () => {
  const page = (over: Record<string, unknown>) => ({
    title: 'File:Suwanee Caboose, Suwanee GA.jpg',
    index: 1,
    imageinfo: [
      {
        url: 'https://upload.wikimedia.org/a.jpg',
        thumburl: 'https://upload.wikimedia.org/thumb/a.jpg/1920px-a.jpg',
        descriptionurl: 'https://commons.wikimedia.org/wiki/File:a.jpg',
        width: 4032,
        height: 3024,
        extmetadata: {
          LicenseShortName: { value: 'CC BY 4.0' },
          Artist: { value: '<a href="//commons.wikimedia.org/wiki/User:X">John &amp; Co</a>' },
          Categories: { value: 'Suwanee, Georgia|CC-BY-4.0' },
          ImageDescription: { value: '<p>The caboose</p>' },
          GPSLatitude: { value: '34.0515' },
          GPSLongitude: { value: '-84.0713' },
        },
      },
    ],
    ...over,
  });

  it('reads the rendition to download, the page, the licence and a plain author', () => {
    const [file] = parseCommonsPages({ query: { pages: { '1': page({}) } } });
    expect(file).toEqual({
      title: 'File:Suwanee Caboose, Suwanee GA.jpg',
      downloadUrl: 'https://upload.wikimedia.org/thumb/a.jpg/1920px-a.jpg',
      pageUrl: 'https://commons.wikimedia.org/wiki/File:a.jpg',
      width: 4032,
      height: 3024,
      licence: 'CC BY 4.0',
      author: 'John & Co',
      about: 'Suwanee, Georgia|CC-BY-4.0 | The caboose',
      at: { lat: 34.0515, lng: -84.0713 },
    });
  });

  it('takes the larger rendition of a photograph too wide to be cut upright from the first', () => {
    const of = (width: number, height: number) => {
      const info = { ...(page({}).imageinfo[0] as object), width, height };
      return parseCommonsPages({ query: { pages: { '1': page({ imageinfo: [info] }) } } })[0]
        ?.downloadUrl;
    };
    expect(of(4080, 1884)).toBe('https://upload.wikimedia.org/thumb/a.jpg/3840px-a.jpg');
    // Commons has no 3840px rendition of a file narrower than that.
    expect(of(2200, 500)).toBe('https://upload.wikimedia.org/thumb/a.jpg/1920px-a.jpg');
  });

  it('keeps search order and drops what is not a photograph', () => {
    const files = parseCommonsPages({
      query: {
        pages: {
          '9': page({ title: 'File:B.jpg', index: 2 }),
          '3': page({ title: 'File:A.png', index: 1 }),
          '5': page({ title: 'File:Seal.svg', index: 0 }),
          '7': page({ title: 'File:Topo.pdf', index: 3 }),
        },
      },
    });
    expect(files.map((f) => f.title)).toEqual(['File:A.png', 'File:B.jpg']);
  });

  it('is empty for an empty or malformed response', () => {
    expect(parseCommonsPages(null)).toEqual([]);
    expect(parseCommonsPages({ batchcomplete: '' })).toEqual([]);
  });
});

describe('commonsSearchUrl', () => {
  it('asks for a standard thumbnail width, which is the only kind Commons serves', () => {
    expect(commonsSearchUrl('Suwanee Georgia')).toContain('iiurlwidth=1920');
    expect(commonsSearchUrl('Suwanee Georgia')).toContain('gsrsearch=Suwanee%20Georgia');
  });
});
