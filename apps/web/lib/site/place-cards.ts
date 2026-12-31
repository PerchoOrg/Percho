/**
 * The cards under a neighborhood's Facts on its web page (`/c/<slug>`,
 * phase1628): Price, Homes, Community, Schools, Convenience, Getting around —
 * the sections of the app's own page, in its order and off the same figures
 * (`apps/mobile/lib/community/sections.ts`), as rows. A card with nothing
 * behind it is not there.
 *
 * Crime, the app's seventh, is not here: this page is public and is what an
 * agent's shared link opens, and nobody has asked for it on the site. Nor is
 * any figure about the people who live there.
 */
import type {
  CommunityProfile,
  HomeAmenity,
  HomeFeature,
  HomeKind,
  WorkPlace,
} from '@percho/shared/community-profile';
import { WORK_PLACES } from '@percho/shared/community-profile';
import { usdShort } from '@percho/shared/money';

export interface PlaceRow {
  label: string;
  /** Under the label, small. */
  under?: string;
  figure?: string;
  /** Under the figure, or in its place. */
  note?: string;
}

export interface PlaceCard {
  name: string;
  title: string;
  rows: PlaceRow[];
  fine?: string;
}

const KIND: Record<HomeKind, string> = {
  house: 'houses',
  townhome: 'townhomes',
  condo: 'condos',
};
const FEATURE: Record<HomeFeature, string> = {
  mainBedroom: 'a main-level bedroom',
  basement: 'a basement',
  garage3: 'a three-car garage',
};
const AMENITY: Record<HomeAmenity, string> = {
  pool: 'pool',
  clubhouse: 'clubhouse',
  tennis: 'tennis',
  playground: 'playground',
  pickleball: 'pickleball',
  gated: 'gated entrance',
  golf: 'golf',
  lake: 'lake',
  fitness: 'fitness center',
  trails: 'trails',
  dogpark: 'dog park',
};
const WORK: Record<WorkPlace, string> = {
  perimeter: 'Perimeter Center',
  buckhead: 'Buckhead',
  downtown: 'Downtown Atlanta',
  airport: 'Atlanta airport',
};

/** "houses, townhomes and condos" */
const listed = (words: readonly string[]): string =>
  words.length < 2 ? (words[0] ?? '') : `${words.slice(0, -1).join(', ')} and ${words.at(-1)}`;
const capital = (s: string): string => s.charAt(0).toUpperCase() + s.slice(1);
/** "4–6", or "4" where the two ends are one. */
const span = (lo: number, hi: number): string =>
  Math.round(lo) === Math.round(hi) ? `${Math.round(lo)}` : `${Math.round(lo)}–${Math.round(hi)}`;

function price(p: CommunityProfile): PlaceCard | null {
  const { priceRange: range, cityPrice, estimate, homeValue } = p;
  const where = p.salesOf ? `across ${p.salesOf}` : 'here';
  const fine = homeValue ? { fine: `${homeValue.area}: ${homeValue.headline}` } : {};
  const card = (title: string, rows: PlaceRow[]) => ({ name: 'Price', title, rows, ...fine });
  if (range) {
    const sold = range.basis === 'sold';
    const of = sold ? 'sale' : 'home for sale';
    const many = sold ? 'sales' : 'homes for sale';
    return card(sold ? `What homes ${where} sold for` : `What homes ${where} are asking`, [
      {
        label: 'Median price',
        under: `${range.count} ${range.count === 1 ? of : many}`,
        figure: usdShort(range.mid),
      },
      ...(range.lo === range.hi
        ? []
        : [{ label: 'Most homes', figure: `${usdShort(range.lo)}–${usdShort(range.hi)}` }]),
      ...(sold && estimate?.label.includes('asking')
        ? [{ label: 'Asking now', figure: estimate.display }]
        : []),
    ]);
  }
  if (cityPrice)
    return card(`What homes in ${cityPrice.city} sold for`, [
      {
        label: 'Median price',
        under: `${cityPrice.sales.toLocaleString('en-US')} sales`,
        figure: usdShort(cityPrice.mid),
      },
    ]);
  if (estimate)
    return card('What homes here cost', [
      { label: capital(estimate.label), figure: estimate.display },
    ]);
  if (homeValue)
    return card('What homes around here cost', [
      { label: 'Typical home value', under: homeValue.area, figure: homeValue.display },
    ]);
  return null;
}

function homes(p: CommunityProfile): PlaceCard | null {
  const { homeFacts: facts, safety } = p;
  const flood = safety?.rows.find((r) => r.label === 'Flood zone');
  const rows: PlaceRow[] = [];
  if (facts?.sqft)
    rows.push({
      label: 'Typical size',
      figure: `${(Math.round(facts.sqft.mid / 100) * 100).toLocaleString('en-US')} sq ft`,
    });
  if (facts?.beds) rows.push({ label: 'Bedrooms', figure: span(facts.beds.lo, facts.beds.hi) });
  if (facts?.lotAcres) {
    const acres = facts.lotAcres.mid;
    rows.push({ label: 'Typical lot', figure: `${acres.toFixed(acres < 0.1 ? 2 : 1)} acre` });
  }
  if (facts?.built) rows.push({ label: 'Built', figure: span(facts.built.lo, facts.built.hi) });
  if (flood)
    rows.push({
      label: flood.label,
      figure: flood.note ?? flood.name,
      ...(flood.note ? { note: flood.name } : {}),
    });
  if (rows.length === 0) return null;
  const kinds = capital(listed((facts?.kinds ?? []).map((k) => KIND[k])));
  const has = (facts?.features ?? []).map((f) => FEATURE[f]);
  return {
    name: 'Homes',
    title: `${kinds || 'The homes'}${p.salesOf && facts ? ` across ${p.salesOf}` : ''}`,
    rows,
    ...(has.length > 0 ? { fine: `Most have ${listed(has)}.` } : {}),
  };
}

function community(p: CommunityProfile): PlaceCard | null {
  const monthly = p.homeFacts?.duesMonthly;
  const { dues } = p;
  const shared = capital((p.homeFacts?.amenities ?? []).map((a) => AMENITY[a]).join(', '));
  const rows: PlaceRow[] = [
    // To the $5, as the figures over the page say it.
    ...(monthly ? [{ label: 'HOA fee', figure: `$${Math.round(monthly / 5) * 5} a month` }] : []),
    // What costs extra is under Good to know, said in full.
    ...(dues && dues.included.length > 0
      ? [{ label: 'Included', note: dues.included.map((d) => d.title).join(', ') }]
      : []),
    ...(!dues && shared ? [{ label: 'Shared', note: shared }] : []),
  ];
  if (rows.length === 0) return null;
  return {
    name: 'Community',
    title: dues?.headline ?? (shared ? 'What the neighborhood shares' : 'What the HOA costs'),
    rows,
  };
}

function schools(p: CommunityProfile): PlaceCard | null {
  const rows = (p.ranks?.rows ?? []).filter((r) => r.group === 'Schools');
  if (rows.length === 0) return null;
  return {
    name: 'Schools',
    title: 'Where its schools rank in the state',
    rows: rows.map((r) => ({
      label: r.label,
      ...(r.note ? { under: r.note } : {}),
      figure: r.rank,
      note: r.of,
    })),
    ...(p.ranks?.note ? { fine: p.ranks.note } : {}),
  };
}

function convenience(p: CommunityProfile): PlaceCard | null {
  const near = (kind: 'groceries' | 'park', label: string): PlaceRow[] => {
    const at = p.nearest?.find((n) => n.kind === kind);
    return at ? [{ label, figure: `${at.miles} mi`, note: at.name }] : [];
  };
  const help = (label: string): PlaceRow[] => {
    const at = p.safety?.rows.find((r) => r.label === label);
    return at?.note ? [{ label, figure: at.note, note: at.name }] : [];
  };
  const rows = [
    ...near('groceries', 'Groceries'),
    ...near('park', 'Park'),
    ...help('Hospital'),
    ...help('Fire station'),
  ];
  return rows.length > 0 ? { name: 'Convenience', title: 'What is close by', rows } : null;
}

function around(p: CommunityProfile): PlaceCard | null {
  const drives = WORK_PLACES.flatMap((place) => {
    const drive = p.commute?.to[place];
    return drive ? [{ place, ...drive }] : [];
  }).sort((a, b) => a.offPeak - b.offPeak);
  const rows: PlaceRow[] = [
    ...(p.highway
      ? [
          {
            label: p.highway.label.replace(/^to /, ''),
            under: 'nearest on-ramp',
            figure: p.highway.display,
          },
        ]
      : []),
    ...drives.map((d) => ({
      label: WORK[d.place],
      figure: `${d.offPeak} min`,
      note: `${d.rush} min at rush hour`,
    })),
  ];
  return rows.length > 0 ? { name: 'Getting around', title: 'By car on a weekday', rows } : null;
}

/** The cards a neighborhood has something for, in the app's order. PURE. */
export function placeCards(profile: CommunityProfile): PlaceCard[] {
  return [price, homes, community, schools, convenience, around].flatMap(
    (card) => card(profile) ?? [],
  );
}
