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

  it("leaves an agent's own upload alone", () => {
    expect(initialVerdict(photo({ primary_category: 'interior' }, 'agent_upload'))).toEqual({
      ok: true,
    });
  });
});
