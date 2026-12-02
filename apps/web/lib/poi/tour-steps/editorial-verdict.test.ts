import { describe, expect, it } from 'vitest';
import { EDITORIAL_DROP_REASON, initialVerdict } from './shots';

const photo = (tags: Record<string, unknown>, source?: string) => ({
  ai_tags: { description: 'x', usable: true, residential_scope: 'none', ...tags },
  width_px: 1920,
  height_px: 1080,
  storage_path: 'poi/x/y.jpg',
  ...(source ? { source } : {}),
});

describe('initialVerdict — the editorial rejects', () => {
  it('drops food and drink close-ups', () => {
    expect(initialVerdict(photo({ primary_category: 'food' }))).toEqual({
      ok: false,
      reason: EDITORIAL_DROP_REASON,
    });
  });

  it('drops the inside of a business', () => {
    expect(initialVerdict(photo({ primary_category: 'interior' }))).toEqual({
      ok: false,
      reason: EDITORIAL_DROP_REASON,
    });
  });

  it('drops a dog, whatever the category', () => {
    expect(
      initialVerdict(photo({ primary_category: 'landscape', description: 'a dog on the trail' })),
    ).toEqual({ ok: false, reason: EDITORIAL_DROP_REASON });
  });

  it('keeps storefronts, landscapes and words that only contain "cat"', () => {
    expect(initialVerdict(photo({ primary_category: 'storefront' }))).toEqual({ ok: true });
    expect(
      initialVerdict(photo({ primary_category: 'landscape', description: 'Catawba trail' })),
    ).toEqual({ ok: true });
  });

  it('drops logos and event flyers, keeps signs that merely show one', () => {
    for (const description of [
      'Logo for Tutu School, a dance studio for children.',
      "A digital flyer or announcement for a 'Letters to Santa' event.",
      'A poster for the summer concert series.',
      "Trader Joe's logo on a black background",
      "The Trader Joe's logo in red text against a black background.",
    ]) {
      expect(initialVerdict(photo({ primary_category: 'signage', description }))).toEqual({
        ok: false,
        reason: EDITORIAL_DROP_REASON,
      });
    }
    for (const description of [
      'A welcoming sign at Harvest Farm with the park logo in the center.',
      'Bus stop shelter with a movie poster advertisement.',
      'Stone entrance sign for Little Mulberry Park.',
      'Brick entrance wall with the community logo and a fountain.',
      'A storefront sign with the Kroger logo above the doors.',
    ]) {
      expect(initialVerdict(photo({ primary_category: 'signage', description }))).toEqual({
        ok: true,
      });
    }
  });

  it("leaves an agent's own upload alone", () => {
    expect(initialVerdict(photo({ primary_category: 'interior' }, 'agent_upload'))).toEqual({
      ok: true,
    });
  });
});
