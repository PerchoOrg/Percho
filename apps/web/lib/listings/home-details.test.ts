import { describe, expect, it } from 'vitest';
import { homeDetailsFromReso, homeHighlights, homeTraits, parseHomeDetails } from './home-details';

/** A made-up row in the feed's field names — not a listing. */
const ROW = {
  StandardStatus: 'Active',
  ListingContractDate: '2026-11-20',
  OriginalListPrice: 749000,
  PreviousListPrice: 749000,
  PriceChangeTimestamp: '2026-11-28T15:04:05.000Z',
  DaysOnMarket: 12,
  BathroomsFull: 3,
  BathroomsHalf: 1,
  MainLevelBedrooms: 1,
  MainLevelBathrooms: 1,
  FMLS_MainLevelHalfBathrooms: 1,
  FMLS_UpperLevelBedrooms: 3,
  FMLS_UpperLevelFullBathrooms: 2,
  FMLS_UpperLevelHalfBathrooms: 0,
  FMLS_LowerLevelBedrooms: 0,
  FMLS_LowerLevelFullBathrooms: 0,
  FMLS_LowerLevelHalfBathrooms: 0,
  AboveGradeFinishedArea: 2910,
  BelowGradeFinishedArea: 0,
  TaxAnnualAmount: 7848,
  TaxYear: 2026,
  AssociationYN: true,
  AssociationFee: 550,
  AssociationFeeFrequency: 'Quarterly',
  AssociationFeeIncludes: ['Swim', 'Tennis', 'None'],
  FMLS_InitiationFee: 1500,
  FMLS_AssociationRentRestrictionsYN: false,
  GarageSpaces: 3,
  FireplacesTotal: 2,
  PoolPrivateYN: false,
  RoomKitchenFeatures: ['Kitchen Island', ' Stone Counters ', 'Kitchen Island'],
  RoomBedroomFeatures: ['Master on Main'],
  Basement: ['Finished', 'Daylight'],
  Fencing: ['None'],
  Levels: ['Two'],
  PropertyCondition: ['Resale'],
  ElementarySchool: 'Sample',
  MiddleOrJuniorSchool: 'Sample Middle',
  HighSchool: '',
  SubdivisionName: 'Edinburgh',
  CommunityFeatures: ['Pool', 'Tennis Court(s)'],
  NumberOfUnitsInCommunity: 214,
  ListAgentDirectPhone: '770-555-0100',
  ListOfficePhone: '770-555-0199',
  FMLS_VirtualTourURLUnbranded2: 'https://example.com/tour',
  LockBoxType: ['Supra'],
};

describe('homeDetailsFromReso', () => {
  const home = homeDetailsFromReso(ROW);

  it('keeps what the listing says and nothing it left empty', () => {
    expect(home.listedOn).toBe('2026-11-20');
    expect(home.priceChangedOn).toBe('2026-11-28');
    expect(home.belowGradeSqft).toBeUndefined();
    expect(home.privatePool).toBeUndefined();
    expect(home.schools).toEqual({ elementary: 'Sample', middle: 'Sample Middle' });
    expect(home.features?.fencing).toBeUndefined();
  });

  it('reads each floor, and leaves out a floor with nothing on it', () => {
    expect(home.levels).toEqual({
      upper: { beds: 3, fullBaths: 2, halfBaths: 0 },
      main: { beds: 1, fullBaths: 1, halfBaths: 1 },
    });
  });

  it('brings the HOA fee to a year by its frequency', () => {
    expect(home.hoa).toEqual({
      annualUsd: 2200,
      includes: ['Swim', 'Tennis'],
      initiationFeeUsd: 1500,
      rentRestrictions: false,
    });
  });

  it('says there is no HOA when the listing says there is none', () => {
    expect(homeDetailsFromReso({ ...ROW, AssociationYN: false }).hoa).toEqual({ none: true });
  });

  it('takes the second fee only where the first is empty, and never adds them', () => {
    const second = { AssociationFee2: 90, AssociationFee2Frequency: 'Monthly' };
    expect(homeDetailsFromReso({ ...ROW, ...second }).hoa?.annualUsd).toBe(2200);
    expect(homeDetailsFromReso({ ...ROW, ...second, AssociationFee: 0 }).hoa?.annualUsd).toBe(1080);
    expect(homeDetailsFromReso({ ...ROW, ...second, AssociationYN: false }).hoa).toEqual({
      none: true,
    });
  });

  it('says what kind of home it is, and when its community is 55+', () => {
    const kind = (PropertySubType: string) => homeDetailsFromReso({ PropertySubType }).kind;
    expect(kind('Single Family Residence')).toBe('house');
    expect(kind('Townhouse')).toBe('townhome');
    expect(kind('Condominium')).toBe('condo');
    expect(kind('Mobile Home')).toBeUndefined();
    const special = (values: string[]) =>
      homeDetailsFromReso({ FMLS_SpecialCircumstances: values }).activeAdult;
    expect(special(['Sold As/Is', 'Active Adult Community'])).toBe(true);
    expect(special(['None'])).toBeUndefined();
  });

  it('leaves the fee out when its frequency is not one it knows', () => {
    expect(
      homeDetailsFromReso({ ...ROW, AssociationFeeFrequency: 'Seasonal' }).hoa?.annualUsd,
    ).toBeUndefined();
  });

  it('trims feature lists and drops repeats and "None"', () => {
    expect(home.features?.kitchen).toEqual(['Kitchen Island', 'Stone Counters']);
  });

  it('never copies an agent-only field', () => {
    expect(JSON.stringify(home)).not.toContain('Supra');
  });

  it('takes an https tour link only', () => {
    expect(home.virtualTourUrl).toBe('https://example.com/tour');
    expect(
      homeDetailsFromReso({ ...ROW, FMLS_VirtualTourURLUnbranded2: 'http://example.com/t' })
        .virtualTourUrl,
    ).toBeUndefined();
  });

  it('survives a row with none of the fields', () => {
    expect(homeDetailsFromReso({})).toEqual({});
  });

  it('round-trips through the stored shape', () => {
    expect(parseHomeDetails(JSON.parse(JSON.stringify(home)))).toEqual(home);
    expect(parseHomeDetails({ taxAnnualUsd: 'lots' })).toBeUndefined();
    expect(parseHomeDetails(null)).toBeUndefined();
  });
});

describe('homeHighlights', () => {
  it('names up to three, in the rule order', () => {
    expect(homeHighlights(homeDetailsFromReso(ROW))).toEqual([
      'Primary on main',
      'Finished basement',
      '3-car garage',
    ]);
  });

  it('says a bedroom on main when the listing does not call it the primary', () => {
    expect(homeHighlights(homeDetailsFromReso({ ...ROW, RoomBedroomFeatures: [] }))[0]).toBe(
      'Bedroom on main',
    );
  });

  it('does not call an unfinished basement finished', () => {
    expect(
      homeHighlights(homeDetailsFromReso({ ...ROW, Basement: ['Unfinished', 'Daylight'] })),
    ).not.toContain('Finished basement');
  });

  it('reads a one-level home as that, not as a bedroom on main', () => {
    expect(
      homeHighlights(
        homeDetailsFromReso({ MainLevelBedrooms: 3, Levels: ['One'], GarageSpaces: 2 }),
      ),
    ).toEqual(['Single-level living', '2-car garage']);
  });

  it('is empty for a home with nothing to say', () => {
    expect(homeHighlights({})).toEqual([]);
  });
});

describe('homeTraits', () => {
  const traits = (over: Record<string, unknown>) =>
    homeTraits(homeDetailsFromReso({ PropertySubType: 'Single Family Residence', ...over }));

  it('reads what a listing says', () => {
    expect(
      traits({
        MainLevelBedrooms: 1,
        Levels: ['One'],
        Basement: ['Daylight'],
        GarageSpaces: 3,
        PropertyCondition: ['Under Construction'],
        CommunityFeatures: ['Gated', 'Pool'],
      }),
    ).toEqual(['mainBedroom', 'oneLevel', 'basement', 'garage3', 'new', 'gated']);
  });

  it('takes no basement from a slab or a crawl space, nor one level from a floor of two', () => {
    expect(traits({ Basement: ['Crawl Space'], Levels: ['Two'] })).toEqual([]);
  });

  it('calls a pool the house’s own only where it is', () => {
    const pool = { PoolFeatures: ['In Ground'] };
    expect(traits(pool)).toEqual(['ownPool']);
    expect(traits({ ...pool, CommunityFeatures: ['Pool'] })).toEqual([]);
    expect(traits({ ...pool, CommunityFeatures: ['Pool'], PoolPrivateYN: true })).toEqual([
      'ownPool',
    ]);
    expect(traits({ ...pool, PropertySubType: 'Condominium', PoolPrivateYN: true })).toEqual([]);
  });
});
