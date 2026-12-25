import { MARK_REASONS, REASON_HINTS, REVIEW_CHECKLIST, needsNote } from '@/lib/review/board-view';
import { describe, expect, it } from 'vitest';
import { langOf, wordsOf } from './words';

const zh = wordsOf('zh');
const en = wordsOf('en');

describe('/review in Chinese', () => {
  it('names every reason, and says what each covers where English does', () => {
    for (const r of MARK_REASONS) {
      expect(zh.reason(r)).not.toBe(r);
      if (REASON_HINTS[r]) expect(zh.hint(r)).toBeTruthy();
    }
    expect(zh.reason('Other')).toBe('其他');
  });

  it('keeps the stored reason English and only shows it in Chinese', () => {
    expect(en.reason('Blurry')).toBe('Blurry');
    expect(zh.markLabel({ reason: 'Blurry', note: null })).toBe('模糊');
    expect(zh.markLabel({ reason: 'Other: the photo', note: null })).toBe('照片不好');
    expect(zh.markLabel({ reason: 'Other: the photo', note: '铁栅栏' })).toBe('铁栅栏');
    expect(
      MARK_REASONS.filter(needsNote).map((r) => zh.markLabel({ reason: r, note: null })),
    ).toEqual(['照片不好', '不适合这部']);
  });

  it('has the whole checklist, and leaves a word it does not know as it came', () => {
    expect(zh.checklist).toHaveLength(REVIEW_CHECKLIST.length);
    expect(zh.term('In community')).toBe('社区内');
    expect(zh.term('Wikipedia')).toBe('Wikipedia');
  });

  it('says when in its own words', () => {
    const now = Date.parse('2026-12-25T04:00:00Z');
    expect(zh.ago('2026-12-25T03:59:40Z', now)).toBe('刚刚');
    expect(zh.ago('2026-12-25T03:15:00Z', now)).toBe('45 分钟前');
    expect(zh.ago('2026-12-24T04:00:00Z', now)).toBe('24 小时前');
    expect(zh.stamp('2026-12-25T00:12:00Z')).toBe('12月24日 19:12');
  });
});

describe('which language a request gets', () => {
  it('is the reviewer’s choice, else Chinese where the browser puts it first', () => {
    expect(langOf('en', 'zh-CN,zh;q=0.9')).toBe('en');
    expect(langOf('zh', 'en-US')).toBe('zh');
    expect(langOf(undefined, 'zh-CN,zh;q=0.9,en;q=0.8')).toBe('zh');
    expect(langOf(undefined, 'en-US,en;q=0.9,zh;q=0.8')).toBe('en');
    expect(langOf('fr', null)).toBe('en');
  });
});
