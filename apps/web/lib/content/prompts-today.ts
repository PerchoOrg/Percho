import { buildResearchPrompt } from '@/lib/ai/community-tour-prompt';
import {
  buildCityKnownPrompt,
  buildPlaceNotesCheckPrompt,
  buildPlaceNotesPrompt,
} from '@/lib/ai/community-tour-prompt';
import {
  areaPartsPrompt,
  buildAreaResearchCheckPrompt,
  buildAreaResearchPrompt,
} from '@/lib/cities/area-research';
import { CITY_FILM_SECTIONS } from '@/lib/cities/chapters';
import { buildCityResearchPrompt } from '@/lib/cities/city-research';
import type { PoolPhoto } from '@/lib/cities/photo-pool';
import { buildCityStoryPrompt } from '@/lib/cities/story';
import { employersPrompt, workFiguresPrompt } from '@/lib/cities/work';
import { sectionPrompt as factSectionPrompt } from '@/lib/communities/fact-sections';
import { tierPrompt } from '@/lib/communities/fact-tiers';
import { buildFactsCheckPrompt } from '@/lib/communities/facts-check';
import { cityPagesPrompt, countyPagesPrompt } from '@/lib/communities/find-links';
import { buildFactsPrompt } from '@/lib/communities/own-lines';
import { checkPrompt, rewritePrompt } from '@/lib/communities/plain-facts';
import {
  buildAreaFactsPrompt,
  buildCityFactsPrompt,
  printedOnCityPage,
} from '@/lib/communities/wider-facts';
import { filmPrompt, linePrompt, scriptPrompt, shorterPrompt } from '@/lib/lang/translate-prompts';
import { buildElsewherePrompt } from '@/lib/poi/elsewhere';
import { withoutPrompt } from '@/lib/poi/film-recut';
/**
 * Every prompt a step asks with, as it is asked today, for one fixed place
 * (phase1349). They were built inside `versions.test.ts`, which holds each
 * track's newest key to them; /review's Versions tab shows them too (owner
 * 2026-12-27: 「具体的prompt可以做成一个点击才出现的悬浮框」), so they are built
 * here and the test reads them. The place is made up: what is shown is the
 * wording, not an ask that was sent.
 */
import { buildViewPrompt } from '@/lib/poi/photo-view';
import { CURATOR_PROMPT } from '@/lib/poi/tour-orchestrator/curator';
import { INSIGHT_ANGLES } from '@/lib/poi/tour-orchestrator/insights';
import { buildNarrationPrompt, buildSections } from '@/lib/poi/tour-orchestrator/narration';
import { openingWherePrompt } from '@/lib/poi/tour-orchestrator/opening-where';
import type { OwnFact } from '@/lib/poi/tour-orchestrator/own-facts';
import { type PickAsk, pickPrompt } from '@/lib/poi/tour-orchestrator/pick-pictures';
import {
  checkPrompt as checkPlaceFacts,
  factsPrompt as placeFactsPrompt,
} from '@/lib/poi/tour-orchestrator/place-facts';
import { type RetellAsk, retellPrompt } from '@/lib/poi/tour-orchestrator/retell';
import { aboutPlace, mustKnow } from '@/lib/poi/tour-orchestrator/telling';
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

const all = (...prompts: string[]): string[] => prompts;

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
const lakeFacts: OwnFact[] = [
  {
    side: 'good',
    line: 'Fish and paddle on the lake',
    why: 'Owners may keep a boat at the dock.',
    source: 'https://hoa.org',
  },
  {
    side: 'watch',
    line: 'No swimming in the lake',
    why: 'The rules of 2024 forbid it.',
    source: 'https://hoa.org',
  },
];
const pickAsk: PickAsk<ReturnType<typeof shot>> = {
  ...of,
  stops: [itself, pool, mill],
  own: lakeFacts,
  room: 26,
};
const retellAsk = (telling: RetellAsk['telling']): RetellAsk => ({
  ...of,
  telling,
  mustKnow: mustKnow(telling),
  chains: ['Publix'],
  others: ['It opens on the lake.'],
  own: lakeFacts,
  where: ['Downtown Millbrook lies about 4 miles by road to the east.'],
  frames: [
    { place: 'Lake Heights Clubhouse', placeId: null, seen: 'a lawn', kind: 'own' },
    { place: 'Lake Elementary School', placeId: 'school', seen: 'a brick front', kind: 'schools' },
    {
      place: 'The Mill',
      placeId: 'mill',
      seen: 'a water wheel',
      away: '0.6 mi',
      clip_s: 4,
      kind: 'do',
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

/**
 * Each prompt track's prompts as they are asked today, built for one fixed
 * place: a community's research is its one prompt; the others are every prompt
 * of the track, in the order their key is made from.
 */
export const PROMPTS_TODAY: Record<string, () => string[]> = {
  research: () => [buildResearchPrompt(lake)],
  // A level's facts are one track: the ask's prompt and the two of the plain-words pass together —
  // and the check that holds each fact against its page.
  facts: () =>
    all(
      buildFactsPrompt({ ...lake, website: 'https://lakeheights.org' }),
      buildFactsCheckPrompt(lake, [{ id: 'f1', side: 'good', ...fact }]),
      ...wording('community'),
    ),
  'facts.section': () => [
    factSectionPrompt(lake, [{ id: 'g0', side: 'good', line: fact.line, why: fact.why }]),
  ],
  // One ask a level: they differ in who reads and what the place is.
  'facts.tier': () =>
    all(
      ...(['community', 'city', 'area'] as const).map((level) =>
        tierPrompt(level, lake, [{ id: 'f1', line: fact.line, why: fact.why }]),
      ),
    ),
  'area.parts': () =>
    all(
      areaPartsPrompt({ name: 'Greater Milltown', state: 'GA' }),
      areaPartsPrompt({ name: 'Greater Milltown', state: 'GA', censusName: 'Milltown-Mill, GA' }),
    ),
  'work.employers': () =>
    all(
      employersPrompt({ name: 'Milltown', state: 'GA' }),
      employersPrompt({ name: 'Milltown', state: 'GA', county: 'Mill' }),
      employersPrompt({ name: 'Milltown', state: 'GA', county: 'Mill', jobs: 14000 }),
    ),
  // A city's ask and an area's: the two differ in what "centres" asks for.
  'work.figures': () =>
    all(
      workFiguresPrompt({ name: 'Milltown', state: 'GA', level: 'city' }, [fact]),
      workFiguresPrompt({ name: 'Greater Milltown', state: 'GA', level: 'area' }, [fact]),
    ),
  'city.facts': () =>
    all(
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
      buildFactsCheckPrompt(
        { name: 'Milltown', state: 'GA' },
        [{ id: 'f1', side: 'good', ...fact }],
        'city',
      ),
      ...wording('city'),
    ),
  'area.facts': () =>
    all(
      buildAreaFactsPrompt({ name: 'Greater Milltown', state: 'GA' }),
      buildAreaFactsPrompt({
        name: 'Greater Milltown',
        coreCity: 'Milltown',
        state: 'GA',
        censusName: 'Milltown-Oldtown, GA-AL',
        states: ['GA', 'AL'],
        counties: 12,
        website: 'https://milltownregion.org',
      }),
      buildFactsCheckPrompt(
        { name: 'Greater Milltown', city: 'Milltown', state: 'GA' },
        [{ id: 'f1', side: 'good', ...fact }],
        'area',
      ),
      ...wording('area'),
    ),
  'around.notes': () =>
    all(
      buildPlaceNotesPrompt(saidPlaces),
      buildPlaceNotesCheckPrompt(
        saidPlaces.map((p) => ({ ...p, line: 'Let your dog loose in the dog run.' })),
      ),
    ),
  tag: () => all(SYSTEM),
  'tag.view': () => all(buildViewPrompt({ place: 'Mill Park', town: 'Milltown, GA' })),
  curate: () => all(CURATOR_PROMPT),
  'city.research': () =>
    all(buildCityResearchPrompt({ name: 'Milltown', state: 'GA', lat: 34, lng: -84 })),
  'city.known': () =>
    all(
      buildCityKnownPrompt({ name: 'Milltown', state: 'GA' }),
      buildCityKnownPrompt({
        name: 'Milltown',
        state: 'GA',
        fill: { kinds: ['eat'], have: ['Mill Park'] },
      }),
    ),
  // A city whose county is known, one whose county is not, and a county.
  'place.links': () =>
    all(
      cityPagesPrompt('Milltown', 'Mill', 'GA'),
      cityPagesPrompt('Milltown', null, 'GA'),
      countyPagesPrompt('Mill', 'GA'),
    ),
  // The ask, and the check that holds every fact and school figure against its page.
  'area.research': () =>
    all(
      buildAreaResearchPrompt({ name: 'Greater Milltown', state: 'GA' }),
      buildAreaResearchPrompt({
        name: 'Greater Milltown',
        state: 'GA',
        censusName: 'Milltown-Oldtown, GA-AL',
        counties: 12,
      }),
      buildAreaResearchCheckPrompt(
        { name: 'Greater Milltown', state: 'GA' },
        {
          site: null,
          opening: null,
          parts: [],
          schools: {
            run: 'Three counties have five districts.',
            measure: 'SAT average, class of 2026',
            state: { figure: '1,030', url: 'https://doe.example/state' },
            districts: [
              { name: 'Mill County Schools', figure: '1,100', url: 'https://doe.example/mill' },
            ],
          },
          facts: [
            {
              chapter: 'commute',
              fact: 'The average trip is 32 minutes.',
              figure: '32 min',
              source: 'ACS 2024',
              url: 'https://census.gov/x',
            },
          ],
          places: [],
        },
      ),
    ),
  'place.facts': () =>
    all(
      ...[true, false].map((inTown) =>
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
          aboutPlace(inTown),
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
  'pictures.pick': () =>
    all(
      pickPrompt(pickAsk),
      // A community with no Facts; no picture of the community itself; a choice sent back.
      pickPrompt({ ...pickAsk, own: [] }),
      pickPrompt({ ...pickAsk, stops: [mill] }),
      pickPrompt(pickAsk, refused),
    ),
  'tag.elsewhere': () =>
    all(
      buildElsewherePrompt({ ...of, sold: { sales: 12, share: { pool: 0.92, tennis: 0.75 } } }),
      // Too few homes sold to say what is shared.
      buildElsewherePrompt({ ...of, sold: null }),
      // A picture of a web page, its file named in words.
      buildElsewherePrompt({ ...of, sold: null, file: 'park-place-smyrna.png' }),
    ),
  'lines.retell': () =>
    all(
      ...(['neighbor', 'guide', 'one-story'] as const).map((t) => retellPrompt(retellAsk(t))),
      // A community with no Facts, placed nowhere, its pictures in no parts.
      retellPrompt({
        ...retellAsk('guide'),
        own: [],
        where: [],
        frames: retellAsk('guide').frames.map(({ kind: _, ...frame }) => frame),
      }),
      // No picture of the community itself.
      retellPrompt({ ...retellAsk('guide'), frames: retellAsk('guide').frames.slice(1) }),
      retellPrompt(retellAsk('neighbor'), refused),
    ),
  'lines.where': () => {
    const ask = {
      name: lake.name,
      line: 'Lake Heights has a lake of its own.',
      placed: {
        county: 'Mill',
        addressCity: 'Lakeview',
        insideAddressCity: false,
        insideOther: 'Millbrook',
        near: [{ name: 'Millbrook', side: 'east', miles: 4 }],
      },
    };
    return all(openingWherePrompt(ask), openingWherePrompt(ask, refused));
  },
  'lines.narration': () =>
    all(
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
    all(
      withoutPrompt('The Mill and the park sit close.', ['The Mill']),
      withoutPrompt('The Mill, the park and the square sit close.', ['The Mill', 'the square']),
    ),
  scenes: () =>
    all(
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
    all(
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
      scriptPrompt(['The lake came first.']),
    ),
  'city.profile': () =>
    all(
      cityLookedUp('Milltown', 'Georgia', 2026, ['rankings', 'history', 'planning', 'signature']),
      cityLookedUp('Milltown', 'Georgia', 2026, ['schools', 'graduation', 'district']),
      wordsPrompt(
        { name: 'Milltown' },
        { stateName: 'Georgia' },
        { city: 'Milltown', rankings: [] },
      ),
    ),
  'city.story': () =>
    all(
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
    all(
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
    all(
      cityScriptPrompt(cityAsk),
      // Its photographs read for their views, and the opening the views chose.
      cityScriptPrompt({
        ...cityAsk,
        places: cityPlaces.map((p) => ({
          ...p,
          photos: p.photos.map((ph) => ({
            ...ph,
            view: {
              vantage: 'air' as const,
              light: 'day' as const,
              shows: 'town_centre' as const,
              life: 'some' as const,
              warped: false,
              opens: 'strong' as const,
            },
          })),
        })),
        openingShot: { id: '2aaaaaaa', description: 'The square from the air.', place: 'Milltown' },
      }),
      // Told from the city's Facts, as every city that has them is.
      cityScriptPrompt({
        ...cityAsk,
        living: [
          {
            side: 'good',
            line: 'No town property tax on your home',
            why: 'In 2025 Milltown charged $0 and Oldtown $272.10.',
            source: 'https://www.milltown.example/tax',
          },
          {
            side: 'watch',
            line: 'Trucks crowd the Highway 53 exit',
            why: 'The 2025 town plan says so.',
            source: 'https://www.milltown.example/plan',
          },
        ],
      }),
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
    all(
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
    all(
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
    all(
      areaScriptPrompt({
        area: 'Greater Milltown',
        state: 'GA',
        research: {
          site: null,
          opening: 'Most of it is not Milltown.',
          parts: [
            {
              name: 'North',
              cities: ['Oldtown'],
              known_for: 'Offices.',
              homes: '$400K–$500K',
              jobs: ['Mill Park offices'],
              rail: 'none',
              miles: 12,
            },
          ],
          schools: {
            run: 'Three counties have five districts.',
            measure: 'SAT average, class of 2026',
            state: { figure: '1,030' },
            districts: [{ name: 'Mill County Schools', part: 'North', figure: '1,100' }],
          },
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
        page: [
          {
            chapter: 'living',
            side: 'watch',
            line: '47 days a year reach 90°F',
            why: 'Most fall between June and September.',
            source: 'ncei.noaa.gov',
          },
        ],
      }),
    ),
};
