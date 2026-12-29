import { describe, expect, it } from 'vitest';
import { mobileFeedbackSchema } from './mobile-feedback';

const INSTALL = '646ff814-8927-427d-9a7e-43cb1d89d1fe';
const PLACE = '0b1e636e-5ea6-4a59-9d36-12f2c32eb7aa';
const base = { installId: INSTALL, kind: 'idea', body: 'Drive time to the airport', screen: 'you' };

describe('mobileFeedbackSchema', () => {
  it('takes a bare message and defaults to no screenshots', () => {
    const f = mobileFeedbackSchema.parse(base);
    expect(f.screenshots).toEqual([]);
    expect(f.email).toBeUndefined();
  });

  it('trims the message and refuses one that is only spaces', () => {
    expect(mobileFeedbackSchema.parse({ ...base, body: '  hi  ' }).body).toBe('hi');
    expect(mobileFeedbackSchema.safeParse({ ...base, body: '   ' }).success).toBe(false);
  });

  it('refuses a typed reply address that is not an email', () => {
    expect(mobileFeedbackSchema.safeParse({ ...base, email: 'alex' }).success).toBe(false);
    expect(mobileFeedbackSchema.parse({ ...base, email: ' a@b.co ' }).email).toBe('a@b.co');
  });

  it('takes at most three screenshots, images only', () => {
    const shot = { mime: 'image/png' };
    expect(
      mobileFeedbackSchema.safeParse({ ...base, screenshots: [shot, shot, shot] }).success,
    ).toBe(true);
    expect(
      mobileFeedbackSchema.safeParse({ ...base, screenshots: [shot, shot, shot, shot] }).success,
    ).toBe(false);
    expect(
      mobileFeedbackSchema.safeParse({ ...base, screenshots: [{ mime: 'video/mp4' }] }).success,
    ).toBe(false);
  });

  it('names a community or a city, never both', () => {
    const page = { ...base, kind: 'problem', screen: 'community', communityId: PLACE };
    expect(mobileFeedbackSchema.safeParse(page).success).toBe(true);
    expect(mobileFeedbackSchema.safeParse({ ...page, cityId: PLACE }).success).toBe(false);
  });

  it('takes an area, and never beside another place', () => {
    const page = { ...base, kind: 'problem', screen: 'area', areaId: PLACE };
    expect(mobileFeedbackSchema.parse(page).areaId).toBe(PLACE);
    expect(mobileFeedbackSchema.safeParse({ ...page, cityId: PLACE }).success).toBe(false);
    expect(mobileFeedbackSchema.safeParse({ ...page, communityId: PLACE }).success).toBe(false);
    expect(mobileFeedbackSchema.safeParse({ ...page, areaId: 'greater-atlanta-ga' }).success).toBe(
      false,
    );
  });

  it('refuses a kind or an entry it does not know', () => {
    expect(mobileFeedbackSchema.safeParse({ ...base, kind: 'praise' }).success).toBe(false);
    expect(mobileFeedbackSchema.safeParse({ ...base, screen: 'feed' }).success).toBe(false);
  });
});
