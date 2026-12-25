import { describe, expect, it } from 'vitest';
import { buildResearchPrompt } from './community-tour-prompt';
import { RESEARCH_VERSIONS, promptKey } from './research-versions';

const lake = {
  name: 'Lake Heights',
  city: 'Atlanta',
  state: 'GA',
  zip: '30319',
  lat: 33.9,
  lng: -84,
};

describe('the versions of the research prompt', () => {
  it('has the prompt asked today as its newest (changed what is asked? add a version)', () => {
    expect(promptKey(buildResearchPrompt(lake))).toBe(RESEARCH_VERSIONS.at(-1)?.key);
  });

  it('is the same version for every community, and however the lines are broken', () => {
    const mill = { name: 'Mill Run', city: null, state: null, zip: null, lat: null, lng: null };
    expect(promptKey(buildResearchPrompt(mill))).toBe(promptKey(buildResearchPrompt(lake)));
    expect(promptKey('x STEP 1 — Find\n  the site')).toBe(promptKey('y STEP 1 — find the site'));
    expect(promptKey('STEP 1 — find the site')).not.toBe(promptKey('STEP 1 — find the pool'));
  });

  it('numbers them in order, each wording once', () => {
    expect(RESEARCH_VERSIONS.map((r) => r.v)).toEqual(RESEARCH_VERSIONS.map((_, i) => i + 1));
    expect(new Set(RESEARCH_VERSIONS.map((r) => r.key)).size).toBe(RESEARCH_VERSIONS.length);
    const days = RESEARCH_VERSIONS.map((r) => r.since);
    expect([...days].sort()).toEqual(days);
  });
});
