import { describe, expect, it } from 'vitest';
import { afterSignIn, continueHref, roleOf } from './after-sign-in';

describe('afterSignIn', () => {
  it('sends everyone who is not an admin to the page that points at the app', () => {
    expect(afterSignIn(null, null)).toBe('/welcome');
    expect(afterSignIn(null, '/admin')).toBe('/welcome');
    expect(afterSignIn(null, '/dashboard/leads')).toBe('/welcome');
  });

  it('sends an admin to the console, on the page asked for when it is inside it', () => {
    expect(afterSignIn('admin', null)).toBe('/admin');
    expect(afterSignIn('admin', '/admin/fmls?tab=targets')).toBe('/admin/fmls?tab=targets');
  });

  it('never sends an admin outside the console or off the site', () => {
    expect(afterSignIn('admin', '/dashboard')).toBe('/admin');
    expect(afterSignIn('admin', '/administrator')).toBe('/admin');
    expect(afterSignIn('admin', 'https://evil.example/admin')).toBe('/admin');
    expect(afterSignIn('admin', '//evil.example/admin')).toBe('/admin');
  });
});

describe('afterSignIn for a reviewer (phase1032)', () => {
  it('sends a reviewer to the storyboards and nowhere else of the console', () => {
    expect(afterSignIn('reviewer', null)).toBe('/review');
    expect(afterSignIn('reviewer', '/review/5b1c')).toBe('/review/5b1c');
    expect(afterSignIn('reviewer', '/admin/fmls')).toBe('/review');
    expect(afterSignIn('reviewer', '//evil.example/review')).toBe('/review');
  });

  it('lets an admin land on the storyboards too', () => {
    expect(afterSignIn('admin', '/review')).toBe('/review');
  });

  it('reads the role off the agent row, admin first', () => {
    expect(roleOf({ is_admin: true, is_reviewer: true })).toBe('admin');
    expect(roleOf({ is_admin: false, is_reviewer: true })).toBe('reviewer');
    expect(roleOf({ is_admin: false, is_reviewer: false })).toBe(null);
    expect(roleOf(null)).toBe(null);
  });
});

describe('continueHref', () => {
  it('carries a same-site path and drops anything else', () => {
    expect(continueHref('/admin/fmls')).toBe('/auth/continue?redirect=%2Fadmin%2Ffmls');
    expect(continueHref(undefined)).toBe('/auth/continue');
    expect(continueHref('https://evil.example')).toBe('/auth/continue');
  });
});
