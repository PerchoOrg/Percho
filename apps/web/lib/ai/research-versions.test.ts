import { describe, expect, it } from 'vitest';
import { buildResearchPrompt } from './community-tour-prompt';
import {
  RESEARCH_VERSIONS,
  newestResearchKey,
  promptKey,
  researchVersionOf,
} from './research-versions';

const lake = {
  name: 'Lake Heights',
  city: 'Atlanta',
  state: 'GA',
  zip: '30319',
  lat: 33.9,
  lng: -84,
};

describe('the versions of the research prompt', () => {
  it('has the prompt asked today as its newest wording (changed what is asked? add a row)', () => {
    expect(promptKey(buildResearchPrompt(lake))).toBe(newestResearchKey());
  });

  it('counts a wording that asks the same of the places as the version it is kept under', () => {
    // The five that only changed how the facts were asked are version 7 (phase1315).
    expect(researchVersionOf('b15abc4')?.v).toBe(7);
    expect(researchVersionOf('c5832bf')?.v).toBe(7);
    expect(researchVersionOf('3cf4a8d')?.v).toBe(6);
    expect(researchVersionOf('0000000')).toBeUndefined();
    expect(researchVersionOf('fd9a7ee')?.v).toBe(7);
    expect(RESEARCH_VERSIONS.at(-1)?.v).toBe(8);
  });

  it('is the same version for every community, and however the lines are broken', () => {
    const mill = {
      name: 'Mill Run',
      city: null,
      state: null,
      zip: null,
      lat: null,
      lng: null,
    };
    expect(promptKey(buildResearchPrompt(mill))).toBe(promptKey(buildResearchPrompt(lake)));
    expect(promptKey('x STEP 1 — Find\n  the site')).toBe(promptKey('y STEP 1 — find the site'));
    expect(promptKey('STEP 1 — find the site')).not.toBe(promptKey('STEP 1 — find the pool'));
  });

  it('numbers them in order, each wording once', () => {
    expect(RESEARCH_VERSIONS.map((r) => r.v)).toEqual(RESEARCH_VERSIONS.map((_, i) => i + 1));
    const keys = RESEARCH_VERSIONS.flatMap((r) => [r.key, ...(r.same ?? []).map((w) => w.key)]);
    expect(new Set(keys).size).toBe(keys.length);
    const days = RESEARCH_VERSIONS.map((r) => r.since);
    expect([...days].sort()).toEqual(days);
  });
});
