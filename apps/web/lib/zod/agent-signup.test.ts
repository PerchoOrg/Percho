import { describe, expect, it } from 'vitest';
import { agentSignupSchema } from './agent-signup';

describe('agentSignupSchema', () => {
  it('folds the address to lower case and fills what was left out', () => {
    expect(agentSignupSchema.parse({ email: ' Ann@KW.com ', wants: 'updates' })).toEqual({
      email: 'ann@kw.com',
      wants: 'updates',
      place: '',
      source: undefined,
      website: '',
    });
  });

  it('refuses what is not an address, and an ask the table does not hold', () => {
    expect(agentSignupSchema.safeParse({ email: 'ann', wants: 'updates' }).success).toBe(false);
    expect(agentSignupSchema.safeParse({ email: 'a@b.co', wants: 'ios' }).success).toBe(false);
  });

  it('drops a source that does not fit, and keeps the address', () => {
    const of = (source: unknown) =>
      agentSignupSchema.parse({ email: 'a@b.co', wants: 'android', source }).source;
    expect(of('KW-Office')).toBe('kw-office');
    expect(of('!! nope')).toBeUndefined();
  });
});
