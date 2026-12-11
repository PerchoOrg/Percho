import { describe, expect, it } from 'vitest';
import { goTargetSchema } from './go-target';

describe('goTargetSchema', () => {
  it('takes the pages an email links to', () => {
    for (const ok of [
      '/p/r6g7tzquxm',
      '/p/r6g7tzquxm#hillbrooke',
      '/v/fmls/1538ee2c',
      '/c/windward',
      '/city/suwanee-ga',
    ]) {
      expect(goTargetSchema.safeParse(ok).success).toBe(true);
    }
  });

  it('refuses anywhere else', () => {
    for (const bad of [
      'https://evil.com',
      '//evil.com/p/x',
      '/admin/usage',
      '/p//evil.com',
      '/p/x?y=1',
      'p/x',
      '/p/x#Bad Slug',
    ]) {
      expect(goTargetSchema.safeParse(bad).success).toBe(false);
    }
  });
});
