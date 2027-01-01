/**
 * A home's display facts from the FMLS feed (phase543) — the shape stored in
 * `listings.home_details`, how it is read out of a Bridge Property row, and
 * the card's highlights.
 *
 * Owner, 2026-12-02, with Zillow and Redfin beside our page: 「详情页房子的信息
 * 也太少了 你看看fmls传回来的data里有什么可以显示的」. The feed gives ~295 fields
 * a listing; `listings` kept eight. These are the ones a buyer reads.
 *
 * ── Rules this file holds ───────────────────────────────────────────────────
 *
 *   · **Copied, never interpreted.** Feature lists are FMLS's own lookup
 *     values, trimmed and passed on. Nothing here is run through a model
 *     (licence §3.7) — the highlights are fixed rules over structured fields.
 *   · **Real or absent.** A field the listing left empty, zero where zero
 *     means "unknown", or a list that only says "None" is not stored.
 *   · **Nothing an agent-only field.** Lockbox, showing instructions and
 *     private remarks are not read at all.
 *
 * The same object goes to the app as `ListingDetailDTO.home`
 * (`apps/mobile/lib/listing/detail-dto.ts` mirrors `HomeDetails` by hand).
 */
import { z } from 'zod';
// Relative, not `@/`: the admin scripts import this file outside Next's alias.
import { KIND, NO_BASEMENT } from '../fmls-stats/facts';

const count = z.number().int().nonnegative();
const list = z.array(z.string().min(1)).min(1);
const level = z.object({
  beds: count.optional(),
  fullBaths: count.optional(),
  halfBaths: count.optional(),
});

/** The feature lists, by the field they came from. Each is FMLS's own wording. */
export const FEATURE_KEYS = [
  'kitchen',
  'primaryBath',
  'bedroom',
  'dining',
  'interior',
  'flooring',
  'appliances',
  'fireplace',
  'laundry',
  'basement',
  'lot',
  'exterior',
  'patio',
  'fencing',
  'pool',
  'view',
  'waterfront',
  'roof',
  'construction',
  'style',
  'condition',
  'parking',
  'heating',
  'cooling',
  'water',
  'sewer',
  'stories',
] as const;
export type FeatureKey = (typeof FEATURE_KEYS)[number];

const FEATURE_FIELDS: Record<FeatureKey, string> = {
  kitchen: 'RoomKitchenFeatures',
  primaryBath: 'RoomMasterBathroomFeatures',
  bedroom: 'RoomBedroomFeatures',
  dining: 'RoomDiningRoomFeatures',
  interior: 'InteriorFeatures',
  flooring: 'Flooring',
  appliances: 'Appliances',
  fireplace: 'FireplaceFeatures',
  laundry: 'LaundryFeatures',
  basement: 'Basement',
  lot: 'LotFeatures',
  exterior: 'ExteriorFeatures',
  patio: 'PatioAndPorchFeatures',
  fencing: 'Fencing',
  pool: 'PoolFeatures',
  view: 'View',
  waterfront: 'WaterfrontFeatures',
  roof: 'Roof',
  construction: 'ConstructionMaterials',
  style: 'ArchitecturalStyle',
  condition: 'PropertyCondition',
  parking: 'ParkingFeatures',
  heating: 'Heating',
  cooling: 'Cooling',
  water: 'WaterSource',
  sewer: 'Sewer',
  stories: 'Levels',
};

export const homeDetailsSchema = z.object({
  /** `StandardStatus`, as FMLS says it ("Active", "Pending"…). */
  status: z.string().min(1).optional(),
  /** `PropertySubType`. */
  kind: z.enum(['house', 'townhome', 'condo']).optional(),
  /** `FMLS_SpecialCircumstances` names an active adult (55+) community. */
  activeAdult: z.literal(true).optional(),
  /** `ListingContractDate`, YYYY-MM-DD. */
  listedOn: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .optional(),
  originalPrice: z.number().positive().optional(),
  previousPrice: z.number().positive().optional(),
  /** `PriceChangeTimestamp`'s day, YYYY-MM-DD. */
  priceChangedOn: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .optional(),
  daysOnMarket: count.optional(),
  bathsFull: count.optional(),
  bathsHalf: count.optional(),
  levels: z
    .object({ upper: level.optional(), main: level.optional(), lower: level.optional() })
    .optional(),
  aboveGradeSqft: z.number().positive().optional(),
  belowGradeSqft: z.number().positive().optional(),
  taxAnnualUsd: z.number().positive().optional(),
  taxYear: z.number().int().optional(),
  hoa: z
    .object({
      /**
       * The listing says there is no association (`AssociationYN` false) —
       * kept apart from "nothing known" since phase1063.12: a buyer who asks
       * for no association is shown it on the home.
       */
      none: z.literal(true).optional(),
      /**
       * `AssociationFee` brought to a year by `AssociationFeeFrequency`, or
       * `AssociationFee2` by its own where the first is empty. The two are
       * never added: of 153 homes with two that differ (2027-01-01), the
       * homes of the same kind beside them paid the second alone more often
       * than the sum, and where the two are equal it is one fee typed twice.
       */
      annualUsd: z.number().positive().optional(),
      includes: list.optional(),
      initiationFeeUsd: z.number().positive().optional(),
      rentRestrictions: z.boolean().optional(),
    })
    .optional(),
  garageSpaces: z.number().positive().optional(),
  fireplaces: z.number().int().positive().optional(),
  privatePool: z.literal(true).optional(),
  features: z.record(z.enum(FEATURE_KEYS), list).optional(),
  schools: z
    .object({
      elementary: z.string().min(1).optional(),
      middle: z.string().min(1).optional(),
      high: z.string().min(1).optional(),
    })
    .optional(),
  subdivision: z.string().min(1).optional(),
  communityFeatures: list.optional(),
  communityUnits: z.number().int().positive().optional(),
  agentPhone: z.string().min(1).optional(),
  officePhone: z.string().min(1).optional(),
  /** The listing side's own unbranded tour, https only. */
  virtualTourUrl: z.string().url().startsWith('https://').optional(),
});
export type HomeDetails = z.infer<typeof homeDetailsSchema>;

/** A stored value read back; anything that no longer fits the shape is dropped whole. */
export function parseHomeDetails(value: unknown): HomeDetails | undefined {
  const parsed = homeDetailsSchema.safeParse(value);
  return parsed.success ? parsed.data : undefined;
}

type Row = Readonly<Record<string, unknown>>;

/** How a list says "nothing" — FMLS fills every lookup, often with one of these. */
const NOTHING = /^(none|other|no|n\/a|na|unknown|see remarks|not applicable)$/i;
const MAX_LIST = 12;
const MAX_ITEM = 60;

const num = (row: Row, key: string): number | undefined => {
  const v = row[key];
  return typeof v === 'number' && Number.isFinite(v) ? v : undefined;
};
const positive = (row: Row, key: string): number | undefined => {
  const v = num(row, key);
  return v !== undefined && v > 0 ? v : undefined;
};
const whole = (row: Row, key: string): number | undefined => {
  const v = num(row, key);
  return v !== undefined && v >= 0 && Number.isInteger(v) ? v : undefined;
};
const text = (row: Row, key: string): string | undefined => {
  const v = row[key];
  if (typeof v !== 'string') return undefined;
  const t = v.trim();
  return t !== '' && !NOTHING.test(t) ? t : undefined;
};
const day = (row: Row, key: string): string | undefined => {
  const v = text(row, key)?.slice(0, 10);
  return v && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : undefined;
};
const items = (row: Row, key: string): string[] | undefined => {
  const v = row[key];
  if (!Array.isArray(v)) return undefined;
  const out: string[] = [];
  for (const item of v) {
    if (typeof item !== 'string') continue;
    const t = item.trim();
    if (t === '' || t.length > MAX_ITEM || NOTHING.test(t) || out.includes(t)) continue;
    out.push(t);
    if (out.length === MAX_LIST) break;
  }
  return out.length > 0 ? out : undefined;
};

/** RESO `AssociationFeeFrequency` → payments a year. */
const PER_YEAR: Record<string, number> = {
  annually: 1,
  'semi-annually': 2,
  quarterly: 4,
  'bi-monthly': 6,
  monthly: 12,
  'semi-monthly': 24,
  'bi-weekly': 26,
  weekly: 52,
};

function levelOf(row: Row, beds: string, full: string, half: string) {
  const out = {
    beds: whole(row, beds),
    fullBaths: whole(row, full),
    halfBaths: whole(row, half),
  };
  // A floor with nothing on it is not a floor worth a row.
  return (out.beds ?? 0) + (out.fullBaths ?? 0) + (out.halfBaths ?? 0) > 0 ? prune(out) : undefined;
}

/** Drop `undefined` members, so the stored object carries only what is known. */
function prune<T extends Record<string, unknown>>(obj: T): T {
  return Object.fromEntries(Object.entries(obj).filter(([, v]) => v !== undefined)) as T;
}
const orNone = <T extends Record<string, unknown>>(obj: T): T | undefined => {
  const p = prune(obj);
  return Object.keys(p).length > 0 ? p : undefined;
};

/**
 * A Bridge Property row → the facts to store. Reads by RESO / FMLS field
 * name; a field the dataset does not carry simply yields nothing.
 */
export function homeDetailsFromReso(row: Row): HomeDetails {
  // `MainLevelBathrooms` is the floor's full baths; its half baths are FMLS's own field.
  const levels = orNone({
    upper: levelOf(
      row,
      'FMLS_UpperLevelBedrooms',
      'FMLS_UpperLevelFullBathrooms',
      'FMLS_UpperLevelHalfBathrooms',
    ),
    main: levelOf(row, 'MainLevelBedrooms', 'MainLevelBathrooms', 'FMLS_MainLevelHalfBathrooms'),
    lower: levelOf(
      row,
      'FMLS_LowerLevelBedrooms',
      'FMLS_LowerLevelFullBathrooms',
      'FMLS_LowerLevelHalfBathrooms',
    ),
  });

  const aYear = (fee: string, frequency: string): number | undefined => {
    const each = positive(row, fee);
    const times = PER_YEAR[text(row, frequency)?.toLowerCase() ?? ''];
    return each !== undefined && times !== undefined ? each * times : undefined;
  };
  const hoa =
    row.AssociationYN === false
      ? { none: true as const }
      : orNone({
          annualUsd:
            positive(row, 'AssociationFee') === undefined
              ? aYear('AssociationFee2', 'AssociationFee2Frequency')
              : aYear('AssociationFee', 'AssociationFeeFrequency'),
          includes: items(row, 'AssociationFeeIncludes'),
          initiationFeeUsd: positive(row, 'FMLS_InitiationFee'),
          rentRestrictions:
            typeof row.FMLS_AssociationRentRestrictionsYN === 'boolean'
              ? row.FMLS_AssociationRentRestrictionsYN
              : undefined,
        });

  const features = orNone(
    Object.fromEntries(FEATURE_KEYS.map((key) => [key, items(row, FEATURE_FIELDS[key])])),
  );

  const tour = text(row, 'FMLS_VirtualTourURLUnbranded2') ?? text(row, 'VirtualTourURLUnbranded');
  const taxYear = whole(row, 'TaxYear');
  const fireplaces = whole(row, 'FireplacesTotal');

  const details = prune({
    status: text(row, 'StandardStatus'),
    kind: KIND[text(row, 'PropertySubType') ?? ''],
    activeAdult: has(items(row, 'FMLS_SpecialCircumstances'), /^active adult/i)
      ? (true as const)
      : undefined,
    listedOn: day(row, 'ListingContractDate'),
    originalPrice: positive(row, 'OriginalListPrice'),
    previousPrice: positive(row, 'PreviousListPrice'),
    priceChangedOn: day(row, 'PriceChangeTimestamp'),
    daysOnMarket: whole(row, 'DaysOnMarket'),
    bathsFull: whole(row, 'BathroomsFull'),
    bathsHalf: whole(row, 'BathroomsHalf'),
    levels,
    aboveGradeSqft: positive(row, 'AboveGradeFinishedArea'),
    belowGradeSqft: positive(row, 'BelowGradeFinishedArea'),
    taxAnnualUsd: positive(row, 'TaxAnnualAmount'),
    taxYear: taxYear !== undefined && taxYear > 1900 ? taxYear : undefined,
    hoa,
    garageSpaces: positive(row, 'GarageSpaces'),
    fireplaces: fireplaces !== undefined && fireplaces > 0 ? fireplaces : undefined,
    privatePool: row.PoolPrivateYN === true ? (true as const) : undefined,
    features,
    schools: orNone({
      elementary: text(row, 'ElementarySchool'),
      middle: text(row, 'MiddleOrJuniorSchool'),
      high: text(row, 'HighSchool'),
    }),
    subdivision: text(row, 'SubdivisionName'),
    communityFeatures: items(row, 'CommunityFeatures'),
    communityUnits: positive(row, 'NumberOfUnitsInCommunity'),
    agentPhone: text(row, 'ListAgentDirectPhone'),
    officePhone: text(row, 'ListOfficePhone'),
    virtualTourUrl: tour?.startsWith('https://') ? tour : undefined,
  });
  // One field out of shape must not cost the listing the rest: keep what parses.
  const parsed = homeDetailsSchema.safeParse(details);
  if (parsed.success) return parsed.data;
  const bad = new Set(parsed.error.issues.map((issue) => String(issue.path[0])));
  return homeDetailsSchema.parse(
    Object.fromEntries(Object.entries(details).filter(([key]) => !bad.has(key))),
  );
}

/** At most this many on a card. */
export const MAX_HIGHLIGHTS = 3;

const has = (values: readonly string[] | undefined, pattern: RegExp) =>
  values?.some((v) => pattern.test(v)) ?? false;

/**
 * Up to three things worth a line on the card, by fixed rules over the
 * structured fields, in this order. No model reads anything.
 */
export function homeHighlights(home: HomeDetails): string[] {
  const f = home.features ?? {};
  const oneLevel = f.stories?.length === 1 && /^one$/i.test(f.stories[0] ?? '');
  const garage = home.garageSpaces !== undefined ? Math.floor(home.garageSpaces) : 0;
  const out: string[] = [];
  const add = (when: boolean, label: string) => {
    if (when) out.push(label);
  };
  add(has(f.condition, /new construction/i), 'New construction');
  if (has(f.bedroom, /(master|primary) on main/i)) out.push('Primary on main');
  else add(!oneLevel && (home.levels?.main?.beds ?? 0) > 0, 'Bedroom on main');
  add(oneLevel, 'Single-level living');
  add(has(f.basement, /finished/i) && !has(f.basement, /^unfinished$/i), 'Finished basement');
  add(home.privatePool === true, 'Private pool');
  add(garage >= 3, `${garage}-car garage`);
  add(f.waterfront !== undefined, 'Waterfront');
  add(f.fencing !== undefined, 'Fenced yard');
  add(home.fireplaces !== undefined, 'Fireplace');
  add(garage === 2, '2-car garage');
  return out.slice(0, MAX_HIGHLIGHTS);
}

/** What a home is asked for in Filters, beside its numbers and its kind (phase1651). */
export const HOME_TRAITS = [
  'mainBedroom',
  'oneLevel',
  'basement',
  'garage3',
  'ownPool',
  'new',
  'gated',
] as const;
export type HomeTrait = (typeof HOME_TRAITS)[number];

/** The ones a home has, by what its listing says now. */
export function homeTraits(home: HomeDetails): HomeTrait[] {
  const f = home.features ?? {};
  const has: Record<HomeTrait, boolean> = {
    mainBedroom: (home.levels?.main?.beds ?? 0) >= 1,
    oneLevel: f.stories?.length === 1 && /^one$/i.test(f.stories[0] ?? ''),
    basement: f.basement?.some((v) => !NO_BASEMENT.test(v)) ?? false,
    garage3: (home.garageSpaces ?? 0) >= 3,
    // A condo's listing ticks the building's pool as its own, and a house's may
    // tick the community's: one is the house's where the listing says private,
    // or describes a pool and names none that is shared.
    ownPool:
      home.kind === 'house' &&
      (home.privatePool === true ||
        (f.pool !== undefined && !home.communityFeatures?.some((v) => /^pool/i.test(v)))),
    new:
      f.condition?.some((v) => /^(new construction|under construction|to be built)$/i.test(v)) ??
      false,
    gated: home.communityFeatures?.some((v) => /gated/i.test(v)) ?? false,
  };
  return HOME_TRAITS.filter((t) => has[t]);
}
