import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { buildResearchPrompt } from '@/lib/ai/community-tour-prompt';
import { buildCityKnownPrompt, buildPlaceNotesPrompt } from '@/lib/ai/community-tour-prompt';
import { promptKey } from '@/lib/ai/research-versions';
import { buildAreaResearchPrompt } from '@/lib/cities/area-research';
import { buildCityResearchPrompt } from '@/lib/cities/city-research';
import { buildFactsPrompt } from '@/lib/communities/own-lines';
import { checkPrompt, rewritePrompt } from '@/lib/communities/plain-facts';
import {
  buildAreaFactsPrompt,
  buildCityFactsPrompt,
  printedOnCityPage,
} from '@/lib/communities/wider-facts';
import { CURATOR_PROMPT, CURATOR_VERSION } from '@/lib/poi/tour-orchestrator/curator';
import { SYSTEM } from '@/lib/poi/vision-tagger';
import { describe, expect, it } from 'vitest';
import {
  TRACKS,
  TRACK_KEYS,
  type TrackKey,
  currentVersion,
  versionAt,
  versionsOf,
} from './versions';

/**
 * What tells one wording of a prompt from another: a short hash of its text,
 * built for one fixed place, whatever its line breaks and capitals. A
 * community's research has its own (`promptKey`, phase1297), read off the
 * prompt a run stored.
 */
function wordingKey(...prompts: string[]): string {
  return createHash('sha1')
    .update(prompts.join('\n\n').replace(/\s+/g, ' ').toLowerCase())
    .digest('hex')
    .slice(0, 7);
}

const lake = {
  name: 'Lake Heights',
  city: 'Atlanta',
  state: 'GA',
  zip: '30319',
  lat: 33.9,
  lng: -84,
};
const fact = {
  line: 'Private 200-acre lake',
  why: 'Only owners may use it.',
  source: 'lakeheights.org',
};
const places = [{ id: 'p1', name: 'Mill Park', type: 'park', miles: 1.2 }];

/** The two prompts of the plain-words pass, for one fixed fact of a level. */
const wording = (level: 'community' | 'city' | 'area') => [
  rewritePrompt([{ id: 'f1', neighbourhood: lake.name, side: 'good', ...fact }], level),
  checkPrompt(
    [
      {
        id: 'f1',
        neighbourhood: lake.name,
        source_line: fact.line,
        source_why: fact.why,
        line: 'A lake only owners may use',
        why: 'It covers 200 acres.',
      },
    ],
    level,
  ),
];

/** The key of each prompt track's prompt as it is asked today, for one fixed place. */
const ASKED_TODAY: Record<string, () => string> = {
  research: () => promptKey(buildResearchPrompt(lake)),
  'facts.ask': () => wordingKey(buildFactsPrompt({ ...lake, website: 'https://lakeheights.org' })),
  'facts.words': () => wordingKey(...wording('community')),
  'city.facts.ask': () =>
    wordingKey(
      buildCityFactsPrompt({ name: 'Milltown', state: 'GA' }),
      buildCityFactsPrompt({
        name: 'Milltown',
        state: 'GA',
        county: 'Mill County',
        website: 'https://milltown.gov',
        printed: printedOnCityPage({
          rankings: [{ rank: '#3', title: 'Best Places to Live', scope: 'in Georgia' }],
          history: [{ year: '1857', short: 'The mill opens' }],
          planning: [{ title: 'A new town green' }],
        }),
      }),
    ),
  'city.facts.words': () => wordingKey(...wording('city')),
  'area.facts.ask': () =>
    wordingKey(
      buildAreaFactsPrompt({ name: 'Greater Milltown', state: 'GA' }),
      buildAreaFactsPrompt({
        name: 'Greater Milltown',
        coreCity: 'Milltown',
        state: 'GA',
        censusName: 'Milltown-Oldtown, GA-AL',
        states: ['GA', 'AL'],
        counties: 12,
      }),
    ),
  'area.facts.words': () => wordingKey(...wording('area')),
  'around.notes': () =>
    wordingKey(
      buildPlaceNotesPrompt({ community: lake.name, city: lake.city, places }),
      buildPlaceNotesPrompt({ community: 'Milltown', city: null, places, scope: 'city' }),
    ),
  tag: () => wordingKey(SYSTEM),
  curate: () => wordingKey(CURATOR_PROMPT),
  'city.research': () =>
    wordingKey(
      buildCityResearchPrompt({ name: 'Milltown', state: 'GA', lat: 34, lng: -84 }, [
        { city: 'Oldtown', opening: 'Oldtown began at a ferry.' },
      ]),
    ),
  'city.known': () =>
    wordingKey(
      buildCityKnownPrompt({ name: 'Milltown', state: 'GA' }),
      buildCityKnownPrompt({
        name: 'Milltown',
        state: 'GA',
        fill: { kinds: ['eat'], have: ['Mill Park'] },
      }),
    ),
  'area.research': () =>
    wordingKey(buildAreaResearchPrompt({ name: 'Greater Milltown', state: 'GA' })),
};

/**
 * Prompts a step asks with that have no track yet, by the file that holds
 * them. Each goes when its track is written; none may be added.
 */
const NOT_YET = [
  'lib/poi/tour-orchestrator/place-facts.ts',
  'lib/poi/tour-orchestrator/told-script.ts',
  'lib/poi/tour-orchestrator/narration.ts',
  'lib/poi/tour-orchestrator/retell.ts',
  'lib/poi/tour-steps/city-profile.ts',
  'lib/poi/tour-steps/city-shots.ts',
  'lib/poi/tour-steps/fingerprint.ts',
  'lib/poi/tour-steps/city-script.ts',
  'lib/poi/tour-steps/city-section.ts',
  'lib/poi/tour-steps/area-script.ts',
  '../../scripts/admin/translate-app.ts',
  '../../scripts/admin/city-around.ts',
];

describe('the versions of what decides a place’s content', () => {
  it('has the prompt asked today as each prompt track’s newest (changed what is asked? add a version)', () => {
    const today = Object.fromEntries(Object.entries(ASKED_TODAY).map(([k, ask]) => [k, ask()]));
    const newest = Object.fromEntries(
      Object.keys(ASKED_TODAY).map((k) => [k, versionsOf(k as TrackKey).at(-1)?.key]),
    );
    expect(today).toEqual(newest);
  });

  it('holds every prompt track to its prompt', () => {
    const prompts = TRACK_KEYS.filter((k) => TRACKS[k].kind === 'prompt');
    expect(Object.keys(ASKED_TODAY).sort()).toEqual([...prompts].sort());
  });

  it('numbers each track in order, each wording once, by when it began', () => {
    for (const k of TRACK_KEYS) {
      const versions = versionsOf(k);
      expect(
        versions.map((r) => r.v),
        k,
      ).toEqual(versions.map((_, i) => i + 1));
      const keys = versions.flatMap((r) => (r.key ? [r.key] : []));
      expect(new Set(keys).size, k).toBe(keys.length);
      const began = versions.map((r) => r.since);
      expect([...began].sort(), k).toEqual(began);
      for (const r of versions) expect(r.en && r.zh, `${k} v${r.v}`).toBeTruthy();
    }
  });

  it('keeps the curator’s number where a photo’s reading is kept under it', () => {
    expect(currentVersion('curate')).toBe(CURATOR_VERSION);
  });

  it('says which version something made at a moment stood on', () => {
    expect(versionAt('plan.rules', '2026-12-21T10:00:00Z')).toBe(1);
    expect(versionAt('plan.rules', '2026-12-24T16:30:00.000Z')).toBe(3);
    expect(versionAt('plan.rules', '2026-12-25T00:00:00Z')).toBe(5);
    expect(versionAt('facts.ask', '2026-12-20T00:00:00Z')).toBe(0);
    expect(currentVersion('plan.rules')).toBe(5);
  });

  it('names only files that are still there among the prompts without a track', () => {
    for (const file of NOT_YET)
      expect(() => readFileSync(join(process.cwd(), file)), file).not.toThrow();
  });
});
