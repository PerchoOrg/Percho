import { describe, expect, it } from 'vitest';
import { isPhotoPath, isPhotoSize, photoSizedUrl } from './sizes';

describe('photoSizedUrl', () => {
  it('points at the site route on www, each part of the path encoded', () => {
    expect(photoSizedUrl('poi/abc/photo 1.jpg', 'square')).toMatch(
      /^https:\/\/www\.percho\.co\/api\/photo\/square\/poi\/abc\/photo%201\.jpg$/,
    );
  });
  it('gives a file written again at its path a new address', () => {
    const first = photoSizedUrl('enhanced/poi/a/b.jpg', 'full', '2026-12-19T03:50:40.269002+00:00');
    const again = photoSizedUrl('enhanced/poi/a/b.jpg', 'full', '2026-12-19T04:24:06.578455+00:00');
    expect(first).toMatch(/\/api\/photo\/full\/enhanced\/poi\/a\/b\.jpg\?v=\d+$/);
    expect(again).not.toBe(first);
    expect(photoSizedUrl('enhanced/poi/a/b.jpg', 'full', null)).toMatch(/b\.jpg$/);
  });
  it('leaves a photo that is not in Storage as it is', () => {
    const u = 'https://dvvjkgh94f2v6.cloudfront.net/x/y.jpeg';
    expect(photoSizedUrl(u, 'plate')).toBe(u);
  });
});

describe('isPhotoPath / isPhotoSize', () => {
  it('takes a bucket path and refuses a way out of it', () => {
    expect(isPhotoPath('poi/abc/photo 1.jpg')).toBe(true);
    expect(isPhotoPath('enhanced/a-b_c.jpg')).toBe(true);
    expect(isPhotoPath('../secret')).toBe(false);
    expect(isPhotoPath('a//b')).toBe(false);
    expect(isPhotoPath('/abs')).toBe(false);
    expect(isPhotoPath('a/<script>')).toBe(false);
  });
  it('knows only its own sizes', () => {
    expect(isPhotoSize('cover')).toBe(true);
    expect(isPhotoSize('square')).toBe(true);
    expect(isPhotoSize('huge')).toBe(false);
  });
});
