import { fmlsStatusLabel } from '@percho/shared/fmls';
import { describe, expect, it } from 'vitest';
import {
  type BridgeListingRow,
  decideRefresh,
  feedFieldsFromBridge,
  heldStatus,
} from './listing-refresh';

const row = (over: Partial<BridgeListingRow> = {}): BridgeListingRow => ({
  ListingKey: 'abc123',
  ListingId: '7866306',
  StandardStatus: 'Active',
  InternetEntireListingDisplayYN: true,
  InternetAddressDisplayYN: true,
  UnparsedAddress: '914 Meadow Club Court',
  City: 'Suwanee',
  CountyOrParish: 'Gwinnett - GA',
  StateOrProvince: 'GA',
  PostalCode: '30024',
  Latitude: 34.05,
  Longitude: -84.07,
  ListPrice: 1_100_000,
  BedroomsTotal: 5,
  BathroomsTotalInteger: 5,
  BathroomsFull: 4,
  LivingArea: 4200,
  BuildingAreaTotal: 0,
  YearBuilt: 2004,
  LotSizeAcres: 0.42,
  PublicRemarks: '  A home on the green.  ',
  ListAgentFullName: 'Pat Agent',
  ListOfficeName: 'Some Realty',
  Media: null,
  ...over,
});

describe('decideRefresh', () => {
  it('updates an Active, displayable listing from the feed', () => {
    const d = decideRefresh(row({ ListPrice: 1_050_000 }));
    expect(d.action).toBe('update');
    if (d.action !== 'update') return;
    expect(d.fields.price).toBe(1_050_000);
    expect(d.fields.description).toEqual(['A home on the green.']);
    expect(d.fields.mls_number).toBe('7866306');
    expect(d.fields.home_details.status).toBe('Active');
  });

  it.each(['Active Under Contract', 'Pending'])(
    'keeps %s, its status in home_details for the card to mark',
    (status) => {
      const d = decideRefresh(row({ StandardStatus: status }));
      expect(d.action).toBe('update');
      if (d.action !== 'update') return;
      expect(d.fields.home_details.status).toBe(status);
      expect(fmlsStatusLabel(d.fields.home_details.status)).toBeDefined();
      expect(d.fields.description).toEqual(['A home on the green.']);
    },
  );

  it('marks nothing on a plain Active home, and only the two kept statuses', () => {
    expect(fmlsStatusLabel('Active')).toBeUndefined();
    expect(fmlsStatusLabel('Pending')).toBe('Pending');
    expect(fmlsStatusLabel('Active Under Contract')).toBe('Under contract');
    expect(fmlsStatusLabel('Closed')).toBeUndefined();
    expect(fmlsStatusLabel(null)).toBeUndefined();
  });

  it.each(['Hold', 'Closed', 'Expired', 'Withdrawn', 'Canceled', 'Coming Soon', null])(
    'withdraws status %s',
    (status) => {
      expect(decideRefresh(row({ StandardStatus: status }))).toEqual({
        action: 'withdraw',
        reason: `status ${status ?? 'unknown'}`,
      });
    },
  );

  it('withdraws a listing the feed no longer has', () => {
    expect(decideRefresh(null)).toEqual({
      action: 'withdraw',
      reason: 'no longer in the FMLS feed',
    });
  });

  it.each([false, null])('withdraws when a display flag is %s, whatever the status', (flag) => {
    expect(decideRefresh(row({ InternetEntireListingDisplayYN: flag })).action).toBe('withdraw');
    expect(decideRefresh(row({ InternetAddressDisplayYN: flag })).action).toBe('withdraw');
  });
});

describe('feedFieldsFromBridge', () => {
  it('reads zero areas and prices as unknown, and falls back for the agent', () => {
    const f = feedFieldsFromBridge(
      row({ ListPrice: 0, LivingArea: 0, BuildingAreaTotal: 3900, ListAgentFullName: null }),
      null,
    );
    expect(f.price).toBeNull();
    expect(f.sqft).toBe(3900);
    expect(f.external_agent_name).toBe('Some Realty');
    expect(f.lot_size).toBe('0.42 acres');
  });

  it('adds the two finished areas where the total is empty', () => {
    const empty = { LivingArea: null, BuildingAreaTotal: 0 };
    const areas = { AboveGradeFinishedArea: 2900, BelowGradeFinishedArea: 800 };
    expect(feedFieldsFromBridge(row({ ...empty, ...areas }), null).sqft).toBe(3700);
    expect(feedFieldsFromBridge(row({ ...areas }), null).sqft).toBe(4200);
    expect(feedFieldsFromBridge(row(empty), null).sqft).toBeNull();
  });

  it('carries no address or position — a refresh never moves a listing', () => {
    const f = feedFieldsFromBridge(row(), null);
    for (const k of ['address', 'city', 'state', 'zip', 'lat', 'lng']) {
      expect(f).not.toHaveProperty(k);
    }
  });
});

describe('heldStatus', () => {
  it('holds a home under contract apart until it is for sale', () => {
    expect(heldStatus(null, 'Pending')).toBe('pending');
    expect(heldStatus('pending', 'Active Under Contract')).toBe('pending');
    expect(heldStatus('pending', 'Active')).toBe('active');
    expect(heldStatus(null, 'Active')).toBe('active');
  });

  it('leaves a home already for sale here as it was when it goes under contract', () => {
    expect(heldStatus('active', 'Pending')).toBe('active');
  });
});
