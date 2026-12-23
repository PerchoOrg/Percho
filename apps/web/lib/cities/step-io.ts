/**
 * What each step of a city's film read and what it made, from the run's
 * `step_results` (phase875). PURE — the admin page draws it.
 *
 * Owner 2026-12-10: 「现在admin里有16个步骤 只有前两个有具体的output, 现在把
 * 每一步的input and output的显示出来」. Each step's result was on the run all
 * along; the page showed a chip and at most a count.
 */
import { CLAUDE_PRICE, GEMINI_PRICE } from '@/lib/ai/prices';

export interface IORow {
  title: string;
  text?: string;
  /** Small, after the text: a kind, a count, a reason. */
  note?: string;
  href?: string;
  tone?: 'ok' | 'bad' | 'muted';
}

export interface StepIO {
  /** What the step read, one line each. */
  reads: string[];
  /** The step's outcome in figures. */
  summary: Array<[string, string]>;
  sections: Array<{ title: string; rows: IORow[] }>;
}

export type Rec = Record<string, unknown>;
export const obj = (v: unknown): Rec =>
  v && typeof v === 'object' && !Array.isArray(v) ? (v as Rec) : {};
export const arr = (v: unknown): Rec[] => (Array.isArray(v) ? v.map(obj) : []);
export const str = (v: unknown): string | undefined =>
  typeof v === 'string' && v.trim() ? v.trim() : typeof v === 'number' ? String(v) : undefined;
export const num = (v: unknown): number | undefined => (typeof v === 'number' ? v : undefined);
export const plural = (n: number, one: string) => `${n} ${one}${n === 1 ? '' : 's'}`;

/**
 * US dollars per million tokens, input and output — the two clients' own
 * tables (`lib/ai/prices.ts`). Searches are billed apart
 * and not in these figures.
 */
const priceOf = (model: string): [number, number] | undefined => {
  const claude = CLAUDE_PRICE[model];
  return GEMINI_PRICE[model] ?? (claude ? [claude[0], claude[1]] : undefined);
};

/** "$0.72", from a call's tokens at the model's list price. PURE. */
export function costOf(model: string | undefined, usage: unknown): string | undefined {
  const u = obj(usage);
  const price = model ? priceOf(model) : undefined;
  const input = num(u.input) ?? num(u.input_tokens);
  if (!price || input === undefined) return undefined;
  const output = (num(u.output) ?? num(u.output_tokens) ?? 0) + (num(u.thinking) ?? 0);
  return `$${((input * price[0] + output * price[1]) / 1e6).toFixed(2)}`;
}

const duration = (seconds: number | undefined) =>
  seconds === undefined
    ? undefined
    : seconds < 90
      ? `${seconds} s`
      : `${Math.floor(seconds / 60)} min ${seconds % 60} s`;

export const summary = (pairs: Array<[string, string | undefined]>): Array<[string, string]> =>
  pairs.filter((p): p is [string, string] => p[1] !== undefined && p[1] !== '');

const research = (r: Rec) =>
  obj(obj(obj(r.agent_research).agents).gemini_a) as Rec & { parsed?: unknown };

/** Place names by Google place id, from `resolve`. */
const placeNames = (r: Rec) =>
  new Map(
    arr(obj(r.resolve).resolved).flatMap((p) =>
      str(p.place_id) && str(p.name) ? [[str(p.place_id) as string, str(p.name) as string]] : [],
    ),
  );

/** The figures every film step reads, as "research: 23 places". */
function upstream(r: Rec, ...what: Array<'research' | 'resolve' | 'profile' | 'story'>): string[] {
  const out: string[] = [];
  for (const w of what) {
    if (w === 'research') {
      const n = arr(obj(research(r).parsed).highlights).length;
      out.push(n ? `research: ${plural(n, 'place')} with their facts` : 'research: not run yet');
    }
    if (w === 'resolve') {
      const n = arr(obj(r.resolve).resolved).length;
      out.push(n ? `resolve: ${plural(n, 'place')} on the map` : 'resolve: not run yet');
    }
    if (w === 'profile') {
      const n = arr(obj(obj(r.profile).fundamentals).stats).length;
      out.push(n ? `profile: the checked figures (${n} stats)` : 'profile: not run yet');
    }
    if (w === 'story') {
      const n = arr(obj(r.story).beats).length;
      out.push(
        n ? `story: ${plural(n, 'beat')} and the pictures each asks for` : 'story: not run yet',
      );
    }
  }
  return out;
}

function researchIO(r: Rec): StepIO {
  const a = research(r);
  const p = obj(a.parsed);
  const c = obj(p.context);
  const links = obj(a.links);
  const places = arr(p.highlights);
  const model = str(a.model);
  return {
    reads: [
      "the city's name, state and centre",
      `a searching call on ${model ?? 'the research model'}: the city's sites, school district, parks, local news`,
    ],
    summary: summary([
      ['Model', model],
      ['Time', duration(num(a.seconds))],
      ['Cost', costOf(model, a.usage)],
      ['Continued', num(a.continued) ? String(a.continued) : undefined],
      ['Places', String(places.filter((h) => h.kind !== 'homes').length)],
      ['Neighbourhoods', String(places.filter((h) => h.kind === 'homes').length)],
      ['Everyday places', String(arr(p.known).length)],
      [
        'Search links resolved',
        num(links.found) ? `${num(links.resolved) ?? 0} of ${num(links.found)}` : undefined,
      ],
      ['Error', str(a.error)],
    ]),
    sections: [
      {
        title: 'Angle',
        rows: str(p.narrative_angle) ? [{ title: str(p.narrative_angle) as string }] : [],
      },
      {
        title: 'Places',
        rows: places
          .filter((h) => h.kind !== 'homes')
          .map((h) => ({
            title: str(h.name) ?? '',
            text: str(h.fact),
            note: [str(h.kind), str(h.film_priority)].filter(Boolean).join(' · '),
            href: str(h.url),
          })),
      },
      {
        title: 'Neighbourhoods',
        rows: places
          .filter((h) => h.kind === 'homes')
          .map((h) => ({ title: str(h.name) ?? '', text: str(h.fact), href: str(h.url) })),
      },
      {
        title: 'How it differs from its neighbours',
        rows: arr(c.differentiators).map((d) => ({
          title: str(d.title) ?? '',
          text: str(d.fact),
          href: str(arr(d.evidence)[0]?.url),
        })),
      },
      {
        title: 'Trade-offs',
        rows: arr(c.tradeoffs).map((t) => ({
          title: str(t.fact) ?? '',
          href: str(arr(t.evidence)[0]?.url),
        })),
      },
      {
        title: 'Takeaways',
        rows: (Array.isArray(obj(c.film_selection).three_takeaways)
          ? (obj(c.film_selection).three_takeaways as unknown[])
          : []
        ).flatMap((t) => (str(t) ? [{ title: str(t) as string }] : [])),
      },
      {
        title: 'Everyday places (the page after the film)',
        rows: arr(p.known).map((k) => ({
          title: str(k.name) ?? '',
          text: str(k.highlight),
          note: str(k.kind),
          href: str(k.url),
        })),
      },
      {
        title: 'Not filled',
        rows: arr(p.buckets_deliberately_skipped).map((s) => ({
          title: str(s.bucket) ?? '',
          text: str(s.why),
          tone: 'muted' as const,
        })),
      },
    ],
  };
}

export function resolveIO(r: Rec): StepIO {
  const res = obj(r.resolve);
  const placed = arr(res.resolved);
  const dropped = arr(res.dropped);
  return {
    reads: [...upstream(r, 'research'), 'Google Maps: each name looked up, kept inside the city'],
    summary: summary([
      ['On the map', String(placed.length)],
      ['Dropped', String(dropped.length)],
      [
        'From the place library',
        num(res.from_library) !== undefined ? String(res.from_library) : undefined,
      ],
    ]),
    sections: [
      {
        title: 'On the map',
        rows: placed.map((p) => ({
          title: str(p.name) ?? '',
          text: str(p.why),
          note: [
            str(p.bucket),
            num(p.distance_m) !== undefined
              ? `${((num(p.distance_m) as number) / 1609).toFixed(1)} mi`
              : undefined,
          ]
            .filter(Boolean)
            .join(' · '),
        })),
      },
      {
        title: 'Dropped',
        rows: dropped.map((d) => ({
          title: str(d.name) ?? '',
          text: str(d.reason),
          tone: 'bad' as const,
        })),
      },
    ],
  };
}

function profileIO(r: Rec): StepIO {
  const p = obj(r.profile);
  const f = obj(p.fundamentals);
  const kept = obj(p.kept);
  return {
    reads: [
      'the Census Bureau (people, homes, rent, income, the trip to work)',
      'Google Routes: downtown Atlanta off-peak and at rush hour',
      'a searching call for rankings, history, plans, school standings — each kept only when its page says it',
    ],
    summary: summary([
      ...Object.entries(kept).map(([k, v]) => [k, str(v)] as [string, string | undefined]),
      ['Error', str(p.error)],
    ]),
    sections: [
      {
        title: 'Figures',
        rows: [...arr(f.stats), ...arr(f.gettingAround)].map((s) => ({
          title: `${str(s.label) ?? ''}: ${str(s.value) ?? ''}`,
          note: str(s.note),
        })),
      },
      {
        title: 'Rankings',
        rows: arr(f.rankings).map((k) => ({
          title: [str(k.rank), str(k.title), str(k.scope)].filter(Boolean).join(' '),
          note: str(k.publisher) ?? str(k.source),
        })),
      },
      {
        title: 'History',
        rows: arr(f.history).map((h) => ({
          title: str(h.year) ?? '',
          text: str(h.text) ?? str(h.event),
        })),
      },
      {
        title: 'Dropped (its page did not say it)',
        rows: (Array.isArray(p.dropped) ? (p.dropped as unknown[]) : []).flatMap((d) =>
          str(d) ? [{ title: str(d) as string, tone: 'bad' as const }] : [],
        ),
      },
      {
        title: 'Warnings',
        rows: (Array.isArray(p.warnings) ? (p.warnings as unknown[]) : []).flatMap((w) =>
          str(w) ? [{ title: str(w) as string, tone: 'muted' as const }] : [],
        ),
      },
    ],
  };
}

function storyIO(r: Rec): StepIO {
  const s = obj(r.story);
  const highlights = arr(s.highlights);
  const names = new Map(highlights.map((h) => [str(h.id) ?? '', str(h.name) ?? '']));
  const usage = obj(s.usage);
  const model = str(s.model);
  return {
    reads: upstream(r, 'research', 'profile'),
    summary: summary([
      ['Model', model],
      ['Calls', num(usage.asked) !== undefined ? String(usage.asked) : undefined],
      ['Time', duration(num(usage.seconds))],
      ['Cost', costOf(model, usage)],
      ['Order', str(s.order)],
      ['Length', num(s.seconds) !== undefined ? `${s.seconds} s` : undefined],
      ['Error', str(s.error) ? `${str(s.error)}: ${str(s.message) ?? ''}` : undefined],
    ]),
    sections: [
      {
        title: 'Direction',
        rows: summary([
          ['Angle', str(s.angle)],
          ['Hook', str(obj(s.hook).story)],
          ['Spine', str(obj(s.spine).name)],
          ['Opening', str(s.opening)],
          ['Tone', str(s.tone)],
        ]).map(([title, text]) => ({ title, text })),
      },
      {
        title: 'Beats',
        rows: arr(s.beats).map((b, i) => ({
          title: `${i + 1} · ${str(b.chapter) ?? ''} · ${num(b.seconds) ?? '?'} s`,
          text: str(b.say),
          note: [
            (Array.isArray(b.highlights) ? (b.highlights as unknown[]) : [])
              .map((id) => names.get(String(id)) ?? String(id))
              .join(', '),
            (Array.isArray(b.shots) ? (b.shots as unknown[]) : []).map(String).join(' / '),
          ]
            .filter(Boolean)
            .join(' — '),
        })),
      },
      {
        title: 'Places it chose',
        rows: highlights.map((h) => ({
          title: `${str(h.id) ?? ''} ${str(h.name) ?? ''}`,
          text: str(arr(h.facts)[0]?.text),
          note: [str(h.chapter), str(h.level)].filter(Boolean).join(' · '),
        })),
      },
      {
        title: 'Left out',
        rows: arr(s.left_out).map((l) => ({
          title: str(l.name) ?? '',
          text: str(l.why),
          tone: 'muted' as const,
        })),
      },
      {
        title: 'Problems left',
        rows: (Array.isArray(s.problems) ? (s.problems as unknown[]) : []).flatMap((p) =>
          str(p) ? [{ title: str(p) as string, tone: 'bad' as const }] : [],
        ),
      },
    ],
  };
}

/** A fetch step's "place — what it found" list. */
export function fetchIO(
  r: Rec,
  key: string,
  list: string,
  name: string,
  result: (x: Rec) => string | undefined,
  reads: string[],
): StepIO {
  const s = obj(r[key]);
  const rows = arr(s[list]);
  return {
    reads,
    summary: summary([
      ['Photos added', num(s.added) !== undefined ? String(s.added) : undefined],
      ['Pages read', num(s.pages_read) !== undefined ? String(s.pages_read) : undefined],
      ['Error', str(s.error)],
    ]),
    sections: [
      {
        title: 'What it found',
        rows: rows.map((x) => ({ title: str(x[name]) ?? '', text: result(x) })),
      },
    ],
  };
}

function planIO(r: Rec): StepIO {
  const p = obj(r.photos);
  const shots = arr(p.shots);
  const narration = obj(p.narration);
  const film = obj(obj(p.plan).city_film);
  return {
    reads: [
      "script: the film's lines and their photos",
      'the photos approved for the city, and the clips already made',
    ],
    summary: summary([
      ['Shots', shots.length ? String(shots.length) : undefined],
      ['Length', num(film.seconds) !== undefined ? `${film.seconds} s` : undefined],
      ['Voice', str(narration.voice)],
      ['Music', str(obj(p.bgm).title)],
    ]),
    sections: [
      {
        title: 'Narration',
        rows: arr(narration.segments).map((g) => ({
          title: `${num(g.startS) ?? 0}–${num(g.endS) ?? 0} s`,
          text: str(g.text),
        })),
      },
      {
        title: 'Shots',
        rows: shots.map((s, i) => ({
          title: `${i + 1} · ${str(s.label) ?? ''}`,
          note: [
            str(s.engine),
            str(s.move),
            num(s.duration_s) !== undefined ? `${s.duration_s} s` : undefined,
          ]
            .filter(Boolean)
            .join(' · '),
        })),
      },
      {
        title: 'Warnings',
        rows: (Array.isArray(film.warnings) ? (film.warnings as unknown[]) : []).flatMap((w) =>
          str(w) ? [{ title: str(w) as string, tone: 'muted' as const }] : [],
        ),
      },
    ],
  };
}

/**
 * A city's merged chip (phase886): its two parts' input and output as one,
 * the second part's figures and lists named for it.
 */
function combined(first: StepIO | null, second: StepIO | null, part: string): StepIO | null {
  if (!first || !second) return first ?? second;
  return {
    reads: [...new Set([...first.reads, ...second.reads])],
    summary: [
      ...first.summary,
      ...second.summary.map(([k, v]) => [`${part}: ${k}`, v] as [string, string]),
    ],
    sections: [
      ...first.sections,
      ...second.sections.map((s) => ({ ...s, title: `${part} — ${s.title}` })),
    ],
  };
}

/** The chips that run two steps for a city, and the second step's name. */
const CITY_PARTS: Record<string, [string, string]> = {
  photos: ['commons', 'Commons'],
  ingest: ['schools', 'Schools'],
  tag: ['fingerprint', 'Fingerprint'],
};

/**
 * One chip's input and output, or null for a step with nothing to show. A
 * merged chip's is both its parts'. PURE.
 */
export function cityStepIO(step: string, stepResults: unknown): StepIO | null {
  const part = CITY_PARTS[step];
  return part
    ? combined(stepIO(step, stepResults), stepIO(part[0], stepResults), part[1])
    : stepIO(step, stepResults);
}

export function stepIO(step: string, stepResults: unknown): StepIO | null {
  const r = obj(stepResults);
  switch (step) {
    case 'research':
      return researchIO(r);
    case 'resolve':
      return resolveIO(r);
    case 'profile':
      return profileIO(r);
    case 'story':
      return storyIO(r);
    case 'photos': {
      const names = placeNames(r);
      const results = Object.entries(obj(obj(r.photos).results));
      return {
        reads: upstream(r, 'resolve'),
        summary: summary([['Places', results.length ? String(results.length) : undefined]]),
        sections: [
          {
            title: "Google's photos per place",
            rows: results.map(([id, v]) => {
              const x = obj(v);
              return {
                title: names.get(id) ?? id,
                text: `${num(x.fetched) ?? 0} fetched, ${num(x.reused) ?? 0} already held`,
              };
            }),
          },
        ],
      };
    }
    case 'ingest':
      return fetchIO(
        r,
        'ingest',
        'pages',
        'page',
        (x) => [str(x.place), str(x.result)].filter(Boolean).join(' — '),
        [`research: the city's site and its visitors' site`, ...upstream(r, 'resolve')],
      );
    case 'commons':
      return fetchIO(
        r,
        'commons',
        'places',
        'place',
        (x) => `${num(x.found) ?? 0} found, ${num(x.added) ?? 0} added`,
        [...upstream(r, 'resolve'), 'Wikimedia Commons: licensed photos, one search per place'],
      );
    case 'listings': {
      const io = fetchIO(r, 'listings', 'neighbourhoods', 'name', (x) => str(x.result), [
        'research: the neighbourhoods',
        "the FMLS feed: each neighbourhood's listing galleries; filmed communities inside the city",
      ]);
      const filmed = Array.isArray(obj(r.listings).filmed_communities)
        ? (obj(r.listings).filmed_communities as unknown[])
        : [];
      io.sections.push({
        title: 'Filmed communities linked',
        rows: filmed.flatMap((f) => (str(f) ? [{ title: str(f) as string }] : [])),
      });
      return io;
    }
    case 'schools':
      return fetchIO(r, 'schools', 'schools', 'school', (x) => str(x.result), [
        'the schools among the places, with fewer than three photos',
        "each school's own website",
      ]);
    case 'shots': {
      const s = obj(r.shots);
      const searches = arr(s.searches);
      return {
        reads: [
          ...upstream(r, 'story'),
          'Google Maps and Wikimedia Commons, one search per picture',
        ],
        summary: summary([
          ['Pictures asked for', String(searches.length)],
          [
            'Places found',
            String(new Set(searches.map((x) => str(x.poi_id)).filter(Boolean)).size),
          ],
        ]),
        sections: [
          {
            title: 'Each picture the story asked for',
            rows: searches.map((x) => ({
              title: `Beat ${num(x.beat) ?? '?'}: ${str(x.shot) ?? ''}`,
              text: `→ ${str(x.place) ?? 'nothing found'}${num(x.photos) ? ` · ${x.photos} photos` : ''}${
                num(x.commons_added) ? ` · ${x.commons_added} from Commons` : ''
              }`,
              note: str(x.maps) ? `searched "${str(x.maps)}"` : undefined,
              tone: str(x.place) ? undefined : ('bad' as const),
            })),
          },
        ],
      };
    }
    case 'tag': {
      const t = obj(r.tag);
      const f = obj(r.filter);
      return {
        reads: ['every photo of the places, not yet described', 'the vision model'],
        summary: summary([
          [
            'Tagged',
            num(t.tagged) !== undefined ? `${t.tagged} of ${num(t.total) ?? '?'}` : undefined,
          ],
          ['Kept', num(f.kept) !== undefined ? String(f.kept) : undefined],
          ['Rejected', num(f.rejected) !== undefined ? String(f.rejected) : undefined],
          ['Failed', num(t.failed) ? String(t.failed) : undefined],
        ]),
        sections: [
          {
            title: 'Why photos were rejected',
            rows: Object.entries(obj(f.reasons)).map(([why, n]) => ({ title: why, note: str(n) })),
          },
        ],
      };
    }
    case 'fingerprint': {
      const fp = obj(r.fingerprint);
      const scenes = Object.values(obj(fp.scenes)).map(obj);
      const copies = scenes.filter((x) => (num(x.rank) ?? 1) > 1).length;
      return {
        reads: ['every usable photo of the places', "the photos' descriptions, to group one scene"],
        summary: summary([
          ['Fingerprinted', num(fp.hashed) !== undefined ? String(fp.hashed) : undefined],
          ['Photos in scenes', String(scenes.length)],
          ['Second views of a scene', String(copies)],
          ['Failed', num(fp.failed) ? String(fp.failed) : undefined],
        ]),
        sections: [],
      };
    }
    case 'script': {
      const s = obj(r.script);
      return {
        reads: [...upstream(r, 'story', 'profile'), 'the usable photos, grouped by scene'],
        summary: summary([
          ['Lines', num(s.lines) !== undefined ? String(s.lines) : undefined],
          ['Shots', num(s.shots) !== undefined ? String(s.shots) : undefined],
          ['Length', num(s.seconds) !== undefined ? `${s.seconds} s` : undefined],
          ['Order', str(s.order)],
          ['Drafts', num(s.attempts) !== undefined ? String(s.attempts) : undefined],
          ['Error', str(s.error)],
        ]),
        sections: [
          {
            title: 'Lines',
            rows: arr(s.said).map((l, i) => ({
              title: `${i + 1} · ${str(l.chapter) ?? ''}`,
              text: str(l.say),
              note:
                num(l.shots) !== undefined ? plural(num(l.shots) as number, 'photo') : undefined,
            })),
          },
          {
            // The draft that did not pass (phase903), line by line.
            title: 'Draft that did not pass',
            rows: arr(obj(s.draft).lines).map((l, i) => ({
              title: `${i + 1} · ${str(l.chapter) ?? ''}`,
              text: str(l.say),
              note: arr(l.shots)
                .map((sh) => str(sh.photo))
                .filter(Boolean)
                .join(' '),
            })),
          },
          {
            title: 'Problems',
            rows: [
              ...(Array.isArray(s.problems) ? (s.problems as unknown[]) : []),
              ...(Array.isArray(s.warnings) ? (s.warnings as unknown[]) : []),
            ].flatMap((p) => (str(p) ? [{ title: str(p) as string, tone: 'bad' as const }] : [])),
          },
        ],
      };
    }
    case 'plan':
      return planIO(r);
    case 'generate': {
      const g = obj(r.generate);
      return {
        reads: ['plan: the shot list'],
        summary: summary([
          ['Shots', String(arr(g.shots).length)],
          ['New clips', num(g.created) !== undefined ? String(g.created) : undefined],
          ['Clips reused', num(g.reused) !== undefined ? String(g.reused) : undefined],
          ['Made again', num(g.requeued) ? String(g.requeued) : undefined],
        ]),
        sections: [],
      };
    }
    case 'assemble': {
      const a = obj(r.assemble);
      return {
        reads: ['plan: the shots, narration and music', 'the clips'],
        summary: summary([
          ['Shots in the cut', String(arr(a.ordered).length)],
          ['Clips not ready', num(a.notReady) ? String(a.notReady) : undefined],
          ['Dropped', arr(a.dropped).length ? String(arr(a.dropped).length) : undefined],
        ]),
        sections: [],
      };
    }
    case 'page':
      return {
        reads: [
          'research: the everyday places',
          "the state's school scores, FEMA and the place library",
        ],
        summary: [],
        sections: [
          {
            title: 'Parts',
            rows: arr(obj(r.page).parts).map((p) => ({
              title: str(p.what) ?? '',
              text: str(p.said),
              tone: p.ok === false ? ('bad' as const) : ('ok' as const),
            })),
          },
        ],
      };
    default:
      return null;
  }
}
