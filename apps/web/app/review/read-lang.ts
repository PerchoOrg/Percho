/** The language this request's /review is drawn in (phase1270). Server only. */
import { cookies, headers } from 'next/headers';
import { REVIEW_LANG_COOKIE, type ReviewLang, langOf } from './words';

export function readReviewLang(): ReviewLang {
  return langOf(cookies().get(REVIEW_LANG_COOKIE)?.value, headers().get('accept-language'));
}
