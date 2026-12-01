import { describe, expect, it } from 'vitest';
import { ContributionCreate } from '../contributions';

const photo = { kind: 'photo', mime: 'image/jpeg', bytes: 1000 };

describe('ContributionCreate', () => {
  it('takes items, a name or none, and the words searched', () => {
    const parsed = ContributionCreate.parse({
      rightsConfirmed: true,
      items: [photo],
      creditName: '  Dana  ',
      q: 'Hamilton Commons',
    });
    expect(parsed).toMatchObject({ creditName: 'Dana', q: 'hamilton commons' });
    expect(
      ContributionCreate.safeParse({ rightsConfirmed: true, items: [photo], creditName: null })
        .success,
    ).toBe(true);
  });

  it('refuses without the rights line or without items', () => {
    expect(ContributionCreate.safeParse({ items: [photo], creditName: null }).success).toBe(false);
    expect(
      ContributionCreate.safeParse({ rightsConfirmed: true, items: [], creditName: null }).success,
    ).toBe(false);
  });

  it('refuses a one-letter name', () => {
    expect(
      ContributionCreate.safeParse({ rightsConfirmed: true, items: [photo], creditName: 'D' })
        .success,
    ).toBe(false);
  });
});
