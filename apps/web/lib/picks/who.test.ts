import { describe, expect, it } from 'vitest';
import { type Owned, namesOf, namesWords, sameFreeName, standingOf } from './who';

const list = (id: string, over: Partial<Owned> = {}): Owned => ({
  id,
  client_name: id,
  self_made: false,
  unnamed: false,
  browser: null,
  more_browsers: [],
  holder: null,
  ...over,
});
const one = (over: Partial<Owned> = {}) => ({ ...list('Lily', over), shared: false });
const several = { ...list('link'), shared: true };
const nobody: Owned[] = [];
const phone = { browsers: ['phone0001'] };
const laptop = { browsers: ['laptop001'] };
const account = { userId: 'u1', browsers: ['app000001'] };

describe('a link made for one client', () => {
  it('offers its client’s name before anybody has answered, for them to say it is theirs', () => {
    expect(namesOf(one(), nobody)).toEqual([{ id: 'Lily', name: 'Lily', taken: 'no' }]);
  });

  it('is free until somebody answers, and then theirs', () => {
    expect(standingOf(one(), nobody, phone)).toMatchObject({ kind: 'free', list: { id: 'Lily' } });
    expect(standingOf(one(), nobody, account)).toMatchObject({ kind: 'free' });
    expect(standingOf(one({ browser: 'phone0001' }), nobody, phone).kind).toBe('mine');
  });

  it('asks the next browser or account who they are', () => {
    expect(standingOf(one({ browser: 'phone0001' }), nobody, laptop).kind).toBe('ask');
    expect(standingOf(one({ browser: 'phone0001' }), nobody, account).kind).toBe('ask');
    expect(standingOf(one({ holder: 'u2' }), nobody, account).kind).toBe('ask');
    expect(standingOf(one({ holder: 'u2' }), nobody, phone).kind).toBe('ask');
  });

  it('knows the client again in the app by the browser their link was handed on from', () => {
    const who = { userId: 'u1', browsers: ['app000001', 'phone0001'] };
    expect(standingOf(one({ browser: 'phone0001' }), nobody, who).kind).toBe('mine');
    // Not when another account has it by now.
    expect(standingOf(one({ browser: 'phone0001', holder: 'u2' }), nobody, who).kind).toBe('ask');
  });

  it('knows the same client on a second device once they said so', () => {
    expect(
      standingOf(one({ browser: 'phone0001', more_browsers: ['laptop001'] }), nobody, laptop).kind,
    ).toBe('mine');
  });

  it('gives somebody else who opened it their own list', () => {
    const tom = list('Tom', { self_made: true, browser: 'laptop001' });
    expect(standingOf(one({ browser: 'phone0001' }), [tom], laptop)).toEqual({
      kind: 'mine',
      list: tom,
    });
  });

  it('stays the link’s own list for an app that says neither', () => {
    expect(standingOf(one({ browser: 'phone0001' }), nobody, { browsers: [] }).kind).toBe('mine');
  });
});

describe('a link made for several', () => {
  const lily = list('Lily', { holder: 'u1' });
  const daniel = list('Daniel', { browser: 'phone0001' });
  const mei = list('Mei');
  const under = [lily, daniel, mei];

  it('asks a name, and knows who is known already', () => {
    expect(standingOf(several, under, laptop).kind).toBe('ask');
    expect(standingOf(several, under, account)).toEqual({ kind: 'mine', list: lily });
    expect(standingOf(several, under, phone)).toEqual({ kind: 'mine', list: daniel });
  });

  it('never opens its own answers to anybody', () => {
    expect(standingOf(several, under, { browsers: [] }).kind).toBe('ask');
  });

  it('offers the agent’s names and says which are taken', () => {
    const tom = list('Tom', { self_made: true, browser: 'laptop001' });
    expect(namesOf(several, [...under, tom])).toEqual([
      { id: 'Lily', name: 'Lily', taken: 'account' },
      { id: 'Daniel', name: 'Daniel', taken: 'browser' },
      { id: 'Mei', name: 'Mei', taken: 'no' },
    ]);
  });

  it('takes a typed name for the one on the link only while nobody has it', () => {
    const names = namesOf(several, under);
    expect(sameFreeName(names, ' mei ')).toBe('Mei');
    expect(sameFreeName(names, 'Daniel')).toBeNull();
    expect(sameFreeName(names, 'Tom')).toBeNull();
  });
});

describe('a link for anyone', () => {
  it('asks nobody and gives each their own list', () => {
    expect(standingOf(several, nobody, phone).kind).toBe('new');
    const first = list('x', { self_made: true, unnamed: true, browser: 'phone0001' });
    expect(standingOf(several, [first], laptop).kind).toBe('new');
    expect(standingOf(several, [first], phone)).toEqual({ kind: 'mine', list: first });
  });
});

describe('several names in a few words', () => {
  it('counts past three', () => {
    expect(namesWords(['Lily'])).toBe('Lily');
    expect(namesWords(['Lily', 'Daniel'])).toBe('Lily and Daniel');
    expect(namesWords(['Lily', 'Daniel', 'Mei'])).toBe('Lily, Daniel and Mei');
    expect(namesWords(['Lily', 'Daniel', 'Mei', 'Tom', 'Ana'])).toBe('Lily, Daniel and 3 more');
  });
});
