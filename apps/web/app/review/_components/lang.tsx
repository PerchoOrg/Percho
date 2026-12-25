'use client';

/**
 * The language /review is drawn in, for the parts drawn in the browser, and
 * the switch at the top that changes it (phase1272). The choice is a cookie,
 * so the parts drawn on the server follow it too.
 */
import { useRouter } from 'next/navigation';
import { createContext, useContext } from 'react';
import { REVIEW_LANG_COOKIE, type ReviewLang, wordsOf } from '../words';

const Lang = createContext<ReviewLang>('en');

export function ReviewLangProvider({
  lang,
  children,
}: { lang: ReviewLang; children: React.ReactNode }) {
  return <Lang.Provider value={lang}>{children}</Lang.Provider>;
}

export const useWords = () => wordsOf(useContext(Lang));

export function LangSwitch() {
  const lang = useContext(Lang);
  const router = useRouter();
  const choose = (next: ReviewLang) => {
    document.cookie = `${REVIEW_LANG_COOKIE}=${next}; path=/; max-age=31536000; samesite=lax`;
    router.refresh();
  };
  const side = (on: boolean) =>
    `px-2.5 py-1 text-[13px] ${on ? 'bg-ink text-white' : 'bg-surface hover:bg-line/40'}`;
  return (
    <div className="flex overflow-hidden rounded-lg border border-line">
      <button
        type="button"
        lang="zh"
        aria-pressed={lang === 'zh'}
        onClick={() => choose('zh')}
        className={side(lang === 'zh')}
      >
        中文
      </button>
      <button
        type="button"
        lang="en"
        aria-pressed={lang === 'en'}
        onClick={() => choose('en')}
        className={side(lang === 'en')}
      >
        English
      </button>
    </div>
  );
}
