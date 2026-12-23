/**
 * What each step of a community's film read and what it made, from the run's
 * `step_results` (phase1183) — a city's has been on its page since phase875
 * (`lib/cities/step-io.ts`, whose shapes and small readers this uses). PURE —
 * the admin page draws it.
 */
import {
  type IORow,
  type Rec,
  type StepIO,
  arr,
  fetchIO,
  num,
  obj,
  plural,
  resolveIO,
  stepIO,
  str,
  summary,
} from '@/lib/cities/step-io';

/** A photo a person kept out of this community's film only, not out of every film. */
export interface RejectedHere {
  id: string;
  place: string;
  description?: string;
}

/** What the page holds beside the run. */
export interface CommunityStepContext {
  /** Place names by poi id: `around` and the facts are kept by id. */
  placeNames: Record<string, string>;
  /** The photo table's rows, for a person's verdicts on the photos themselves. */
  photos: ReadonlyArray<{
    id: string;
    status?: string | null;
    rejection_reason?: string | null;
    reviewed_by?: string | null;
    poi_name?: string | null;
    ai_tags?: Record<string, unknown> | null;
  }>;
  rejectedHere: readonly RejectedHere[];
}

const count = (v: unknown) => (num(v) === undefined ? undefined : String(v));

/** A step's refusal or failure: its code, and what it said. */
const failure = (s: Rec) => [str(s.error), str(s.message)].filter(Boolean).join(': ') || undefined;

/** Strings of a list, one row each. */
const lines = (v: unknown, tone: IORow['tone']): IORow[] =>
  (Array.isArray(v) ? v : []).flatMap((x) => {
    const title = str(x);
    return title ? [{ title, tone }] : [];
  });

/** How many of each, most first. */
function tally(values: ReadonlyArray<string | undefined>): IORow[] {
  const n = new Map<string, number>();
  for (const v of values) if (v) n.set(v, (n.get(v) ?? 0) + 1);
  return [...n].sort((a, b) => b[1] - a[1]).map(([title, x]) => ({ title, note: String(x) }));
}

/** Both agents' answers; runs since 2026-08-19 have one. */
const answers = (r: Rec) =>
  Object.values(obj(obj(r.agent_research).agents)).map((a) => obj(obj(a).parsed));

const byName = (rows: Rec[]) => [...new Map(rows.map((x) => [str(x.name) ?? '', x])).values()];
const researched = (r: Rec) => byName(answers(r).flatMap((p) => arr(p.pois)));
const everyday = (r: Rec) => byName(answers(r).flatMap((p) => arr(p.around)));

const miles = (v: unknown) => (num(v) === undefined ? undefined : `${v} mi`);

const read = {
  research: (r: Rec) => {
    const n = researched(r).length;
    return n ? `research: ${plural(n, 'place')} it proposed` : 'research: not run yet';
  },
  resolve: (r: Rec) => {
    const n = arr(obj(r.resolve).resolved).length;
    return n ? `resolve: ${plural(n, 'place')} on the map` : 'resolve: not run yet';
  },
  plan: (r: Rec) => {
    const n = obj(r.photos).narration ? arr(obj(r.photos).shots).length : 0;
    if (n) return `plan: the shot list, ${plural(n, 'shot')}`;
    return obj(r.plan).error ? 'plan: refused, no shot list' : 'plan: not run yet';
  },
};

function researchIO(r: Rec): StepIO {
  const a = obj(obj(obj(r.agent_research).agents).gemini_a);
  const place = obj(obj(r.agent_research).community);
  const usage = obj(a.usage);
  const model = str(a.model);
  const places = researched(r);
  const site = answers(r).flatMap((p) => str(p.community_site) ?? [])[0];
  const angle = answers(r).flatMap((p) => str(p.narrative_angle) ?? [])[0];
  return {
    reads: [
      `the community's name, city, ZIP and centre${
        str(place.name)
          ? `: ${[str(place.name), str(place.city), str(place.zip)].filter(Boolean).join(', ')}`
          : ''
      }`,
      a.mode === 'from_memory'
        ? `a call on ${model ?? 'the research model'}, answered from memory`
        : `a searching call on ${model ?? 'the research model'}`,
    ],
    summary: summary([
      ['Model', model],
      ['Tokens in', num(usage.input_tokens)?.toLocaleString('en-US')],
      ['Tokens out', num(usage.output_tokens)?.toLocaleString('en-US')],
      ['Places', places.length ? String(places.length) : undefined],
      ['Everyday places', everyday(r).length ? String(everyday(r).length) : undefined],
      ['Search failed', str(a.grounded_error)],
      // A failed search leaves its reason here and no `agent_research`.
      ['Error', str(a.error) ?? str(obj(r.research_progress).error)],
    ]),
    sections: [
      { title: 'Angle', rows: angle ? [{ title: angle }] : [] },
      { title: "The community's own site", rows: site ? [{ title: site, href: site }] : [] },
      {
        title: 'Places',
        rows: places.map((p) => ({
          title: str(p.name) ?? '',
          text: str(p.why),
          note: [str(p.bucket), miles(p.approx_miles)].filter(Boolean).join(' · '),
          // An address, or a word for where it came from.
          href: str(p.source)?.startsWith('http') ? str(p.source) : undefined,
        })),
      },
      {
        title: 'Everyday places (the page after the film)',
        rows: everyday(r).map((k) => ({
          title: str(k.name) ?? '',
          text: str(k.highlight),
          note: miles(k.approx_miles),
        })),
      },
      {
        title: 'Not filled',
        rows: answers(r)
          .flatMap((p) => arr(p.buckets_deliberately_skipped))
          .map((s) => ({ title: str(s.bucket) ?? '', text: str(s.why), tone: 'muted' as const })),
      },
    ],
  };
}

function photosIO(r: Rec, ctx: CommunityStepContext): StepIO {
  const names = new Map(
    arr(obj(r.resolve).resolved).map((p) => [str(p.place_id) ?? '', str(p.name) ?? '']),
  );
  // Kept by Google place id; a place approved by hand, by our own.
  const results = Object.entries(obj(obj(r.photos).results)).map(
    ([id, v]) => [names.get(id) || ctx.placeNames[id] || id, obj(v)] as const,
  );
  const total = (key: string) => String(results.reduce((n, [, x]) => n + (num(x[key]) ?? 0), 0));
  const row = ([title, x]: readonly [string, Rec]): IORow => {
    // A place that could not be stored says why where the others count.
    if (typeof x.skipped === 'string') return { title, text: x.skipped, tone: 'bad' };
    const fetched = num(x.fetched) ?? 0;
    const reused = num(x.reused) ?? 0;
    // Google renames its photos, so one stored before may not be counted.
    if (fetched + reused === 0)
      return {
        title,
        text: 'nothing fetched: it has photos from before, or Google has none',
        tone: 'muted',
      };
    return { title, text: `${fetched} fetched, ${reused} used again` };
  };
  return {
    reads: [read.resolve(r), 'Google Places: photos of each place that has none stored'],
    summary: results.length
      ? [
          ['Places', String(results.length)],
          ['Fetched', total('fetched')],
          ['Used again', total('reused')],
        ]
      : [],
    sections: [{ title: "Google's photos per place", rows: results.map(row) }],
  };
}

function ingestIO(r: Rec): StepIO {
  const s = obj(r.ingest);
  const pages = arr(s.pages);
  return {
    reads: [
      "the community's own site and the pages under it, each read once",
      'the other pages ticked in the sources panel below',
    ],
    summary: summary([
      ['Photos added', count(s.added)],
      ['Pages read', count(s.pages_done)],
      ['Pages left', num(s.pages_left) ? count(s.pages_left) : undefined],
      ['Note', str(s.note)],
      ['Error', failure(s)],
    ]),
    sections: [
      {
        title: 'Pages',
        rows: pages.map((p) => ({
          title: str(p.label) ?? str(p.url) ?? '',
          text:
            str(p.error) ??
            `${num(p.found) ?? 0} pictures found, ${num(p.added) ?? 0} added, ${num(p.skipped) ?? 0} skipped`,
          href: str(p.url),
          tone: str(p.error) ? ('bad' as const) : undefined,
        })),
      },
    ],
  };
}

function listingsIO(r: Rec): StepIO {
  const s = obj(r.listings);
  return {
    reads: [
      'the FMLS feed: the galleries of the newest homes for sale in the community',
      "the feed's own label on each photo (Pool, Community, Aerial View…)",
    ],
    summary: summary([
      ['Photos added', count(s.added)],
      ['Homes', count(s.listings)],
      ['Skipped', str(s.skipped)],
      ['Note', str(s.note)],
      ['Error', failure(s)],
    ]),
    sections: [
      {
        title: 'Listings the photos came from',
        rows: (Array.isArray(s.listing_ids) ? s.listing_ids : []).flatMap((id) =>
          str(id) ? [{ title: `FMLS ${str(id)}` }] : [],
        ),
      },
    ],
  };
}

function aroundIO(r: Rec, ctx: CommunityStepContext): StepIO {
  const s = obj(r.around);
  const known = everyday(r).length;
  return {
    reads: [
      known
        ? `research: ${plural(known, 'everyday place')} and a sentence on each`
        : read.research(r),
      'the place library, then Google Maps: well-rated places of each kind within 5 miles',
    ],
    summary: summary([
      ['Candidates', count(s.candidates)],
      ['Map searches', count(s.searches)],
      ['New places', count(s.added)],
      ['Photos', count(s.photos)],
      ['Sentences written', count(s.written)],
      ['Error', failure(s) ?? str(s.notes_error)],
    ]),
    sections: [
      {
        title: "Each place's sentence",
        rows: Object.entries(obj(s.highlights)).map(([id, text]) => ({
          title: ctx.placeNames[id] ?? id,
          text: str(text),
        })),
      },
    ],
  };
}

/** A person's verdicts. They are on the photos, not on the run. */
function reviewIO(r: Rec, ctx: CommunityStepContext): StepIO {
  const kept = num(obj(r.filter).kept);
  const byHand = (status: string) => ctx.photos.filter((p) => p.reviewed_by && p.status === status);
  const everywhere = byHand('rejected');
  // A photo refused for what it is has both verdicts; it is listed once.
  const out = new Set(everywhere.map((p) => p.id));
  const here = ctx.rejectedHere.filter((p) => !out.has(p.id));
  return {
    reads: [
      kept === undefined
        ? 'Tag & Filter: not run yet'
        : `Tag & Filter: ${plural(kept, 'photo')} kept`,
      'your verdicts, in the photo table below and on /review',
    ],
    summary: [
      ['Approved by hand', String(byHand('approved').length)],
      ['Rejected everywhere', String(everywhere.length)],
      ['Rejected here only', String(here.length)],
    ],
    sections: [
      {
        title: 'Rejected everywhere',
        rows: everywhere.map((p) => ({
          title: p.poi_name ?? '',
          text: str(p.ai_tags?.description),
          note: p.rejection_reason ?? undefined,
        })),
      },
      {
        title: 'Rejected here only',
        rows: here.map((p) => ({ title: p.place, text: p.description })),
      },
    ],
  };
}

function planIO(r: Rec, ctx: CommunityStepContext): StepIO {
  const p = obj(r.photos);
  const narration = obj(p.narration);
  // The fetch leaves a first arrangement where the plan goes; a plan has lines.
  const planned = Boolean(p.narration);
  const shots = planned ? arr(p.shots) : [];
  const parts = arr(narration.sections);
  const story = obj(p.story);
  // The way it is told, where one was named or chosen; `story` may still be
  // the plan's from before that.
  const telling = obj(r.telling);
  const told = str(telling.key) ?? str(story.key);
  const why = str(telling.why) ?? (told === str(story.key) ? str(story.why) : undefined);
  const kept = obj(p.kept);
  const facts = obj(r.place_facts);
  const factRows = (title: string, of: unknown): IORow[] =>
    arr(of).map((f) => ({ title, text: str(f.fact), href: str(f.source) }));
  const given = [
    ...factRows('The neighborhood', facts.neighborhood),
    ...Object.entries(obj(facts.places)).flatMap(([id, x]) =>
      factRows(ctx.placeNames[id] ?? id, obj(x).facts),
    ),
  ];
  const notes = (v: unknown, tone: IORow['tone']) =>
    arr(v).map((w) => ({ title: str(w.code) ?? '', text: str(w.detail), tone }));
  const replaced = (v: unknown) => (Array.isArray(v) && v.length ? String(v.length) : undefined);
  return {
    reads: [
      read.resolve(r),
      "those places' usable photos, one copy of each picture",
      ...(num(obj(r.length).seconds) ? [`a length named for it: ${obj(r.length).seconds} s`] : []),
      ...(given.length ? [`${plural(given.length, 'fact')} looked up, each with its page`] : []),
    ],
    summary: summary([
      ['Error', failure(obj(r.plan))],
      ['Told as', told],
      ['Shots', shots.length ? String(shots.length) : undefined],
      ['Lines', count(arr(narration.segments).length || undefined)],
      ['Voice', str(narration.voice)],
      ['Music', str(obj(p.bgm).title)],
      ['Shots replaced', replaced(kept.replaced)],
      ['Shots added', replaced(kept.added)],
      ['Error', str(narration.error)],
    ]),
    sections: [
      {
        title: 'Why it is told this way',
        rows: summary([
          ['Reason', why],
          ['Theme', str(story.theme)],
        ]).map(([title, text]) => ({ title, text })),
      },
      {
        title: 'Narration',
        rows: arr(narration.segments).map((g, i) => {
          const places = parts[num(g.index) ?? i]?.places;
          return {
            title: `${num(g.startS) ?? 0}–${num(g.endS) ?? 0} s`,
            text: str(g.text),
            note: Array.isArray(places) ? places.join(', ') : undefined,
          };
        }),
      },
      {
        title: 'Shots',
        rows: shots.map((s, i) => ({
          title: `${i + 1} · ${str(s.label) ?? str(s.poi_name) ?? ''}`,
          note: [
            str(s.bucket),
            str(s.engine),
            str(s.move),
            num(s.duration_s) !== undefined ? `${s.duration_s} s` : undefined,
          ]
            .filter(Boolean)
            .join(' · '),
        })),
      },
      { title: 'Facts it was given', rows: given },
      {
        title: 'Why photos were left out',
        rows: planned ? tally(arr(p.dropped).map((d) => str(d.reason))) : [],
      },
      {
        title: 'Warnings',
        rows: [
          ...(planned ? notes(obj(p.plan).violations, 'bad') : []),
          ...lines(narration.warnings, 'muted'),
          ...(planned ? notes(obj(p.plan).warnings, 'muted') : []),
        ],
      },
    ],
  };
}

/** One chip's input and output, or null for a step with nothing to show. PURE. */
export function communityStepIO(
  step: string,
  stepResults: unknown,
  ctx: CommunityStepContext,
): StepIO | null {
  const r = obj(stepResults);
  switch (step) {
    case 'research':
      return researchIO(r);
    case 'resolve':
      return {
        ...resolveIO(r),
        reads: [
          read.research(r),
          'Google Maps: each name looked up, kept within 7 miles',
          "the community's own places on Google, and well-rated ones nearby where research was short",
        ],
      };
    case 'photos':
      return photosIO(r, ctx);
    case 'ingest':
      return ingestIO(r);
    case 'listings':
      return listingsIO(r);
    case 'schools':
      return fetchIO(r, 'schools', 'schools', 'school', (x) => str(x.result), [
        'the nearby schools with no usable photo',
        "each one's own website; more of Google's for the nearest when the film has no school",
      ]);
    case 'tag':
      return stepIO('tag', r);
    case 'fingerprint': {
      const s = obj(r.fingerprint);
      return {
        reads: ["the places' photos not fingerprinted before"],
        summary: summary([
          ['Fingerprinted', count(s.hashed)],
          ['Failed', num(s.failed) ? count(s.failed) : undefined],
          ['Error', failure(s)],
        ]),
        sections: [],
      };
    }
    case 'around':
      return aroundIO(r, ctx);
    case 'review':
      return reviewIO(r, ctx);
    case 'plan':
      return planIO(r, ctx);
    case 'generate': {
      const s = obj(r.generate);
      return {
        reads: [read.plan(r)],
        summary: summary([
          ['Shots', r.generate ? String(arr(s.shots).length) : undefined],
          ['New clips', count(s.created)],
          ['Clips reused', count(s.reused)],
          ['Made again', num(s.requeued) ? count(s.requeued) : undefined],
        ]),
        sections: [{ title: 'By engine', rows: tally(arr(s.shots).map((x) => str(x.engine))) }],
      };
    }
    case 'explore': {
      const s = obj(r.explore);
      return {
        reads: [
          'county parcel values, the nearest highway, hospital, fire station and flood zone',
          'the drive to each place of work',
          "the film's shots, for the cover",
        ],
        summary: summary([
          ['Links on the page', count(s.links)],
          ['Note', str(s.note)],
          ['Error', failure(s)],
        ]),
        sections: [{ title: 'Notes', rows: lines(s.warnings, 'muted') }],
      };
    }
    case 'assemble': {
      const s = obj(r.assemble);
      return {
        reads: [read.plan(r), 'its narration and music', 'the clips'],
        summary: summary([
          ['Shots in the cut', r.assemble ? String(arr(s.ordered).length) : undefined],
          ['Clips not ready', num(s.notReady) ? count(s.notReady) : undefined],
        ]),
        sections: [
          {
            title: 'The film, in order',
            rows: arr(s.ordered).map((x, i) => ({
              title: `${i + 1} · ${str(x.label) ?? str(x.poi_name) ?? ''}`,
              note: num(x.duration_s) !== undefined ? `${x.duration_s} s` : undefined,
            })),
          },
        ],
      };
    }
    default:
      return null;
  }
}
