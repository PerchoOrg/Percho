import { describe, expect, it } from 'vitest';
import { linesFromSubtitles } from './chinese';

const rows = (...texts: string[]) =>
  texts.map((text, i) => ({ from: i / texts.length, to: (i + 1) / texts.length, text }));

describe('a film’s lines put together from its subtitles', () => {
  const script = [
    'Publix is a mile and a half away on Loganville Highway.',
    'You can walk to The Cozy Cork for a glass of wine. Ask for the patio.',
    'At the cafe, have coffee outside a nineteen-forties house.',
  ];
  const subtitles = rows(
    'Publix is 1.5 miles away',
    'on Loganville Highway',
    'You can walk to The Cozy Cork',
    'for a glass of wine',
    'Ask for the patio',
    'At the cafe have coffee',
    'outside a 1940s house',
  );

  it('puts each row under the line it is a piece of, whatever the voice’s pace, with a stop where a sentence ends', () => {
    const zh = linesFromSubtitles(subtitles, script, [
      [0, 0, 'Publix 离这儿1.5英里'],
      [1, 1, '在 Loganville Highway 上'],
      [2, 2, '可以走去 The Cozy Cork'],
      [3, 3, '喝杯葡萄酒'],
      [4, 4, '要坐露台吗？'],
      [5, 5, '在咖啡馆'],
      [6, 6, '可以坐在老屋外喝咖啡'],
    ]);
    expect([...zh]).toEqual([
      [script[0], 'Publix 离这儿1.5英里 在 Loganville Highway 上。'],
      [script[1], '可以走去 The Cozy Cork 喝杯葡萄酒。要坐露台吗？'],
      [script[2], '在咖啡馆 可以坐在老屋外喝咖啡。'],
    ]);
  });

  it('goes by the names in a row that was numbered under the line before', () => {
    const zh = linesFromSubtitles(subtitles, script, [
      [0, 0, 'Publix 离这儿1.5英里'],
      [1, 2, '可以走去 The Cozy Cork'],
      [3, 4, '喝杯葡萄酒'],
      [5, 6, '1940年代的老屋外喝咖啡'],
    ]);
    expect(zh.get(script[0] ?? '')).toBe('Publix 离这儿1.5英里。');
    expect(zh.get(script[1] ?? '')).toMatch(/^可以走去 The Cozy Cork.*喝杯葡萄酒。$/);
  });

  it('says nothing for a translation that is not of these subtitles', () => {
    expect(linesFromSubtitles(subtitles, script, [[0, 1, '一']]).size).toBe(0);
    expect(linesFromSubtitles(subtitles, script, undefined).size).toBe(0);
  });
});
