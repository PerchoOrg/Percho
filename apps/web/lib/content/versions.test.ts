import { createHash } from 'node:crypto';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { buildResearchPrompt } from '@/lib/ai/community-tour-prompt';
import {
  buildCityKnownPrompt,
  buildPlaceNotesCheckPrompt,
  buildPlaceNotesPrompt,
} from '@/lib/ai/community-tour-prompt';
import { promptKey } from '@/lib/ai/research-versions';
import { buildAreaResearchPrompt } from '@/lib/cities/area-research';
import { CITY_FILM_SECTIONS } from '@/lib/cities/chapters';
import { buildCityResearchPrompt } from '@/lib/cities/city-research';
import type { PoolPhoto } from '@/lib/cities/photo-pool';
import { buildCityStoryPrompt } from '@/lib/cities/story';
import { buildFactsCheckPrompt } from '@/lib/communities/facts-check';
import { buildFactsPrompt } from '@/lib/communities/own-lines';
import { checkPrompt, rewritePrompt } from '@/lib/communities/plain-facts';
import {
  buildAreaFactsPrompt,
  buildCityFactsPrompt,
  printedOnCityPage,
} from '@/lib/communities/wider-facts';
import { filmPrompt, linePrompt, shorterPrompt } from '@/lib/lang/translate-prompts';
import { withoutPrompt } from '@/lib/poi/film-recut';
import { CURATOR_PROMPT, CURATOR_READS_FROM } from '@/lib/poi/tour-orchestrator/curator';
import { INSIGHT_ANGLES } from '@/lib/poi/tour-orchestrator/insights';
import { buildNarrationPrompt, buildSections } from '@/lib/poi/tour-orchestrator/narration';
import {
  checkPrompt as checkPlaceFacts,
  factsPrompt as placeFactsPrompt,
} from '@/lib/poi/tour-orchestrator/place-facts';
import { type RetellAsk, retellPrompt } from '@/lib/poi/tour-orchestrator/retell';
import {
  TELLINGS,
  aboutPlace,
  mustKnow,
  tellingBrief,
  tellingVoice,
} from '@/lib/poi/tour-orchestrator/telling';
import {
  type ScriptAsk,
  scriptPrompt as toldPrompt,
} from '@/lib/poi/tour-orchestrator/told-script';
import { areaScriptPrompt } from '@/lib/poi/tour-steps/area-script';
import { researchPrompt as cityLookedUp, wordsPrompt } from '@/lib/poi/tour-steps/city-profile';
import {
  type ScriptPlace,
  cardsPrompt,
  scriptPrompt as cityScriptPrompt,
} from '@/lib/poi/tour-steps/city-script';
import { sectionPrompt } from '@/lib/poi/tour-steps/city-section';
import { queriesPrompt } from '@/lib/poi/tour-steps/city-shots';
import { scenesPrompt } from '@/lib/poi/tour-steps/fingerprint';
import { SYSTEM } from '@/lib/poi/vision-tagger';
import { describe, expect, it } from 'vitest';
import {
  TRACKS,
  TRACK_KEYS,
  type TrackKey,
  currentVersion,
  newestKey,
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
const saidPlaces = [
  { id: 'p1', name: 'Mill Park', type: 'park', known: ['A fenced dog run by the mill.'] },
];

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

// ── a film's lines: one fixed film, told every way a film is told ──────────
const of = { name: lake.name, city: lake.city, state: lake.state };
const shot = (photo_id: string, poi_id: string) => ({ photo_id, poi_id });
const itself = {
  id: 'home',
  home: true,
  name: lake.name,
  shots: [shot('roofs', 'own'), shot('street', 'own')],
  seen: ['roofs', 'a street of porches'],
};
const mill = {
  id: 'mill',
  home: false,
  name: 'The Mill',
  away: '0.6 mi',
  shots: [shot('wheel', 'mill'), shot('race', 'mill')],
  seen: ['a water wheel', 'the mill race'],
};
const pool = {
  id: 'pool',
  home: false,
  own: true,
  name: 'The Pool',
  shots: [shot('water', 'pool')],
  seen: ['a pool'],
};
const filmFacts = {
  neighborhood: [
    {
      fact: 'A trolley line split here.',
      source: 'https://a.org',
      kind: 'history',
    },
  ],
  places: {
    mill: {
      facts: [{ fact: 'It ground corn until 1921.', source: 'https://b.org' }],
      warning: 'It moved in 2025.',
    },
  },
};
const refused = { text: '{}', problems: ['too long'] };
const toldAsk = (telling: (typeof TELLINGS)[number]): ScriptAsk<ReturnType<typeof shot>> => ({
  ...of,
  voice: tellingVoice(telling),
  brief: tellingBrief(telling, [{ name: 'The Mill', minutes: 7 }]),
  mustKnow: mustKnow(telling),
  chains: ['Publix'],
  others: ['It opens on the lake.'],
  stops: [itself, mill, pool, itself],
  facts: filmFacts,
  seconds: 90,
  year: 2026,
  unseenSchools: ['Mill High'],
});
const retellAsk = (telling: RetellAsk['telling']): RetellAsk => ({
  ...of,
  telling,
  mustKnow: mustKnow(telling),
  chains: ['Publix'],
  others: ['It opens on the lake.'],
  frames: [
    { place: 'Lake Heights Clubhouse', placeId: null, seen: 'a lawn' },
    {
      place: 'The Mill',
      placeId: 'mill',
      seen: 'a water wheel',
      away: '0.6 mi',
      clip_s: 4,
    },
  ],
  facts: filmFacts,
  seconds: 60,
  year: 2026,
  unseenSchools: ['Mill High'],
  opening: 'At Lake Heights, everything turns on the lake.',
  liked: ['A line that was liked.'],
});
const clip = (bucket: string, poi_name: string, duration_s: number, poi_id: string) => ({
  bucket,
  poi_name,
  duration_s,
  poi_id,
});
const cut = [
  clip('amenities', 'Clubhouse', 14, 'club'),
  clip('schools', 'Mill High', 9, 'high'),
  clip('dining', 'The Mill', 22, 'mill'),
];
const placeFact = {
  name: 'The Mill',
  bucket: 'dining',
  miles: 0.6,
  rating: null,
  reviews: null,
  seen: ['a water wheel'],
  kind: 'restaurant',
  knownFor: 'It ground corn until 1921.',
};

// ── a city's film: one fixed city ──────────────────────────────────────────
const photo = (id: string, place: string, score = 0.9): PoolPhoto => ({
  id,
  poiId: `poi-${place}`,
  placeId: `g-${place}`,
  place,
  bucket: 'outdoor',
  placeType: 'park',
  width: 1600,
  height: 1200,
  score,
  description: `${place}, seen wide`,
  source: 'google',
  usable: true,
});
const scriptPlace = (key: string, name: string, over: Partial<ScriptPlace> = {}): ScriptPlace => ({
  key,
  poiId: `poi-${name}`,
  name,
  chapter: 'outdoor',
  fact: `${name} opened in 1911.`,
  general: false,
  made: false,
  priority: 'hero',
  photos: [photo(`${key}aaaaaaa`, name), photo(`${key}bbbbbbb`, name, 0.8)],
  ...over,
});
const cityPlaces = [
  scriptPlace('1', 'Mill Park'),
  scriptPlace('2', 'Milltown', {
    general: true,
    made: true,
    fact: null,
    chapter: null,
    priority: undefined,
  }),
];
const short = (id: string) => id.slice(0, 8);
const cityAsk = {
  city: 'Milltown',
  state: 'GA',
  facts: { population: 30214 },
  angle: 'A mill town that kept its mill.',
  signature: { name: 'The Mill', what: 'a working mill on the square' },
  places: cityPlaces,
  short,
  usedOrders: ['schools · homes · commute · life'],
  schools: 'Mill High may be named.',
  photoless: ['Lost Bridge'],
  problems: [] as string[],
  last: null,
  opening: ['2aaaaaaa'],
  cityOpening: true,
  telling: { hook: 'The wheel still turns.' },
};
const film = [
  { say: 'Milltown kept its mill.', chapter: 'overview' },
  { say: 'Mill High sits by the park.', chapter: 'schools' },
];

/** The key of each prompt track's prompt as it is asked today, for one fixed place. */
const ASKED_TODAY: Record<string, () => string> = {
  research: () => promptKey(buildResearchPrompt(lake)),
  // A level's facts are one track: the ask's prompt and the two of the plain-words pass together —
  // and, a community's, the check that holds each fact against its page.
  facts: () =>
    wordingKey(
      buildFactsPrompt({ ...lake, website: 'https://lakeheights.org' }),
      buildFactsCheckPrompt(lake, [{ id: 'f1', side: 'good', ...fact }]),
      ...wording('community'),
    ),
  'city.facts': () =>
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
      ...wording('city'),
    ),
  'area.facts': () =>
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
      ...wording('area'),
    ),
  'around.notes': () =>
    wordingKey(
      buildPlaceNotesPrompt(saidPlaces),
      buildPlaceNotesCheckPrompt(
        saidPlaces.map((p) => ({ ...p, line: 'Let your dog loose in the dog run.' })),
      ),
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
  'place.facts': () =>
    wordingKey(
      ...TELLINGS.map((t) =>
        placeFactsPrompt(
          of,
          [
            {
              id: 'mill',
              name: 'The Mill',
              address: '1 Mill St',
              seen: ['a water wheel'],
            },
          ],
          aboutPlace(t),
          '2026-12-25',
        ),
      ),
      placeFactsPrompt(
        of,
        [{ id: 'mill', name: 'The Mill', address: null, seen: [] }],
        null,
        '2026-12-25',
      ),
      checkPlaceFacts(
        of,
        filmFacts.neighborhood,
        new Map([['https://a.org', 'a trolley line split here']]),
      ),
      checkPlaceFacts(of, filmFacts.neighborhood, new Map()),
    ),
  'lines.told': () =>
    wordingKey(
      ...TELLINGS.map((t) => toldPrompt(toldAsk(t))),
      // No picture of the community itself, and a draft sent back.
      toldPrompt({ ...toldAsk('guide'), stops: [mill] }),
      toldPrompt(toldAsk('neighbor'), refused),
    ),
  'lines.retell': () =>
    wordingKey(
      ...(['neighbor', 'guide', 'one-story'] as const).map((t) => retellPrompt(retellAsk(t))),
      retellPrompt(retellAsk('neighbor'), refused),
    ),
  'lines.narration': () =>
    wordingKey(
      buildNarrationPrompt({
        communityName: lake.name,
        city: lake.city,
        state: lake.state,
        narrativeAngle: 'A lake at its middle.',
        story: 'The lake is the reason it is here.',
        seed: 'lake-heights',
        facts: { mill: placeFact },
        angles: [...INSIGHT_ANGLES],
        unseenSchools: [{ name: 'Lake Elementary', miles: 2.1 }],
        unseenChains: [{ name: 'Publix', miles: 1.9 }],
        sections: buildSections(cut),
      }),
      // A city's film, a line a place, two sections already spoken.
      buildNarrationPrompt({
        communityName: 'Milltown',
        placeKind: 'city',
        city: null,
        state: 'GA',
        byPlace: true,
        story: 'A mill town that kept its mill.',
        sections: buildSections(cut, undefined, true),
        kept: new Map<number, string | null>([
          [0, 'A line that stays.'],
          [1, null],
        ]),
      }),
    ),
  'lines.without': () =>
    wordingKey(
      withoutPrompt('The Mill and the park sit close.', ['The Mill']),
      withoutPrompt('The Mill, the park and the square sit close.', ['The Mill', 'the square']),
    ),
  scenes: () =>
    wordingKey(
      scenesPrompt(
        { name: 'Milltown' },
        [
          [
            photo('1aaaaaaa', 'Mill Park'),
            photo('1bbbbbbb', 'Mill Park'),
            photo('1ccccccc', 'Mill Park'),
          ],
        ],
        short,
      ),
      scenesPrompt(
        null,
        [[{ ...photo('1aaaaaaa', 'Mill Park'), width: null, height: null }]],
        short,
      ),
    ),
  translation: () =>
    wordingKey(
      ...(['zh', 'ko', 'es', 'vi'] as const).flatMap((lang) => [
        filmPrompt(
          lang,
          'The lake came first.',
          [{ from: 0, to: 1, text: 'The lake came first.' }],
          null,
        ),
        filmPrompt(
          lang,
          'The lake came first.',
          [{ from: 0, to: 1, text: 'The lake came first.' }],
          '3 rows',
        ),
        shorterPrompt(lang, ['a line that ran too long for the card']),
      ]),
      linePrompt(['Good to know', 'A lake only owners may use']),
    ),
  'city.profile': () =>
    wordingKey(
      cityLookedUp('Milltown', 'Georgia', 2026, ['rankings', 'history', 'planning', 'signature']),
      cityLookedUp('Milltown', 'Georgia', 2026, ['schools', 'graduation', 'district']),
      wordsPrompt(
        { name: 'Milltown' },
        { stateName: 'Georgia' },
        { city: 'Milltown', rankings: [] },
      ),
    ),
  'city.story': () =>
    wordingKey(
      buildCityStoryPrompt({
        name: 'Milltown',
        state: 'GA',
        others: [
          {
            city: 'Oldtown',
            order: 'schools · homes · commute · life',
            opening: 'A ferry.',
          },
        ],
      }),
      // A direction kept and revised, from the city's research, beside a film that was liked.
      buildCityStoryPrompt({
        name: 'Milltown',
        state: 'GA',
        base: { angle: 'The mill.' },
        notes: 'Shorter on schools.',
        others: [],
        facts: { population: 30214 },
        reference: {
          city: 'Oldtown',
          lines: [
            {
              chapter: 'overview',
              seconds: 8,
              say: 'Oldtown began at a ferry.',
            },
          ],
        },
        research: { places: [], context: { differs: 'It kept its mill.' } },
      }),
    ),
  'city.shots': () =>
    wordingKey(
      queriesPrompt('Milltown', 'Georgia', [
        {
          chapter: 'history',
          shots: ['the mill wheel turning', 'the race from above'],
          highlights: ['The Mill'],
        },
        { chapter: 'outdoor', shots: ['the park at dusk'], highlights: [] },
      ]),
    ),
  'city.script': () =>
    wordingKey(
      cityScriptPrompt(cityAsk),
      // Nothing but the places; a draft sent back; a direction to follow beat by beat.
      cityScriptPrompt({
        ...cityAsk,
        angle: null,
        signature: null,
        usedOrders: [],
        schools: undefined,
        photoless: [],
        opening: [],
        cityOpening: false,
        telling: undefined,
      }),
      cityScriptPrompt({
        ...cityAsk,
        problems: ['line 2 names no place'],
        last: '{"lines":[]}',
      }),
      cityScriptPrompt({
        ...cityAsk,
        direction: [
          {
            chapter: 'overview',
            seconds: 9,
            say: 'Milltown kept its mill.',
            places: ['Mill Park'],
            shots: ['the wheel turning'],
            figures: [{ value: '30,214', label: 'people', source: 'Census 2025' }],
          },
        ],
      }),
    ),
  'city.cards': () =>
    wordingKey(
      cardsPrompt(
        [
          {
            say: 'About thirty thousand people live here.',
            shots: [{ callout: { type: 'stat', big: '30,214' } }],
          },
          { say: 'The mill opened in 1911.', shots: [{}] },
        ],
        { population: 30214 },
      ),
    ),
  'city.section': () =>
    wordingKey(
      ...CITY_FILM_SECTIONS.map((section) =>
        sectionPrompt({
          city: 'Milltown',
          state: 'GA',
          section,
          film,
          range: { start: 1, end: 2 },
          facts: { population: 30214 },
          places: cityPlaces,
          short,
          schools: section.key === 'schools' ? 'Mill High may be named.' : '',
          photoless: ['Lost Bridge'],
          notes: 'Say less of the bridge.',
        }),
      ),
      sectionPrompt({
        city: 'Milltown',
        state: 'GA',
        section: CITY_FILM_SECTIONS[0],
        film,
        range: { start: 0, end: 1 },
        facts: {},
        places: cityPlaces,
        short,
        schools: '',
        photoless: [],
      }),
    ),
  'area.script': () =>
    wordingKey(
      areaScriptPrompt({
        area: 'Greater Milltown',
        state: 'GA',
        research: {
          site: null,
          opening: 'Most of it is not Milltown.',
          parts: [{ name: 'North', cities: ['Oldtown'], known_for: 'Offices.' }],
          facts: [
            {
              chapter: 'commute',
              fact: 'The average trip is 32 minutes.',
              figure: '32 min',
              source: 'ACS 2024',
            },
            {
              chapter: 'budget',
              fact: 'A typical home sells for $410,000.',
              source: 'Zillow 2026',
            },
          ],
          places: [],
        },
        places: [
          {
            name: 'Mill Park',
            city: 'Milltown',
            chapter: 'living',
            shows: 'The park as it is.',
            photos: [photo('1aaaaaaa', 'Mill Park'), photo('1bbbbbbb', 'Mill Park', 0.8)],
          },
        ],
      }),
    ),
};

/** What a prompt is sent through: the Codex plan's runner and its three ways in, and Gemini's. */
const SENT = /\b(runCodex|askWords|askJson|askLong|geminiGenerate)\(/;

/**
 * Every file that sends a prompt, and the tracks that hold what it asks with
 * (phase1310; before it a list of the files whose prompts had none). A file
 * that begins to ask is named here with its track, or the test below says so.
 */
const ASKS: Record<string, readonly TrackKey[]> = {
  'lib/communities/facts-ask.ts': ['facts', 'city.facts', 'area.facts'],
  'lib/poi/film-recut.ts': ['lines.without'],
  // The catch-up call: its rules are `SUBJECT_RULES`, which the tagger's own text holds.
  'lib/poi/subject-box.ts': ['tag'],
  'lib/poi/vision-tagger.ts': ['tag'],
  'lib/poi/tour-orchestrator/curator.ts': ['curate'],
  'lib/poi/tour-orchestrator/narration.ts': ['lines.narration'],
  'lib/poi/tour-steps/area-script.ts': ['area.script'],
  'lib/poi/place-lines.ts': ['around.notes'],
  'lib/poi/tour-steps/city-profile.ts': ['city.profile'],
  'lib/poi/tour-steps/city-script.ts': ['city.script', 'city.cards'],
  'lib/poi/tour-steps/city-section.ts': ['city.section'],
  'lib/poi/tour-steps/city-shots.ts': ['city.shots'],
  'lib/poi/tour-steps/city-story.ts': ['city.story'],
  'lib/poi/tour-steps/fingerprint.ts': ['scenes'],
  'lib/poi/tour-steps/place-facts.ts': ['place.facts'],
  // `scripted` sends the told script's prompt and, for `retell`, the retelling's.
  'lib/poi/tour-steps/plan.ts': ['lines.told', 'lines.retell'],
  'lib/poi/tour-steps/research.ts': ['research', 'city.research', 'area.research'],
  '../../scripts/admin/city-around.ts': ['city.known'],
  '../../scripts/admin/translate-app.ts': ['translation'],
};

/** The files that send a prompt and have no track, each with why. */
const NO_TRACK: Record<string, string> = {
  'lib/insights/codex.ts': 'the Codex runner: it sends what it is given',
  'lib/ai/gemini.ts': 'the Gemini caller: it sends what it is given',
  'lib/ai/words.ts': '`askWords`: it sends what it is given',
  'lib/cities/ask.ts': '`askJson` and `askLong`: they send what they are given',
  'lib/poi/name-sign.ts':
    'finds the frame of an agent’s own video that reads the name: no part of a place’s content',
  'lib/bgm/lyria.ts': 'a music track’s title and tags: no part of a place’s content',
  '../../scripts/admin/bgm-styles.ts':
    'listens to a music track for a voice or a jolt: no part of a place’s content',
  '../../scripts/admin/generate-move-in-insights.ts':
    'a home’s cards, run by hand: a home is none of the three levels the tracks are kept for',
};

/** Every source file under a folder, tests left out, as a path from the web app. */
function sources(dir: string): string[] {
  return readdirSync(join(process.cwd(), dir), { withFileTypes: true }).flatMap((e) => {
    const at = `${dir}/${e.name}`;
    if (e.isDirectory()) return e.name === '__tests__' ? [] : sources(at);
    return /\.tsx?$/.test(e.name) && !/\.test\.tsx?$/.test(e.name) ? [at] : [];
  });
}

/** A day as the moment it began, so a day and a day-and-time sort together. */
const moment = (since: string) => (since.length === 10 ? `${since}T00:00` : since);

describe('the versions of what decides a place’s content', () => {
  it('has the prompt asked today as each prompt track’s newest wording (changed what is asked? add a row: a version where the part comes out otherwise, a `same` wording where it does not)', () => {
    const today = Object.fromEntries(Object.entries(ASKED_TODAY).map(([k, ask]) => [k, ask()]));
    const newest = Object.fromEntries(
      Object.keys(ASKED_TODAY).map((k) => [k, newestKey(k as TrackKey)]),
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
      const keys = versions.flatMap((r) => [r.key, ...(r.same ?? []).map((w) => w.key)]);
      const known = keys.filter((key): key is string => Boolean(key));
      expect(new Set(known).size, k).toBe(known.length);
      const began = versions.map((r) => r.since);
      expect([...began].sort(), k).toEqual(began);
      for (const r of versions) {
        expect(r.en && r.zh, `${k} v${r.v}`).toBeTruthy();
        // A version's later wordings follow it, in order, and each says what it changed.
        const order = [r.since, ...(r.same ?? []).map((w) => w.since)].map(moment);
        expect([...order].sort(), `${k} v${r.v}`).toEqual(order);
        for (const w of r.same ?? []) expect(w.en && w.zh, `${k} v${r.v}`).toBeTruthy();
      }
    }
  });

  it('keeps the curator’s number: a reading kept under it or later stands', () => {
    expect(currentVersion('curate')).toBe(CURATOR_READS_FROM);
  });

  it('counts a wording that asks the same of the part as no version of its own', () => {
    // Six wordings of the research prompt only changed what of the facts was asked in it (owner 2026-12-26).
    expect(currentVersion('research')).toBe(7);
    expect(versionsOf('research').at(-1)?.same?.length).toBe(6);
    // A community's facts are one track, and the first production ask is its first version (owner 2026-12-27).
    expect(versionsOf('facts').map((r) => r.v)).toEqual([1]);
    expect(TRACK_KEYS.filter((k) => /facts\.(ask|words)$/.test(k))).toEqual([]);
  });

  it('says which version something made at a moment stood on', () => {
    expect(versionAt('plan.rules', '2026-12-21T10:00:00Z')).toBe(1);
    expect(versionAt('plan.rules', '2026-12-24T16:30:00.000Z')).toBe(3);
    expect(versionAt('plan.rules', '2026-12-25T00:00:00Z')).toBe(5);
    expect(versionAt('facts', '2026-12-20T00:00:00Z')).toBe(0);
    // The drafts before the facts' first version are no versions.
    expect(versionAt('facts', '2026-12-25T12:00:00Z')).toBe(0);
    expect(versionAt('facts', '2026-12-28T00:00:00Z')).toBe(1);
    expect(currentVersion('plan.rules')).toBe(5);
  });

  it('names, with its track, every file that sends a prompt (a new one that asks? give it a track)', () => {
    const asking = ['lib', 'app', '../../scripts/admin']
      .flatMap(sources)
      .filter((file) => SENT.test(readFileSync(join(process.cwd(), file), 'utf8')));
    expect(asking.filter((file) => !(file in ASKS) && !(file in NO_TRACK))).toEqual([]);
    // And the other way: nothing named here that is gone, or named twice.
    for (const file of [...Object.keys(ASKS), ...Object.keys(NO_TRACK)])
      expect(() => readFileSync(join(process.cwd(), file)), file).not.toThrow();
    expect(Object.keys(ASKS).filter((file) => file in NO_TRACK)).toEqual([]);
  });

  it('has a file that asks for every prompt track, and no track of rules among them', () => {
    const asked = new Set(Object.values(ASKS).flat());
    for (const k of asked) expect(TRACKS[k].kind, k).toBe('prompt');
    expect(TRACK_KEYS.filter((k) => TRACKS[k].kind === 'prompt' && !asked.has(k))).toEqual([]);
  });
});
