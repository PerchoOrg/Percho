import { describe, expect, it } from 'vitest';
import {
  CLOSE_UP_DROP_REASON,
  NOT_THE_DOG_PARK_DROP_REASON,
  OTHER_SCHOOL_DROP_REASON,
  SIGN_DROP_REASON,
  THROUGH_A_NET_DROP_REASON,
  aroundNotThePlace,
  isNotOwnPlace,
  isSignOfPlace,
  namesAnotherSchool,
  pinsLeftOn,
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
  it("drops a café's inside under a park's name, not a park seen from its pavilion", () => {
    expect(
      aroundNotThePlace(
        'interior of a cozy neighborhood coffee shop with exposed brick and window seating',
        'Harmony Park',
      ),
    ).toBe("a shop's inside under a park's name");
    expect(
      aroundNotThePlace(
        'A view from inside a park pavilion looking out onto the lawn.',
        'Oakhurst Park',
      ),
    ).toBeNull();
    expect(aroundNotThePlace('interior of a cozy coffee shop', 'Oakview Coffee')).toBeNull();
  });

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

describe('pinsLeftOn (phase1576)', () => {
  it('drops a photo whose map pin would not come out', () => {
    expect(pinsLeftOn({ pins_removed: 1, pins_left: 1 })).toBe(true);
    expect(pinsLeftOn({ pins_removed: 0, pins_left: 1, pins_error: 'no LaMa' })).toBe(true);
  });
  it('keeps one cleaned, and one never carrying a pin', () => {
    expect(pinsLeftOn({ pins_removed: 2 })).toBe(false);
    expect(pinsLeftOn({ width: 3200 })).toBe(false);
    expect(pinsLeftOn(null)).toBe(false);
  });
});

describe('aroundNotThePlace — another school, a playground as the dog park (phase1052)', () => {
  it("drops the triage's school photos of another school", () => {
    const cases: Array<[string, string]> = [
      [
        'Milton High School',
        'Exterior facade of Cambridge High School featuring red brick construction.',
      ],
      [
        'Woodstock High School',
        'Exterior view of the River Ridge High School entrance and parking area.',
      ],
      [
        'Marietta High School',
        'Exterior view of the Lassiter High School entrance and theater building.',
      ],
      [
        'Northwestern Middle School',
        'Exterior view of Milton High School, showing the neoclassical main building.',
      ],
      [
        'Roswell High School',
        'Aerial view of the Goddard-Roswell high school football stadium, known as the Wool Bowl.',
      ],
    ];
    for (const [place, description] of cases)
      expect(aroundNotThePlace(description, place)).toBe(OTHER_SCHOOL_DROP_REASON);
  });

  it('keeps the school under another form of its own name', () => {
    expect(
      namesAnotherSchool(
        'Exterior view of the entrance to Florine Dial Johnston Elementary School',
        'Johnston Elementary School',
      ),
    ).toBe(false);
    expect(
      namesAnotherSchool('Long hallway inside McConnell Middle School', 'Mc Connell Middle School'),
    ).toBe(false);
    expect(
      namesAnotherSchool(
        "Signage for Poole's Mill Elementary School",
        'Pooles Mill Elementary School',
      ),
    ).toBe(false);
    expect(
      namesAnotherSchool(
        'Front entrance of Dawson County Middle School',
        'Dawson County Junior High School',
      ),
    ).toBe(false);
    expect(
      namesAnotherSchool(
        'The outdoor marquee at M.A. Teasley Middle School',
        'Teasley Middle School',
      ),
    ).toBe(false);
    expect(namesAnotherSchool('Aerial view of a school campus', 'Milton High School')).toBe(false);
  });

  it('tells a high school from the middle school of the same name', () => {
    expect(namesAnotherSchool('Front of Mill Creek Middle School', 'Mill Creek High School')).toBe(
      true,
    );
  });

  it("drops a dog park's playground", () => {
    expect(
      aroundNotThePlace(
        'A green and tan playground structure situated behind a wooden fence with trees.',
        'Pitner Road Dog Park',
      ),
    ).toBe(NOT_THE_DOG_PARK_DROP_REASON);
    expect(
      aroundNotThePlace('Two dogs playing on the agility equipment', 'Pitner Road Dog Park'),
    ).toBeNull();
    expect(aroundNotThePlace('A colorful playground structure', 'Wills Park')).toBeNull();
  });
});
