import { beforeEach, describe, expect, it, vi } from 'vitest';

const insert = vi.fn(async (_row: { source: string | null }) => ({ error: null }));
vi.mock('@/lib/supabase/server', () => ({
  createUncachedServiceClient: () => ({ from: () => ({ insert }) }),
}));

import { GET } from './route';

const SAFARI = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) Safari/604.1';

function visit(query = '', userAgent: string | null = SAFARI) {
  return GET(
    new Request(`https://www.percho.co/app${query}`, {
      headers: userAgent ? { 'user-agent': userAgent } : {},
    }),
  );
}

describe('GET /app', () => {
  beforeEach(() => insert.mockClear());

  it('sends the visitor to the App Store page', async () => {
    const res = await visit();
    expect(res.status).toBe(307);
    expect(res.headers.get('location')).toBe('https://apps.apple.com/app/id6806748456');
  });

  it('counts the visit with its source, folded to lower case', async () => {
    await visit('?s=KW-Stanley');
    expect(insert).toHaveBeenCalledWith({ source: 'kw-stanley' });
  });

  it('hands the source to the App Store as the campaign, for a preview too', async () => {
    const campaign =
      'https://apps.apple.com/app/apple-store/id6806748456?pt=129382799&ct=kw-stanley&mt=8';
    expect((await visit('?s=KW-Stanley')).headers.get('location')).toBe(campaign);
    expect((await visit('?s=kw-stanley', null)).headers.get('location')).toBe(campaign);
    expect((await visit('?s=<script>')).headers.get('location')).toBe(
      'https://apps.apple.com/app/id6806748456',
    );
  });

  it('counts a bare visit, and one with a source that is not a slug, as no source', async () => {
    await visit();
    await visit('?s=<script>');
    expect(insert.mock.calls).toEqual([[{ source: null }], [{ source: null }]]);
  });

  it('does not count a link preview or a request with no user agent', async () => {
    await visit('?s=kw', 'facebookexternalhit/1.1 Facebot Twitterbot/1.0');
    await visit('?s=kw', null);
    expect(insert).not.toHaveBeenCalled();
  });

  it('sends a visitor with a full page to go to there, counted the same', async () => {
    const res = await visit('?s=share-vivian&to=%2Fcity%2Fsuwanee-ga');
    expect(res.headers.get('location')).toBe('https://www.percho.co/city/suwanee-ga');
    expect(insert).toHaveBeenCalledWith({ source: 'share-vivian' });
  });

  it('ignores a destination that is not a place page on this site', async () => {
    for (const to of ['https://evil.example', '//evil.example', '/admin/usage', '/c/../admin']) {
      const res = await visit(`?to=${encodeURIComponent(to)}`);
      expect(res.headers.get('location')).toBe('https://apps.apple.com/app/id6806748456');
    }
  });

  it('still redirects when the count cannot be written', async () => {
    insert.mockRejectedValueOnce(new Error('down'));
    const res = await visit('?s=kw');
    expect(res.status).toBe(307);
  });
});
