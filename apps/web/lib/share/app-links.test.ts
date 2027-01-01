import { describe, expect, it } from 'vitest';
import {
  ANDROID_APP_LIVE,
  APP_STORE_ID,
  androidAssetLinks,
  appleAppSiteAssociation,
  playStoreUrl,
  sharedPageMetadata,
  storeUrl,
  watchCta,
} from './app-links';

describe('appleAppSiteAssociation', () => {
  it('hands shared films, communities, cities, picks and messages to the app, and nothing else', () => {
    const [detail] = appleAppSiteAssociation().applinks.details;
    expect(detail?.appIDs).toEqual(['5C84L6M8HT.co.percho.app']);
    expect(detail?.components.map((c) => c['/'])).toEqual([
      '/watch/*',
      '/c/*',
      '/city/*',
      '/p/*',
      '/p/*',
      '/messages/*',
    ]);
  });
  it("keeps an agent's preview of their picks in the browser (phase931)", () => {
    const [detail] = appleAppSiteAssociation().applinks.details;
    const [preview, picks] = (detail?.components ?? []).filter((c) => c['/'] === '/p/*');
    expect(preview).toMatchObject({ '?': { preview: '1' }, exclude: true });
    expect(picks).not.toHaveProperty('exclude');
  });

  it('lets the app offer a password made on the site', () => {
    expect(appleAppSiteAssociation().webcredentials.apps).toEqual(['5C84L6M8HT.co.percho.app']);
  });
});

describe('sharedPageMetadata', () => {
  const page = {
    title: 'Suwanee, GA',
    description: 'A railroad village that grew 8× in thirty years.',
    path: '/city/suwanee-ga',
    image: 'https://videodelivery.net/abc/thumbnails/thumbnail.jpg?time=1s',
    origin: 'https://www.percho.co',
  };

  it('gives chat apps a title, a line and the film frame', () => {
    const m = sharedPageMetadata(page);
    expect(m.openGraph?.title).toBe('Suwanee, GA');
    expect(m.openGraph?.images).toEqual([{ url: page.image }]);
    expect(m.twitter).toMatchObject({ card: 'summary_large_image' });
  });

  it("points Safari's app banner at the same page", () => {
    expect(sharedPageMetadata(page).other?.['apple-itunes-app']).toBe(
      `app-id=${APP_STORE_ID}, app-argument=https://www.percho.co/city/suwanee-ga`,
    );
  });

  it('falls back to a small card without an image', () => {
    const m = sharedPageMetadata({ ...page, image: null });
    expect(m.openGraph?.images).toBeUndefined();
    expect(m.twitter).toMatchObject({ card: 'summary' });
  });
});

describe('watchCta', () => {
  const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) Safari/604.1';
  const ANDROID = 'Mozilla/5.0 (Linux; Android 14; Pixel 8) Chrome/126.0 Mobile Safari/537.36';

  it('sends an iPhone to the app, counted as a share', () => {
    expect(watchCta({ userAgent: IPHONE, fullPath: '/v/fmls/abc' })).toEqual({
      href: '/app?s=share',
      label: 'See more in the Percho app',
      note: 'Free on the App Store',
    });
  });

  it('names the agent who shared it', () => {
    expect(watchCta({ userAgent: IPHONE, agent: 'vivian' }).href).toBe('/app?s=share-vivian');
  });

  it('keeps a long or malformed agent within what a source may be', () => {
    expect(watchCta({ userAgent: IPHONE, agent: 'a'.repeat(64) }).href).toBe(
      `/app?s=share-${'a'.repeat(34)}`,
    );
    expect(watchCta({ userAgent: IPHONE, agent: '<script>' }).href).toBe('/app?s=share');
  });

  it("sends an Android phone to a home's full page, since the app is not there", () => {
    expect(watchCta({ userAgent: ANDROID, agent: 'vivian', fullPath: '/v/fmls/abc' })).toEqual({
      href: '/app?s=share-vivian&to=%2Fv%2Ffmls%2Fabc',
      label: 'See the full page',
      note: 'The Percho app is on iPhone',
    });
  });

  it('has no button on an Android phone where the place has no full page (phase1632)', () => {
    expect(watchCta({ userAgent: ANDROID })).toEqual({
      label: '',
      note: 'The Percho app is on iPhone',
    });
  });

  it("knows WeChat's browser on an iPhone, which keeps links to itself", () => {
    const WECHAT = `${IPHONE} MicroMessenger/8.0.50(0x1800322d) NetType/5G Language/en`;
    expect(watchCta({ userAgent: WECHAT })).toMatchObject({
      wechat: true,
      label: 'Open in Safari to open the Percho app',
    });
    expect(watchCta({ userAgent: IPHONE }).wechat).toBeUndefined();
    expect(watchCta({ userAgent: `${ANDROID} MicroMessenger/8.0.50` }).wechat).toBeUndefined();
  });
});

describe('the Android app', () => {
  const pixel =
    'Mozilla/5.0 (Linux; Android 16; Pixel 8) AppleWebKit/537.36 Chrome/131 Mobile Safari/537.36';
  const iphone =
    'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148 Safari/604.1';

  it('names the package and at least one signing certificate, as Android wants them written', () => {
    const [statement] = androidAssetLinks();
    expect(statement?.relation).toEqual(['delegate_permission/common.handle_all_urls']);
    expect(statement?.target.package_name).toBe('co.percho.app');
    expect(statement?.target.sha256_cert_fingerprints.length).toBeGreaterThan(0);
    for (const cert of statement?.target.sha256_cert_fingerprints ?? [])
      expect(cert).toMatch(/^([0-9A-F]{2}:){31}[0-9A-F]{2}$/);
  });

  it('is not offered on the web until it is in Play', () => {
    // Turned on the day the Play page is public; this test then says so.
    expect(ANDROID_APP_LIVE).toBe(false);
    expect(storeUrl(pixel, 'share')).toContain('apps.apple.com');
    expect(watchCta({ userAgent: pixel, fullPath: '/v/fmls/abc' }).label).toBe('See the full page');
  });

  it('sends an Android phone to Play once it is, with the source as the referrer', () => {
    expect(playStoreUrl()).toBe('https://play.google.com/store/apps/details?id=co.percho.app');
    expect(storeUrl(pixel, 'share-vivian', true)).toBe(
      'https://play.google.com/store/apps/details?id=co.percho.app&referrer=utm_source%3Dshare-vivian',
    );
    expect(storeUrl(pixel, undefined, true)).toBe(playStoreUrl());
    expect(storeUrl(iphone, 'share', true)).toContain('apps.apple.com');
    expect(storeUrl(null, undefined, true)).toContain('apps.apple.com');
  });

  it('offers the app under a shared film on Android once it is there', () => {
    const cta = watchCta({ userAgent: pixel, agent: 'vivian' }, true);
    expect(cta).toEqual({
      href: '/app?s=share-vivian',
      label: 'See more in the Percho app',
      note: 'Free on Google Play',
    });
  });
});
