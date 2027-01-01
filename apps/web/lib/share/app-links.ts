/**
 * Shared community and city links (phase335): what iOS needs to open them in
 * the app, and what a chat app needs to draw them as a card.
 *
 * The iOS app shares `www.percho.co/watch/c/<slug>`, `/watch/city/<slug>` and
 * (phase1467) `/watch/area/<slug>`.
 * A buyer with the app lands in it — iOS reads `appleAppSiteAssociation()`
 * from `/.well-known/apple-app-site-association` and the app claims
 * `www.percho.co` in its `associatedDomains`. A buyer without it gets the film
 * alone and a button to the app (`app/watch/`, phase336; the owner did not
 * want a shared link to open the full web page).
 */
import { linkSourceSchema } from '@/lib/zod/link-source';
import type { Metadata } from 'next';

/** Apple Developer team (`docs/ios-release.md`) and the app's bundle id (`app.json`). */
const APP_ID = '5C84L6M8HT.co.percho.app';

/** The App Store id `eas submit` uses (`apps/mobile/eas.json`). */
export const APP_STORE_ID = '6806748456';
export const APP_STORE_URL = `https://apps.apple.com/app/id${APP_STORE_ID}`;

/** The developer account's provider id (`docs/ios-release.md`), which Apple's campaign links name as `pt`. */
const APP_STORE_PROVIDER = '129382799';

/**
 * The App Store page, reached through a named link (phase1155). Nothing a
 * visitor carries survives the store, so only Apple can say which link an
 * install came through: it counts the page views and first installs of each
 * `ct` under App Store Connect → Analytics → Sources → Campaigns, a day or
 * two late and only once a name has five installs.
 */
export function appStoreCampaignUrl(source: string): string {
  return `https://apps.apple.com/app/apple-store/id${APP_STORE_ID}?pt=${APP_STORE_PROVIDER}&ct=${source}&mt=8`;
}

/** The Android app's package name (`apps/mobile/app.android.json`). */
export const ANDROID_PACKAGE = 'co.percho.app';

/**
 * Whether the Android app is in Google Play (phase1232). Until it is, an
 * Android phone is offered the full web page, as before (phase593). Turn it on
 * the day the app's Play page is public and not before: until then the link
 * leads to "not found".
 */
export const ANDROID_APP_LIVE = false;

/**
 * Google Play's page for the app. A source goes as the install referrer's
 * `utm_source`, which Play Console counts under Acquisition, as Apple counts
 * a campaign.
 */
export function playStoreUrl(source?: string): string {
  const page = `https://play.google.com/store/apps/details?id=${ANDROID_PACKAGE}`;
  return source ? `${page}&referrer=${encodeURIComponent(`utm_source=${source}`)}` : page;
}

/** The store a phone can use: Play for an Android phone once the app is there, else Apple's. */
export function storeUrl(
  userAgent: string | null,
  source?: string,
  androidLive: boolean = ANDROID_APP_LIVE,
): string {
  if (androidLive && /android/i.test(userAgent ?? '')) return playStoreUrl(source);
  return source ? appStoreCampaignUrl(source) : APP_STORE_URL;
}

/**
 * SHA-256 of every certificate an Android build of the app is signed with:
 * Expo's keystore, which signs what is built here and uploaded, and — once the
 * app exists in Play Console — Play's own app-signing key, which signs what
 * users install (Play Console → Setup → App signing). Android opens the
 * site's links in the app only when the certificate of the installed build is
 * listed here.
 */
const ANDROID_CERTS: readonly string[] = [
  // Expo's keystore for co.percho.app (read from a build with `apksigner verify --print-certs`).
  '54:DF:CF:9E:09:DE:23:6A:E9:E2:EB:AA:AD:7D:AD:C6:82:2F:48:82:42:D6:CE:60:1F:38:E0:50:0D:6F:5E:D2',
];

/**
 * Android's counterpart of the association file, served at
 * `/.well-known/assetlinks.json`. It names the app, not the paths: those are
 * the `intentFilters` in `apps/mobile/app.android.json`, kept the same as the
 * components below.
 */
export function androidAssetLinks() {
  return [
    {
      relation: ['delegate_permission/common.handle_all_urls'],
      target: {
        namespace: 'android_app',
        package_name: ANDROID_PACKAGE,
        sha256_cert_fingerprints: ANDROID_CERTS,
      },
    },
  ];
}

/**
 * The association file. Only the pages the app has a screen for go to it:
 * a shared film (`/watch/…`), a community (`/c/<slug>`, and its video feed,
 * which the app shows as the community page) and a city. Everything else
 * stays on the web.
 */
export function appleAppSiteAssociation() {
  return {
    applinks: {
      details: [
        {
          appIDs: [APP_ID],
          components: [
            // `/watch/area/<slug>` too (phase1467): the app opens an area's card.
            { '/': '/watch/*', comment: 'A shared community, city or metro area film' },
            { '/': '/c/*', comment: 'A community' },
            { '/': '/city/*', comment: 'A city' },
            // An agent's Community Picks (phase931; owner 「做b」), but not the agent's
            // own look at it, which must stay in the browser.
            { '/': '/p/*', '?': { preview: '1' }, exclude: true, comment: 'An agent previewing' },
            { '/': '/p/*', comment: 'Community Picks' },
            // The link in a new-message email (phase1137).
            { '/': '/messages/*', comment: 'A conversation' },
          ],
        },
      ],
    },
    // A password made on a Community Picks page is offered on the app's sign-in
    // (phase1656), from the build whose `associatedDomains` name `webcredentials`.
    webcredentials: { apps: [APP_ID] },
  };
}

/**
 * A shared page's metadata: the link card iMessage and WhatsApp draw (title,
 * one line, the film's first frame), and Safari's Smart App Banner, whose
 * `app-argument` is the page itself so the app — if the banner opens it —
 * lands on the same place.
 */
export function sharedPageMetadata(page: {
  title: string;
  description: string;
  /** Site-relative, e.g. `/c/northbrooke`; resolved against `metadataBase`. */
  path: string;
  image: string | null;
  /** Absolute origin for the banner's argument, which is not resolved. */
  origin: string;
}): Metadata {
  const images = page.image ? [{ url: page.image }] : undefined;
  return {
    title: page.title,
    description: page.description,
    alternates: { canonical: page.path },
    openGraph: {
      type: 'website',
      siteName: 'Percho',
      title: page.title,
      description: page.description,
      url: page.path,
      ...(images ? { images } : {}),
    },
    twitter: {
      card: images ? 'summary_large_image' : 'summary',
      title: page.title,
      description: page.description,
      ...(images ? { images: images.map((i) => i.url) } : {}),
    },
    other: {
      'apple-itunes-app': `app-id=${APP_STORE_ID}, app-argument=${page.origin}${page.path}`,
    },
  };
}

/** Where shared links point. Production is `www` (the apex 308s to it). */
export function siteOrigin(): string {
  return (process.env.NEXT_PUBLIC_APP_URL ?? 'https://www.percho.co').replace(/\/$/, '');
}

/**
 * The button under a shared film: where it goes, what it says, the small print
 * below it. `wechat`: the page is in WeChat's own browser on an iPhone, which
 * never hands a link to another app — the button then shows the way out
 * (··· → Open in Safari) instead of going anywhere (phase700).
 */
export type WatchCta = { href?: string; label: string; note: string; wechat?: true };

/**
 * A shared film's button (phase593). It goes through `/app`, so a tap is
 * counted with who shared the film (`share-<agent>`, or `share`). The App
 * Store is no use to an Android phone, so there the button opens a home's
 * full web page — `/app` forwards to `to` — and a community's or a city's film
 * has no button: their full pages are for admins (phase1632).
 *
 * In WeChat on an iPhone (phase700, owner: 「点击link 如果已经有app 直接跳到app
 * 里对应的card」): the link stays in WeChat even with the app installed, and
 * so would the App Store. Opened in Safari from WeChat's ··· menu, the link is
 * a universal link again — the app, on this card, when installed.
 */
export function watchCta(
  page: {
    userAgent: string | null;
    /** The `?agent=` the link came with. */
    agent?: string | undefined;
    /** The full page for the same home, site-relative: `/v/…`. */
    fullPath?: string | undefined;
  },
  androidLive: boolean = ANDROID_APP_LIVE,
): WatchCta {
  const named = linkSourceSchema.safeParse(`share-${page.agent ?? ''}`.slice(0, 40));
  const source = page.agent && named.success ? named.data : 'share';
  const ua = page.userAgent ?? '';
  const android = /android/i.test(ua);
  // Once the app is in Play, an Android phone gets the app too (`/app` picks the store).
  if (android && androidLive)
    return {
      href: `/app?s=${source}`,
      label: 'See more in the Percho app',
      note: 'Free on Google Play',
    };
  if (page.fullPath && android)
    return {
      href: `/app?s=${source}&to=${encodeURIComponent(page.fullPath)}`,
      label: 'See the full page',
      note: 'The Percho app is on iPhone',
    };
  if (android) return { label: '', note: 'The Percho app is on iPhone' };
  // The button says the way out itself (phase702, owner: "change the button
  // … to open in safari to open the app"); a tap still shows where ··· is.
  if (!android && /MicroMessenger/i.test(ua))
    return {
      href: `/app?s=${source}`,
      label: 'Open in Safari to open the Percho app',
      note: 'Tap ··· at the top right, then Open in Safari',
      wechat: true,
    };
  return {
    href: `/app?s=${source}`,
    label: 'See more in the Percho app',
    note: 'Free on the App Store',
  };
}
