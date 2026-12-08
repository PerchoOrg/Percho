import { describe, expect, it } from 'vitest';
import { afterSignIn, continueHref } from './after-sign-in';

describe('afterSignIn', () => {
  it('sends everyone who is not an admin to the page that points at the app', () => {
    expect(afterSignIn(false, null)).toBe('/welcome');
    expect(afterSignIn(false, '/admin')).toBe('/welcome');
    expect(afterSignIn(false, '/dashboard/leads')).toBe('/welcome');
  });

  it('sends an admin to the console, on the page asked for when it is inside it', () => {
    expect(afterSignIn(true, null)).toBe('/admin');
    expect(afterSignIn(true, '/admin/fmls?tab=targets')).toBe('/admin/fmls?tab=targets');
  });

  it('never sends an admin outside the console or off the site', () => {
    expect(afterSignIn(true, '/dashboard')).toBe('/admin');
    expect(afterSignIn(true, '/administrator')).toBe('/admin');
    expect(afterSignIn(true, 'https://evil.example/admin')).toBe('/admin');
    expect(afterSignIn(true, '//evil.example/admin')).toBe('/admin');
  });
});

describe('continueHref', () => {
  it('carries a same-site path and drops anything else', () => {
    expect(continueHref('/admin/fmls')).toBe('/auth/continue?redirect=%2Fadmin%2Ffmls');
    expect(continueHref(undefined)).toBe('/auth/continue');
    expect(continueHref('https://evil.example')).toBe('/auth/continue');
  });
});
