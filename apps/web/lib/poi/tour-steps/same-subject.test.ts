import { describe, expect, it } from 'vitest';
import { namesOtherPlace, sameSubject } from './shots';

describe('sameSubject', () => {
  it('sees the entrance monument shot twice (Suwanee Green)', () => {
    expect(
      sameSubject(
        "Stone entrance monument with the 'Suwanee Green' community sign and flowers",
        "Stone entrance monument with the 'Suwanee Green' community sign framed by porches",
      ),
    ).toBe(true);
  });

  it('sees one taqueria front from two contributors', () => {
    expect(
      sameSubject(
        'Exterior view of Tequila Mama taqueria, featuring a grey multi-story building',
        'Storefront facade of Tequila Mama Taqueria with an employee at the door',
      ),
    ).toBe(true);
  });

  it("does not take the place's own name for its subject", () => {
    expect(
      sameSubject(
        'Exterior facade of Lambert High School featuring a brick entrance',
        'The cafeteria of Lambert High School featuring rows of tables',
        'Lambert High School',
      ),
    ).toBe(false);
    expect(
      sameSubject(
        "Stone entrance monument with the 'Suwanee Green' community sign",
        "Stone entrance monument with the 'Suwanee Green' community sign and flowers",
        'Suwanee Green',
      ),
    ).toBe(true);
  });

  it('keeps two different things at one place apart', () => {
    expect(
      sameSubject(
        'Aerial view of the North Gwinnett High School football field and track',
        'High school football game in progress at North Gwinnett High School',
      ),
    ).toBe(false);
    expect(sameSubject('Aerial view of a lake', 'Aerial view of a park')).toBe(false);
    expect(
      sameSubject(
        'A wooden pier leading to a covered pavilion overlooking a calm lake',
        'A view of the pond at Sims Lake Park featuring four turtles',
      ),
    ).toBe(false);
  });

  it('says nothing without descriptions', () => {
    expect(sameSubject(undefined, 'Stone entrance monument')).toBe(false);
  });
});

describe('namesOtherPlace', () => {
  it("drops the town's park from a community's act", () => {
    expect(
      namesOtherPlace(
        'Signage for Martin Farm Park along the Suwanee Creek Greenway',
        'Suwanee Green',
      ),
    ).toBe(true);
    expect(
      namesOtherPlace(
        'Aerial view of a community village center featuring Cumming City Center lawn',
        'Palisades at Sawnee Village',
      ),
    ).toBe(true);
  });

  it("keeps the community's own places", () => {
    expect(
      namesOtherPlace(
        'Aerial view of a community clubhouse and adjacent playground at Palisades at Sawnee Village',
        'Palisades at Sawnee Village',
      ),
    ).toBe(false);
    expect(namesOtherPlace('Resort-style pool at the Great Sky Amenity Center', 'Great Sky')).toBe(
      false,
    );
    expect(
      namesOtherPlace(
        'Exterior view of the Sterling on the Lake Sales Center, a Craftsman-style building',
        'Sterling on the Lake',
      ),
    ).toBe(false);
    expect(
      namesOtherPlace('A children’s playground with a wooden play structure', 'Suwanee Green'),
    ).toBe(false);
  });
});
