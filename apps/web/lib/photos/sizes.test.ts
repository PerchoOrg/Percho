import { describe, expect, it } from 'vitest';
import { isPhotoPath, isPhotoSize, photoSizedUrl } from './sizes';

describe('photoSizedUrl', () => {
  it('points at the site route on www, each part of the path encoded', () => {
    expect(photoSizedUrl('poi/abc/photo 1.jpg', 'square')).toMatch(
      /^https:\/\/www\.percho\.co\/api\/photo\/square\/poi\/abc\/photo%201\.jpg$/,
    );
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
