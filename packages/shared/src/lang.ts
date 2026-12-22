/**
 * The languages the buyer's app is in (phase1123; owner, 2026-12-21: 「支持多种
 * 语言 中文 韩语 西班牙语等」, then 「做 所有语言都一起做」 off
 * `/demos/languages-v1`): English, Chinese, Korean, Spanish, Vietnamese.
 *
 * English is what the code, the server and the database speak. A language is
 * put on at the last step, when a line is drawn (`lang-tx.ts`), because the app reads
 * its own English as data — "20 min" is a number to sort by, "Top-rated" a
 * step on a scale — and because a line nobody has translated is then simply
 * still English.
 *
 * A language never reaches the ranking: which places a buyer is shown, and in
 * what order, is the same in all five.
 */
export type Lang = 'en' | 'zh' | 'ko' | 'es' | 'vi';

export const LANGS: readonly Lang[] = ['en', 'zh', 'ko', 'es', 'vi'];

/** Each in its own words, so it is found by the person who reads it. */
export const LANG_NAMES: Record<Lang, string> = {
  en: 'English',
  zh: '中文',
  ko: '한국어',
  es: 'Español',
  vi: 'Tiếng Việt',
};

export function isLang(x: unknown): x is Lang {
  return (LANGS as readonly unknown[]).includes(x);
}

/**
 * The first of a phone's languages the app has ("zh-Hans-US", "es-419", "en-US"
 * — iOS's own order of preference), else English.
 */
export function langOf(tags: readonly string[]): Lang {
  for (const tag of tags) {
    const lang = tag.split(/[-_]/)[0]?.toLowerCase();
    if (isLang(lang)) return lang;
  }
  return 'en';
}
