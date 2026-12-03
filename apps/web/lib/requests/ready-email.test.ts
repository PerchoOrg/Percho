import { describe, expect, it } from 'vitest';
import { maskEmail, readyEmail, readyLink } from './ready-email';

describe('readyEmail', () => {
  it('names the community with its city and links to its film', () => {
    const mail = readyEmail({ slug: 'river-walk', name: 'River Walk', city: 'Peachtree Corners' });
    expect(mail.subject).toBe('River Walk is now on Percho');
    expect(mail.text).toContain('You asked for River Walk in Peachtree Corners.');
    expect(mail.text).toContain('https://www.percho.co/watch/c/river-walk');
  });

  it('does without a city', () => {
    expect(readyEmail({ slug: 'x', name: 'X', city: null }).text).toContain('You asked for X.');
  });
});

describe('readyLink', () => {
  it('is the share link', () => {
    expect(readyLink('st-ives')).toBe('https://www.percho.co/watch/c/st-ives');
  });
});

describe('maskEmail', () => {
  it('keeps the first letter and the domain', () => {
    expect(maskEmail('roy@example.com')).toBe('r***@example.com');
  });
});
