import { describe, expect, it } from 'vitest';
import {
  CLOSE_UP_DROP_REASON,
  SIGN_DROP_REASON,
  THROUGH_A_NET_DROP_REASON,
  aroundNotThePlace,
  isNotOwnPlace,
  isSignOfPlace,
  wordsLeftOn,
} from './shots';

describe('isSignOfPlace (phase1030)', () => {
  it("drops a sign that is the photo's subject", () => {
    // Chateau Elan's shot 9, the owner's 「不要第九的标牌」.
    expect(
      isSignOfPlace('The entrance sign for Duncan Creek Park located on Braselton Highway.'),
    ).toBe(true);
    expect(isSignOfPlace('Historical marker for the Hoschton train depot')).toBe(true);
    expect(isSignOfPlace('A scoreboard at Archer High School at night')).toBe(true);
    expect(isSignOfPlace('Welcome signage at the park entrance')).toBe(true);
  });

  it('keeps a place with a sign in it', () => {
    expect(isSignOfPlace('A covered pavilion beside the lake with the park sign in front')).toBe(
      false,
    );
    expect(
      isSignOfPlace('Brick facade of Mill Creek High School with its name above the doors'),
    ).toBe(false);
    expect(isSignOfPlace('Skate park with ramps and a basketball court')).toBe(false);
    expect(isSignOfPlace(undefined)).toBe(false);
  });
});

describe('aroundNotThePlace (phase1031)', () => {
  it("drops the batch-1 board's close-up and the field behind a net", () => {
    expect(
      aroundNotThePlace(
        'A close-up of a tabletop covered in a collage of vintage cassette album art.',
      ),
    ).toBe(CLOSE_UP_DROP_REASON);
    expect(
      aroundNotThePlace(
        'Panoramic view of a baseball field at Etowah High School seen through protective netting.',
      ),
    ).toBe(THROUGH_A_NET_DROP_REASON);
    expect(aroundNotThePlace('The outdoor marquee sign at M.A. Teasley Middle School.')).toBe(
      SIGN_DROP_REASON,
    );
  });

  it('keeps a place shown whole', () => {
    expect(aroundNotThePlace('Baseball field at Etowah High School under a clear sky')).toBeNull();
    expect(aroundNotThePlace('Fenced dog park with shade trees')).toBeNull();
    expect(aroundNotThePlace(undefined)).toBeNull();
  });
});

describe('isNotOwnPlace — a shop in the community act (phase1031)', () => {
  it("drops Hamilton Mill's lawn mowers for sale", () => {
    expect(
      isNotOwnPlace({
        primary_category: 'other',
        description:
          'Row of zero-turn lawn mowers displayed for sale outside a retail store at night',
      }),
    ).toBe(true);
  });
  it('keeps the community green', () => {
    expect(
      isNotOwnPlace({
        primary_category: 'landscape',
        description: 'Open green space beside the clubhouse',
      }),
    ).toBe(false);
  });
});

describe('wordsLeftOn (phase1031)', () => {
  it('drops a photo whose words were too large to take out', () => {
    expect(
      wordsLeftOn({
        text_removed: {
          crop: null,
          painted: 0,
          skipped: 'words cover 23% of the frame — too much to paint',
        },
      }),
    ).toBe(true);
  });
  it('keeps one cleaned, and one never carrying words', () => {
    expect(wordsLeftOn({ text_removed: { crop: [120, 1000], painted: 1, skipped: null } })).toBe(
      false,
    );
    expect(wordsLeftOn({ width: 3200 })).toBe(false);
    expect(wordsLeftOn(null)).toBe(false);
  });
});
