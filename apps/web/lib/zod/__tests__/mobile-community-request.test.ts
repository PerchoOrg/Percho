import { describe, expect, it } from 'vitest';
import { mobileCommunityRequestSchema } from '../mobile-community-request';

const INSTALL = '4b4a0a3e-1c1d-4f6e-9a2b-3c4d5e6f7a8b';

describe('mobileCommunityRequestSchema', () => {
  it('folds the words the way search does', () => {
    const parsed = mobileCommunityRequestSchema.parse({
      installId: INSTALL,
      q: '  Wild  Timber%_ ',
    });
    expect(parsed.q).toBe('wild timber');
  });

  it('rejects words that fold to under two characters', () => {
    expect(mobileCommunityRequestSchema.safeParse({ installId: INSTALL, q: '%a' }).success).toBe(
      false,
    );
  });

  it('rejects a non-uuid installId', () => {
    expect(mobileCommunityRequestSchema.safeParse({ installId: 'x', q: 'suwanee' }).success).toBe(
      false,
    );
  });
});
