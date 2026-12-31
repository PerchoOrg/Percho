import { beforeEach, describe, expect, it, vi } from 'vitest';
import { withInLang } from './in-lang';

const { rows, asked } = vi.hoisted(() => ({
  rows: vi.fn(),
  asked: vi.fn(),
}));
vi.mock('@/lib/supabase/server', () => ({
  createUncachedServiceClient: () => ({
    from: () => ({
      select: () => ({
        eq: () => ({
          in: async (_column: string, hashes: string[]) => {
            asked(hashes.length);
            return rows(hashes);
          },
        }),
      }),
    }),
  }),
}));

const page = (query: string) => new Request(`https://x.test/api/mobile/city/suwanee-ga${query}`);
const body = { name: 'Suwanee', subtitles: [{ from: 0, to: 0.1, text: 'Past the gate' }] };

describe('withInLang', () => {
  beforeEach(() => {
    rows.mockReset();
    asked.mockReset();
  });

  it('leaves an answer as it was when no language, or English, is asked for', async () => {
    const lines = vi.fn(() => ['A line']);
    for (const query of ['', '?lang=en', '?lang=fr', '?lang='])
      expect(await withInLang(page(query), body, lines)).toBe(body);
    expect(lines).not.toHaveBeenCalled();
    expect(asked).not.toHaveBeenCalled();
  });

  it("adds the page's lines, as the phone looks them up, and its film's subtitles", async () => {
    const { sha, filmSource } = await import('./film');
    rows.mockResolvedValue({
      error: null,
      data: [
        {
          source_sha: sha('The city’s mill'),
          kind: 'line',
          source: 'The city’s mill',
          value: { text: '这座城市的磨坊' },
        },
        {
          source_sha: sha(filmSource(body.subtitles)),
          kind: 'film',
          source: 'Past the gate',
          value: [[0, 0, '穿过大门']],
        },
      ],
    });
    const { inLang, ...rest } = await withInLang(page('?lang=ko'), body, () => ['The city’s mill']);
    expect(rest).toEqual(body);
    expect(inLang).toEqual({
      lang: 'ko',
      words: { "The city's mill": '这座城市的磨坊' },
      subtitles: [{ from: 0, to: 0.1, text: '穿过大门' }],
    });
  });

  it('asks for many lines in parts, each once', async () => {
    rows.mockResolvedValue({ error: null, data: [] });
    const lines = Array.from({ length: 130 }, (_, i) => `Line ${i % 100}`);
    const { inLang } = await withInLang(page('?lang=zh'), { name: 'x' }, () => lines);
    expect(asked.mock.calls.map(([n]) => n)).toEqual([60, 40]);
    expect(inLang).toEqual({ lang: 'zh' });
  });

  it('sends the page in English when the translations cannot be read', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    rows.mockResolvedValue({ error: { message: 'timeout' }, data: null });
    expect(await withInLang(page('?lang=zh'), body, () => ['A line'])).toBe(body);
  });
});
