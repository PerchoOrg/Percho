/**
 * The links at the foot of a metro area's page (phase1467) — its "Tools", in
 * the shape of a city's (`links.ts`).
 *
 * A city's are built for its name: its own site, its county's, the homes sites
 * by city. An area has no such addresses — no site sells homes by "Greater
 * Atlanta", and it is in many counties — so its links come only from what is
 * kept for it:
 *
 *   - `metro_areas.website`, its regional planning body;
 *   - the official sites its FACTS are from. A fact's source is a page deep in
 *     a site; where that site is one a mover goes back to — a transit agency,
 *     the toll or ferry operator, the state's revenue or schools department —
 *     the page links to its front door, under the name people know it by
 *     (`AREA_SITES`). A site is offered only to an area whose page cites it.
 *
 * Nothing is added for a site not listed here, and an area with no website and
 * no such source has no links at all (owner 2026-12-29: 「注意不要为了加方块而加」).
 */
import type { CityDetailDTO } from '@percho/shared/city';

type Links = NonNullable<CityDetailDTO['links']>;

/**
 * The official sites an area's Facts may be from, by host (without "www."),
 * in the order the page lists them. A new area's are added here once its
 * facts name them.
 */
const AREA_SITES: ReadonlyArray<{ host: string; group: string; label: string; url: string }> = [
  // Greater Atlanta.
  {
    host: 'itsmarta.com',
    group: 'Getting around',
    label: 'MARTA',
    url: 'https://www.itsmarta.com/',
  },
  {
    host: 'peachpass.com',
    group: 'Getting around',
    label: 'Peach Pass',
    url: 'https://www.peachpass.com/',
  },
  {
    host: 'dor.georgia.gov',
    group: 'Costs',
    label: 'Georgia Revenue',
    url: 'https://dor.georgia.gov/',
  },
  // Greater Seattle.
  {
    host: 'soundtransit.org',
    group: 'Getting around',
    label: 'Sound Transit',
    url: 'https://www.soundtransit.org/',
  },
  {
    host: 'wsdot.wa.gov',
    group: 'Getting around',
    label: 'WSDOT',
    url: 'https://wsdot.wa.gov/',
  },
  { host: 'dor.wa.gov', group: 'Costs', label: 'Washington Revenue', url: 'https://dor.wa.gov/' },
  {
    host: 'ospi.k12.wa.us',
    group: 'Schools',
    label: 'Washington schools',
    url: 'https://ospi.k12.wa.us/',
  },
];

/** A page's host without "www."; null for anything that is not an https or http address. */
function hostOf(url: string): string | null {
  try {
    const at = new URL(url);
    return /^https?:$/.test(at.protocol) ? at.hostname.toLowerCase().replace(/^www\./, '') : null;
  } catch {
    return null;
  }
}

/** Whether a page is on a site: the site's own host, or a part of it ("apps.wsdot.wa.gov"). */
const onSite = (host: string, site: string) => host === site || host.endsWith(`.${site}`);

/**
 * An area's links: its planning body first, then each listed site that one of
 * the page's facts is from. Empty when it has neither. PURE.
 */
export function areaLinks(
  area: { website: string | null },
  /** The source of every fact the page prints. */
  factSources: readonly string[],
): Links {
  const links: Links = [];
  if (area.website?.startsWith('https://')) {
    links.push({ group: 'Area', label: 'Regional planning', url: area.website });
  }
  const hosts = factSources.flatMap((s) => hostOf(s) ?? []);
  for (const site of AREA_SITES) {
    if (hosts.some((h) => onSite(h, site.host))) {
      links.push({ group: site.group, label: site.label, url: site.url });
    }
  }
  return links;
}
