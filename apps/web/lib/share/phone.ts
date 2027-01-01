/**
 * What a page opened from a chat can do about the app (phase1636), by the
 * browser it is in. Pure. A page cannot tell whether the app is installed:
 * only which way out of this browser there is.
 *
 * `inapp` — a chat app's own browser on an iPhone: a link stays in it, app or
 * no app, until it is handed to Safari. `safari` — Safari, or another browser
 * there: someone with the app would mostly not be here, for the link opens it.
 * `none` — not an iPhone or iPad: there is no app to offer
 * (`ANDROID_APP_LIVE` in `./app-links.ts`).
 */
export type PhoneBrowser = 'inapp' | 'safari' | 'none';

const CHAT_APP =
  /MicroMessenger|FBAN|FBAV|FB_IAB|Instagram|\bLine\/|KAKAOTALK|Zalo|Snapchat|musical_ly|BytedanceWebview|XiaoHongShu|xhsdiscover|Twitter for|LinkedInApp|WhatsApp/i;

export function phoneBrowser(userAgent: string, touchPoints: number): PhoneBrowser {
  // An iPad calls itself a Mac; no Mac has a touch screen.
  const apple =
    /iPhone|iPad|iPod/i.test(userAgent) || (/Macintosh/i.test(userAgent) && touchPoints > 1);
  if (!apple) return 'none';
  return CHAT_APP.test(userAgent) ? 'inapp' : 'safari';
}
