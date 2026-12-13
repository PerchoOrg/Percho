/**
 * Pages a community's Explore page links out to that cannot be reached by a
 * search (phase370): the county's own site and its property records, the
 * school district, the city's own site, and the city's page on Redfin, which
 * is addressed by an id only Redfin assigns.
 *
 * A table, not a guess. Each URL here was opened and answered on 2026-11-22
 * (the Redfin paths were read off Redfin's own indexed pages);
 * a county or city that is not listed gets no link rather than a search that
 * may land nowhere. It covers the counties and cities that have a community
 * film today — add a row when a film is made somewhere new. Cherokee, Hall,
 * Jackson and the seven cities of the 2026-12-02 batch were added on that date
 * (phase525); cantonga.gov and cherokeek12.net refuse a script (403) and were
 * confirmed as the official sites by search instead.
 *
 * `zones` is the district's own attendance-zone lookup (phase527) — where a
 * buyer confirms which schools an address is zoned for, since the page's
 * schools are the nearby ones. Each was reached from the district's own site on
 * 2026-12-02; Gwinnett's locator could not be opened and is left out.
 *
 * Keys are lower-case, as `profile-build.ts` keys everything else.
 */

export const COUNTY_LINKS: Readonly<
  Record<string, { site: string; assessor: string; district: string; zones?: string }>
> = {
  cherokee: {
    site: 'https://www.cherokeecountyga.gov/',
    assessor: 'https://www.cherokeecountyga.gov/Tax-Assessors-Office/',
    district: 'https://www.cherokeek12.net/',
    zones: 'https://www.cherokeek12.net/fs/pages/7243',
  },
  cobb: {
    site: 'https://www.cobbcounty.gov/',
    assessor: 'https://assessor.cobbcounty.gov/',
    district: 'https://www.cobbk12.org/',
  },
  // phase1022.6: city wave 1. dekalbcountyga.gov and paulding.gov answered a
  // script; the two districts refuse one (403) and were confirmed by search.
  dekalb: {
    site: 'https://www.dekalbcountyga.gov/',
    assessor: 'https://www.dekalbcountyga.gov/departments/property-appraisal',
    district: 'https://www.dekalbschoolsga.org/',
  },
  forsyth: {
    site: 'https://www.forsythco.com/',
    assessor: 'https://www.forsythco.com/government/departments/board-of-assessors/',
    district: 'https://www.forsyth.k12.ga.us/',
    zones: 'https://www.forsyth.k12.ga.us/district-services/facilities/gis-boundary-planning',
  },
  fulton: {
    site: 'https://www.fultoncountyga.gov/',
    assessor: 'https://fultonassessor.org/',
    district: 'https://www.fultonschools.org/',
    zones: 'https://www4.fultonschools.org/webmaps/address/',
  },
  gwinnett: {
    site: 'https://www.gwinnettcounty.com/',
    assessor: 'https://www.gwinnettcounty.com/government/departments/county-administrator/assessor',
    district: 'https://www.gcpsk12.org/',
  },
  hall: {
    site: 'https://www.hallcounty.org/',
    assessor: 'https://www.hallcounty.org/239/Tax-Assessors',
    district: 'https://www.hallco.org/',
    zones: 'https://www.hallco.org/web/school-attendance-zones/',
  },
  jackson: {
    site: 'https://www.jacksoncountygov.com/',
    assessor: 'https://www.qpublic.net/ga/jackson/',
    district: 'https://www.jacksonschoolsga.org/',
    zones: 'https://www.jacksonschoolsga.org/school-attendance-zones',
  },
  paulding: {
    site: 'https://www.paulding.gov/',
    assessor: 'https://www.paulding.gov/252/Board-of-Assessors',
    district: 'https://www.paulding.k12.ga.us/',
  },
  // phase1022.7: city wave 2 (Loganville). The district refuses a script (403);
  // confirmed by search.
  walton: {
    site: 'https://www.waltoncountyga.gov/',
    assessor: 'https://www.waltoncountyga.gov/255/Tax-Assessors',
    district: 'https://www.walton.k12.ga.us/',
  },
};

/** A city that runs its own schools, apart from its county's district. */
export const CITY_DISTRICTS: Readonly<Record<string, string>> = {
  buford: 'https://www.bufordcityschools.org/',
};

export const CITY_SITES: Readonly<Record<string, string>> = {
  alpharetta: 'https://www.alpharetta.ga.us/',
  braselton: 'https://www.braselton.gov/',
  buford: 'https://www.cityofbuford.com/',
  canton: 'https://www.cantonga.gov/',
  cumming: 'https://www.cityofcumming.net/',
  dacula: 'https://www.daculaga.gov/',
  duluth: 'https://www.duluthga.net/',
  'flowery branch': 'https://www.flowerybranchga.org/',
  hoschton: 'https://www.cityofhoschton.com/',
  'johns creek': 'https://johnscreekga.gov/',
  lawrenceville: 'https://www.lawrencevillega.org/',
  'peachtree corners': 'https://www.peachtreecornersga.gov/',
  roswell: 'https://www.roswellgov.com/',
  'sugar hill': 'https://cityofsugarhill.com/',
  suwanee: 'https://www.suwanee.com/',
};

/** `https://www.redfin.com/city/<id>/GA/<Name>` — the id is Redfin's own. */
export const REDFIN_CITIES: Readonly<Record<string, string>> = {
  acworth: 'https://www.redfin.com/city/81/GA/Acworth',
  alpharetta: 'https://www.redfin.com/city/438/GA/Alpharetta',
  atlanta: 'https://www.redfin.com/city/30756/GA/Atlanta',
  braselton: 'https://www.redfin.com/city/30763/GA/Braselton',
  brookhaven: 'https://www.redfin.com/city/35852/GA/Brookhaven',
  buford: 'https://www.redfin.com/city/30771/GA/Buford',
  canton: 'https://www.redfin.com/city/3379/GA/Canton',
  cumming: 'https://www.redfin.com/city/5394/GA/Cumming',
  dacula: 'https://www.redfin.com/city/5457/GA/Dacula',
  dallas: 'https://www.redfin.com/city/5500/GA/Dallas',
  decatur: 'https://www.redfin.com/city/5684/GA/Decatur',
  duluth: 'https://www.redfin.com/city/6333/GA/Duluth',
  'flowery branch': 'https://www.redfin.com/city/7738/GA/Flowery-Branch',
  gainesville: 'https://www.redfin.com/city/8150/GA/Gainesville',
  hoschton: 'https://www.redfin.com/city/10216/GA/Hoschton',
  'johns creek': 'https://www.redfin.com/city/33537/GA/Johns-Creek',
  kennesaw: 'https://www.redfin.com/city/10991/GA/Kennesaw',
  lawrenceville: 'https://www.redfin.com/city/11598/GA/Lawrenceville',
  lilburn: 'https://www.redfin.com/city/11823/GA/Lilburn',
  loganville: 'https://www.redfin.com/city/30755/GA/Loganville',
  mableton: 'https://www.redfin.com/city/24344/GA/Mableton',
  marietta: 'https://www.redfin.com/city/12766/GA/Marietta',
  milton: 'https://www.redfin.com/city/33985/GA/Milton',
  'peachtree corners': 'https://www.redfin.com/city/35853/GA/Peachtree-Corners',
  'powder springs': 'https://www.redfin.com/city/16060/GA/Powder-Springs',
  roswell: 'https://www.redfin.com/city/17232/GA/Roswell',
  'sandy springs': 'https://www.redfin.com/city/17553/GA/Sandy-Springs',
  smyrna: 'https://www.redfin.com/city/18261/GA/Smyrna',
  snellville: 'https://www.redfin.com/city/18285/GA/Snellville',
  'sugar hill': 'https://www.redfin.com/city/18846/GA/Sugar-Hill',
  suwanee: 'https://www.redfin.com/city/18994/GA/Suwanee',
  woodstock: 'https://www.redfin.com/city/20749/GA/Woodstock',
};
