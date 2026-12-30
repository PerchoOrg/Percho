/**
 * Pages a community's Explore page links out to that cannot be reached by a
 * search (phase370): the county's own site and its property records, the
 * school district, the city's own site, and the city's page on Redfin, which
 * is addressed by an id only Redfin assigns.
 *
 * A table, not a guess. Each URL here was opened and answered on 2026-11-22
 * (the Redfin paths were read off Redfin's own indexed pages);
 * a county or city that is not listed gets no link rather than a search that
 * may land nowhere. Cherokee, Hall, Jackson and the seven cities of the
 * 2026-12-02 batch were added on that date (phase525); cantonga.gov and
 * cherokeek12.net refuse a script (403) and were confirmed as the official
 * sites by search instead.
 *
 * NO ROW IS ADDED HERE for a new place (phase1499): the pipeline looks its
 * pages up and keeps them in the database (`find-links.ts`, `place_links`).
 * What is here is read first, so a row put here by hand still settles a page
 * that was found wrong.
 *
 * `zones` is the district's own attendance-zone lookup (phase527) — where a
 * buyer confirms which schools an address is zoned for, since the page's
 * schools are the nearby ones. Each was reached from the district's own site on
 * 2026-12-02; Gwinnett's locator could not be opened and is left out.
 *
 * Keys are lower-case, as `profile-build.ts` keys everything else. A Georgia
 * place is keyed by its name alone; one elsewhere by its name and state
 * ("king, wa"; `placeKey`), so Jackson County stays Georgia's.
 */

/** A place's key in these tables. PURE. */
export function placeKey(name: string | null | undefined, state?: string | null): string {
  const bare = (name ?? '').trim().toLowerCase();
  const st = (state ?? 'GA').trim().toLowerCase();
  return bare && st !== 'ga' ? `${bare}, ${st}` : bare;
}

export const COUNTY_LINKS: Readonly<
  Record<string, { site: string; assessor: string; district?: string; zones?: string }>
> = {
  // phase1022.12: city wave 3. Henry's, Rockdale's and Newton's district or
  // county pages refuse a script (403); confirmed by search.
  barrow: {
    site: 'https://barrowga.org/',
    assessor: 'https://barrowassessor.org/',
    district: 'https://www.barrow.k12.ga.us/',
  },
  bartow: {
    site: 'https://www.bartowcountyga.gov/',
    assessor: 'https://www.bartowcountyga.gov/departments/tax_assessor/index.php',
    district: 'https://bartow.k12.ga.us/',
  },
  // phase1485: the counties of nine of the KW list's cities. Bibb's and Clayton's
  // districts, Monroe's and Polk's refuse a script; confirmed by search.
  bibb: {
    site: 'https://www.maconbibb.us/',
    assessor: 'https://www.bibbassessors.com/',
    district: 'https://www.bcsdk12.net/',
  },
  // phase1022.14: city wave 4. floydboe.net and Gilmer's qPublic page refuse a
  // script (403); confirmed by search and the county's own link.
  carroll: {
    site: 'https://carrollcountyga.gov/',
    assessor: 'https://carrollcountyga.gov/273/Tax-Assessor',
    district: 'https://www.carrollcountyschools.com/',
  },
  cherokee: {
    site: 'https://www.cherokeecountyga.gov/',
    assessor: 'https://www.cherokeecountyga.gov/Tax-Assessors-Office/',
    district: 'https://www.cherokeek12.net/',
    zones: 'https://www.cherokeek12.net/fs/pages/7243',
  },
  clayton: {
    site: 'https://www.claytoncountyga.gov/',
    assessor: 'https://publicaccess.claytoncountyga.gov/content/home_Assessor.htm',
    district: 'https://www.clayton.k12.ga.us/',
  },
  cobb: {
    site: 'https://www.cobbcounty.gov/',
    assessor: 'https://assessor.cobbcounty.gov/',
    district: 'https://www.cobbk12.org/',
  },
  coweta: {
    site: 'https://www.coweta.ga.us/',
    assessor: 'https://www.coweta.ga.us/276/Assessors-Office',
    district: 'https://www.cowetaschools.net/',
  },
  dawson: {
    site: 'https://www.dawsoncountyga.gov/',
    assessor: 'https://www.dawsoncountyga.gov/382/Tax-Assessor',
    district: 'https://www.dawsoncountyschools.org/',
  },
  // phase1022.6: city wave 1. dekalbcountyga.gov and paulding.gov answered a
  // script; the two districts refuse one (403) and were confirmed by search.
  dekalb: {
    site: 'https://www.dekalbcountyga.gov/',
    assessor: 'https://www.dekalbcountyga.gov/departments/property-appraisal',
    district: 'https://www.dekalbschoolsga.org/',
  },
  douglas: {
    site: 'https://www.douglascountyga.gov/',
    assessor: 'https://www.douglascountyga.gov/221/Appraisal',
    district: 'https://www.dcssga.org/',
  },
  floyd: {
    site: 'https://www.floydcountyga.gov/',
    assessor: 'https://www.floydcountyga.gov/assessor',
    district: 'https://www.floydboe.net/',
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
  gilmer: {
    site: 'https://gilmercounty-ga.gov/',
    assessor: 'https://www.qpublic.net/ga/gilmer/',
    district: 'https://gilmerschools.com/',
  },
  gordon: {
    site: 'https://gordoncountyga.gov/',
    assessor: 'https://gordoncountyga.gov/416/Board-of-Tax-Assessors',
    district: 'https://www.gcbe.org/',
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
  henry: {
    site: 'https://www.henrycountyga.gov/',
    assessor: 'https://www.henrycountyga.gov/782/Tax-Assessor',
    district: 'https://www.henry.k12.ga.us/',
  },
  houston: {
    site: 'https://www.houstoncountyga.gov/',
    assessor: 'https://www.houstoncountyga.gov/residents/tax-assessor.cms',
    district: 'https://www.hcbe.net/',
  },
  jackson: {
    site: 'https://www.jacksoncountygov.com/',
    assessor: 'https://www.qpublic.net/ga/jackson/',
    district: 'https://www.jacksonschoolsga.org/',
    zones: 'https://www.jacksonschoolsga.org/school-attendance-zones',
  },
  // phase1454: the first outside Georgia. No district of the county's own:
  // each of its cities names its (`CITY_PAGE_DISTRICTS`).
  'king, wa': {
    site: 'https://kingcounty.gov/',
    assessor: 'https://kingcounty.gov/en/dept/assessor',
  },
  lumpkin: {
    site: 'https://www.lumpkincounty.gov/',
    assessor: 'https://www.lumpkincounty.gov/168/Assessors-Office',
    district: 'https://www.lumpkinschools.com/',
  },
  monroe: {
    site: 'https://www.monroecoga.org/',
    assessor: 'https://www.qpublic.net/ga/monroe/',
    district: 'https://www.monroe.k12.ga.us/',
  },
  newton: {
    site: 'https://www.newtoncountyga.gov/',
    assessor: 'https://www.newtoncountyga.gov/546/Newton-County-Board-of-Tax-Assessors',
    district: 'https://www.newtoncountyschools.org/',
  },
  paulding: {
    site: 'https://www.paulding.gov/',
    assessor: 'https://www.paulding.gov/252/Board-of-Assessors',
    district: 'https://www.paulding.k12.ga.us/',
  },
  pickens: {
    site: 'https://www.pickenscountyga.gov/',
    assessor: 'https://www.pickenscountyga.gov/179/Tax-Assessor',
    district: 'https://www.pickens.k12.ga.us/',
  },
  polk: {
    site: 'https://www.polkga.org/',
    assessor: 'https://www.polkga.org/departments/tax_assessor/index.php',
    district: 'https://www.polk.k12.ga.us/',
  },
  rockdale: {
    site: 'https://www.rockdalecountyga.gov/',
    assessor: 'https://www.rockdalecountyga.gov/board-of-assessors/',
    district: 'https://www.rockdaleschools.org/',
  },
  // phase1464: Edmonds and Lynnwood.
  'snohomish, wa': {
    site: 'https://snohomishcountywa.gov/',
    assessor: 'https://snohomishcountywa.gov/5167/Assessor',
  },
  // phase1022.7: city wave 2 (Loganville). The district refuses a script (403);
  // confirmed by search.
  walton: {
    site: 'https://www.waltoncountyga.gov/',
    assessor: 'https://www.waltoncountyga.gov/255/Tax-Assessors',
    district: 'https://www.walton.k12.ga.us/',
  },
  white: {
    site: 'https://www.whitecountyga.gov/',
    assessor: 'https://www.whitecountyga.gov/238/Assessors-Office',
    district: 'https://www.white.k12.ga.us/',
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
  'bellevue, wa': 'https://www.redfin.com/city/1387/WA/Bellevue',
  'bothell, wa': 'https://www.redfin.com/city/29439/WA/Bothell',
  'edmonds, wa': 'https://www.redfin.com/city/5357/WA/Edmonds',
  'issaquah, wa': 'https://www.redfin.com/city/8645/WA/Issaquah',
  'kirkland, wa': 'https://www.redfin.com/city/9148/WA/Kirkland',
  'lynnwood, wa': 'https://www.redfin.com/city/10421/WA/Lynnwood',
  'mercer island, wa': 'https://www.redfin.com/city/11460/WA/Mercer-Island',
  'redmond, wa': 'https://www.redfin.com/city/14913/WA/Redmond',
  'renton, wa': 'https://www.redfin.com/city/14975/WA/Renton',
  'sammamish, wa': 'https://www.redfin.com/city/15735/WA/Sammamish',
  'seattle, wa': 'https://www.redfin.com/city/16163/WA/Seattle',
  'shoreline, wa': 'https://www.redfin.com/city/16399/WA/Shoreline',
  'woodinville, wa': 'https://www.redfin.com/city/20001/WA/Woodinville',
  acworth: 'https://www.redfin.com/city/81/GA/Acworth',
  alpharetta: 'https://www.redfin.com/city/438/GA/Alpharetta',
  atlanta: 'https://www.redfin.com/city/30756/GA/Atlanta',
  austell: 'https://www.redfin.com/city/30761/GA/Austell',
  'ball ground': 'https://www.redfin.com/city/1341/GA/Ball-Ground',
  'berkeley lake': 'https://www.redfin.com/city/1889/GA/Berkeley-Lake',
  bethlehem: 'https://www.redfin.com/city/1974/GA/Bethlehem',
  braselton: 'https://www.redfin.com/city/30763/GA/Braselton',
  brookhaven: 'https://www.redfin.com/city/35852/GA/Brookhaven',
  buford: 'https://www.redfin.com/city/30771/GA/Buford',
  calhoun: 'https://www.redfin.com/city/3233/GA/Calhoun',
  canton: 'https://www.redfin.com/city/3379/GA/Canton',
  carrollton: 'https://www.redfin.com/city/3515/GA/Carrollton',
  cartersville: 'https://www.redfin.com/city/3562/GA/Cartersville',
  cedartown: 'https://www.redfin.com/city/3765/GA/Cedartown',
  clarkston: 'https://www.redfin.com/city/4310/GA/Clarkston',
  cleveland: 'https://www.redfin.com/city/4389/GA/Cleveland',
  conyers: 'https://www.redfin.com/city/4983/GA/Conyers',
  covington: 'https://www.redfin.com/city/5173/GA/Covington',
  cumming: 'https://www.redfin.com/city/5394/GA/Cumming',
  dacula: 'https://www.redfin.com/city/5457/GA/Dacula',
  dahlonega: 'https://www.redfin.com/city/5474/GA/Dahlonega',
  dallas: 'https://www.redfin.com/city/5500/GA/Dallas',
  dawsonville: 'https://www.redfin.com/city/5654/GA/Dawsonville',
  decatur: 'https://www.redfin.com/city/5684/GA/Decatur',
  douglasville: 'https://www.redfin.com/city/6147/GA/Douglasville',
  duluth: 'https://www.redfin.com/city/6333/GA/Duluth',
  dunwoody: 'https://www.redfin.com/city/22699/GA/Dunwoody',
  ellijay: 'https://www.redfin.com/city/6933/GA/Ellijay',
  fairburn: 'https://www.redfin.com/city/7240/GA/Fairburn',
  'flowery branch': 'https://www.redfin.com/city/7738/GA/Flowery-Branch',
  forsyth: 'https://www.redfin.com/city/7857/GA/Forsyth',
  gainesville: 'https://www.redfin.com/city/8150/GA/Gainesville',
  grayson: 'https://www.redfin.com/city/8828/GA/Grayson',
  hampton: 'https://www.redfin.com/city/9233/GA/Hampton',
  hiram: 'https://www.redfin.com/city/9915/GA/Hiram',
  'holly springs': 'https://www.redfin.com/city/10051/GA/Holly-Springs',
  hoschton: 'https://www.redfin.com/city/10216/GA/Hoschton',
  jasper: 'https://www.redfin.com/city/10667/GA/Jasper',
  jefferson: 'https://www.redfin.com/city/10682/GA/Jefferson',
  'johns creek': 'https://www.redfin.com/city/33537/GA/Johns-Creek',
  jonesboro: 'https://www.redfin.com/city/10844/GA/Jonesboro',
  kennesaw: 'https://www.redfin.com/city/10991/GA/Kennesaw',
  lawrenceville: 'https://www.redfin.com/city/11598/GA/Lawrenceville',
  lilburn: 'https://www.redfin.com/city/11823/GA/Lilburn',
  lithonia: 'https://www.redfin.com/city/11956/GA/Lithonia',
  loganville: 'https://www.redfin.com/city/30755/GA/Loganville',
  mableton: 'https://www.redfin.com/city/24344/GA/Mableton',
  macon: 'https://www.redfin.com/city/36061/GA/Macon-Bibb',
  marietta: 'https://www.redfin.com/city/12766/GA/Marietta',
  mcdonough: 'https://www.redfin.com/city/12439/GA/McDonough',
  milton: 'https://www.redfin.com/city/33985/GA/Milton',
  monroe: 'https://www.redfin.com/city/13462/GA/Monroe',
  newnan: 'https://www.redfin.com/city/14250/GA/Newnan',
  norcross: 'https://www.redfin.com/city/14439/GA/Norcross',
  oakwood: 'https://www.redfin.com/city/14844/GA/Oakwood',
  'peachtree corners': 'https://www.redfin.com/city/35853/GA/Peachtree-Corners',
  pendergrass: 'https://www.redfin.com/city/15511/GA/Pendergrass',
  'powder springs': 'https://www.redfin.com/city/16060/GA/Powder-Springs',
  riverdale: 'https://www.redfin.com/city/16777/GA/Riverdale',
  rome: 'https://www.redfin.com/city/17078/GA/Rome',
  roswell: 'https://www.redfin.com/city/17232/GA/Roswell',
  'sandy springs': 'https://www.redfin.com/city/17553/GA/Sandy-Springs',
  senoia: 'https://www.redfin.com/city/17804/GA/Senoia',
  smyrna: 'https://www.redfin.com/city/18261/GA/Smyrna',
  snellville: 'https://www.redfin.com/city/18285/GA/Snellville',
  stockbridge: 'https://www.redfin.com/city/18748/GA/Stockbridge',
  'stone mountain': 'https://www.redfin.com/city/18770/GA/Stone-Mountain',
  'sugar hill': 'https://www.redfin.com/city/18846/GA/Sugar-Hill',
  suwanee: 'https://www.redfin.com/city/18994/GA/Suwanee',
  tucker: 'https://www.redfin.com/city/26385/GA/Tucker',
  'union city': 'https://www.redfin.com/city/19747/GA/Union-City',
  'villa rica': 'https://www.redfin.com/city/30753/GA/Villa-Rica',
  'warner robins': 'https://www.redfin.com/city/20204/GA/Warner-Robins',
  winder: 'https://www.redfin.com/city/20651/GA/Winder',
  woodstock: 'https://www.redfin.com/city/20749/GA/Woodstock',
};
