/**
 * The styles of music the films are given (phase1277).
 *
 * Owner 2026-12-25, on the plan for more music: 「64首重复的还是很多 再多点？」,
 * then 「160」. Twenty-three tracks had been made from ONE brief — guitar and
 * ukulele, about 70 or about 102 BPM — and sounded like one track heard
 * twenty-three times. So a style says what plays, and each track of it takes
 * its own lead, key, metre and pace from the lists below: no two of a style
 * are asked for in the same words.
 */
import type { BgmEnergy } from './storage';

export interface BgmStyle {
  /** In the file name and the track's `style`. */
  key: string;
  /** The second word of its tracks' titles, so a title says the style. */
  noun: string;
  energy: BgmEnergy;
  bpm: number;
  /** What plays, and what it is a picture of. */
  brief: string;
  /** Who carries the tune, track by track. */
  leads: readonly [string, string, string, string];
}

export const BGM_STYLES: readonly BgmStyle[] = [
  {
    key: 'country-strings',
    noun: 'Pasture',
    energy: 'gentle',
    bpm: 92,
    brief:
      'Fingerpicked steel-string guitar and mandolin with a brushed snare. Open country, horse fences and big trees. Relaxed and plain-spoken, not bluegrass-fast.',
    leads: [
      'The mandolin carries a short, simple tune.',
      'The steel-string guitar leads; the mandolin only answers.',
      'Two guitars, no mandolin, the higher one leads.',
      'The mandolin plays steady tremolo chords under a sparse guitar tune.',
    ],
  },
  {
    key: 'marimba',
    noun: 'Playground',
    energy: 'moving',
    bpm: 98,
    brief:
      'Marimba and soft glockenspiel over light pizzicato strings and a shaker. Playful and tidy: children on bicycles, a pool in summer. Never cartoonish.',
    leads: [
      'The marimba leads with a rolling pattern.',
      'Pizzicato strings lead; the marimba keeps the pulse.',
      'The glockenspiel leads, very sparse, over marimba chords.',
      'Marimba and a small wooden xylophone trade short phrases.',
    ],
  },
  {
    key: 'nylon-guitar',
    noun: 'Veranda',
    energy: 'still',
    bpm: 84,
    brief:
      'Nylon-string classical guitar. Unhurried and sunny, an afternoon on a porch. Not flamenco, not bossa nova.',
    leads: [
      'Two guitars, one answering the other quietly.',
      'One guitar alone, arpeggios with the tune on top.',
      'One guitar over a soft upright bass.',
      'One guitar with a light, high second part in harmonics.',
    ],
  },
  {
    key: 'string-quartet',
    noun: 'Fairway',
    energy: 'gentle',
    bpm: 80,
    brief:
      'A small string quartet, light bowed patterns and pizzicato, elegant and composed. A long drive, a clubhouse, clipped lawns. Not cinematic, not sad.',
    leads: [
      'The first violin leads over pizzicato.',
      'The viola leads, warm and low, under light violins.',
      'All four play pizzicato, no bowed tune.',
      'Two violins trade a short figure over a walking cello.',
    ],
  },
  {
    key: 'soft-keys',
    noun: 'Avenue',
    energy: 'gentle',
    bpm: 90,
    brief:
      'Warm electric piano with a clean muted electric guitar and a soft brushed beat. A city street of old houses and cafes. Not jazz, no solos, no vinyl crackle.',
    leads: [
      'The electric piano carries short chords; the guitar stays behind.',
      'The muted guitar leads with a small repeating figure.',
      'Electric piano alone over the beat, no guitar.',
      'A soft vintage organ holds chords under the electric piano.',
    ],
  },
  {
    key: 'harp-kalimba',
    noun: 'Cove',
    energy: 'still',
    bpm: 82,
    brief:
      'Kalimba and concert harp in gentle repeating patterns with airy pads. Water, a lake in the morning. Clear and bright, not a lullaby, not a spa.',
    leads: [
      'The kalimba leads; the harp fills.',
      'The harp leads; the kalimba keeps a light pulse.',
      'Harp alone over pads.',
      'Kalimba with soft plucked strings, no harp.',
    ],
  },
  {
    key: 'southern-folk',
    noun: 'Square',
    energy: 'moving',
    bpm: 96,
    brief:
      'Softly played clawhammer banjo, acoustic guitar, upright bass and a light tambourine. A small Southern town, front porches, a square on a Saturday. Warm, not comic.',
    leads: [
      'The banjo leads.',
      'The acoustic guitar leads; the banjo is a quiet texture.',
      'A fiddle plays long, plain notes over the banjo.',
      'A dulcimer leads over guitar and bass, no banjo.',
    ],
  },
  {
    key: 'guitar-synth',
    noun: 'Skyline',
    energy: 'moving',
    bpm: 100,
    brief:
      'Clean picked electric guitar over light analog synth arpeggios and a soft electronic pulse. New buildings, a trail through the city. Modern and light, no drops, no EDM.',
    leads: [
      'The guitar leads over the arpeggio.',
      'The arpeggio leads; the guitar only touches.',
      'Two clean guitars interlock over a held synth chord.',
      'A soft synth bell leads over muted guitar.',
    ],
  },
  {
    key: 'twelve-string',
    noun: 'Orchard',
    energy: 'gentle',
    bpm: 94,
    brief:
      'Twelve-string acoustic guitar, shimmering and open, with a light upright bass. Orchards, long light through trees. Not rock, no strummed anthem.',
    leads: [
      'Picked arpeggios carry it.',
      'A slow tune on the top strings over held chords.',
      'The twelve-string with a six-string guitar beneath it.',
      'The twelve-string over a soft hand shaker.',
    ],
  },
  {
    key: 'slide-guitar',
    noun: 'Homestead',
    energy: 'still',
    bpm: 78,
    brief:
      'Acoustic resonator slide guitar played gently over fingerpicked guitar. Old farm roads, late sun. Warm and slow, not blues, not mournful.',
    leads: [
      'The slide plays short, plain phrases with space between.',
      'The fingerpicked guitar leads; the slide only colours.',
      'The slide over a soft upright bass.',
      'Pedal steel in place of the resonator, light and high.',
    ],
  },
  {
    key: 'harmonica',
    noun: 'Crossing',
    energy: 'gentle',
    bpm: 90,
    brief:
      'Acoustic guitar with a soft harmonica now and then. A river walk, a small main street. Easy and friendly, not blues, not a campfire song.',
    leads: [
      'The harmonica plays a short tune, then leaves room.',
      'The guitar leads; the harmonica holds long quiet notes.',
      'Two guitars, the harmonica only at the turns.',
      'The harmonica over guitar and brushed snare.',
    ],
  },
  {
    key: 'hand-drum',
    noun: 'Trail',
    energy: 'moving',
    bpm: 102,
    brief:
      'Acoustic guitar over light hand percussion: cajon, shaker, a little frame drum. A trail, dogs, bicycles. Forward and even, no fills, no big hits.',
    leads: [
      'A picked guitar figure repeats over the drums.',
      'Muted guitar and cajon interlock.',
      'A ukulele leads over the percussion.',
      'A bouzouki leads, bright and light.',
    ],
  },
  {
    key: 'handpan',
    noun: 'Meadow',
    energy: 'still',
    bpm: 80,
    brief:
      'Handpan in soft repeating patterns with light plucked strings. Meadows, early morning, a pond. Clear and grounded, not a spa, not meditation music.',
    leads: [
      'The handpan leads alone at first, strings join.',
      'Plucked guitar leads; the handpan keeps the pulse.',
      'The handpan with a small harp.',
      'Two handpans trade short figures.',
    ],
  },
  {
    key: 'vibraphone',
    noun: 'Terrace',
    energy: 'gentle',
    bpm: 88,
    brief:
      'Vibraphone with soft mallets over a clean guitar and a light brushed pulse. Mid-century houses, a terrace at dusk. Cool and tidy, not jazz, no solos, no swing.',
    leads: [
      'The vibraphone leads with simple held notes.',
      'The clean guitar leads; the vibraphone answers.',
      'Vibraphone and marimba together, no guitar.',
      'The vibraphone over soft pizzicato strings.',
    ],
  },
  {
    key: 'woodwinds',
    noun: 'Garden',
    energy: 'gentle',
    bpm: 86,
    brief:
      'A small woodwind group: clarinet, flute and bassoon, light and breathing, over plucked strings. Gardens, a library, a school morning. Graceful, never comic or quirky.',
    leads: [
      'The clarinet leads.',
      'The flute leads, low in its range.',
      'Clarinet and flute in simple harmony.',
      'The plucked strings lead; the winds hold soft chords.',
    ],
  },
  {
    key: 'cello-piano',
    noun: 'Estate',
    energy: 'still',
    bpm: 74,
    brief:
      'Soft upright piano with a warm cello. Stone houses, big rooms, quiet streets. Composed and light on its feet, in a major key, not sad, not cinematic.',
    leads: [
      'The piano leads; the cello holds long notes.',
      'The cello plays a plain tune over piano chords.',
      'The piano with cello pizzicato.',
      'Piano arpeggios with the cello only at the turns.',
    ],
  },
];

/**
 * What sets a style's tracks apart from each other. The leads turn over every
 * four, so a turn that comes round again comes with another lead.
 */
const TURNS: ReadonlyArray<{ key: string; pace: number; feel: string }> = [
  { key: 'G major', pace: 0, feel: '4/4, easy and level' },
  { key: 'D major', pace: -8, feel: '3/4, a slow gentle sway' },
  { key: 'A major', pace: 6, feel: '4/4, light on its feet' },
  { key: 'F major', pace: -4, feel: '6/8, rocking softly' },
  { key: 'C major', pace: 8, feel: '4/4, a clear steady step' },
  { key: 'E-flat major', pace: -10, feel: '4/4, long notes and room between them' },
  { key: 'B-flat major', pace: 3, feel: '2/4, neat and close' },
  { key: 'E major', pace: -6, feel: '3/4, bright and open' },
  { key: 'D mixolydian', pace: 5, feel: '4/4, a little sideways, still warm' },
  { key: 'A-flat major', pace: -2, feel: '6/8, flowing' },
  { key: 'C lydian', pace: 10, feel: '4/4, airy, looking up' },
  { key: 'G mixolydian', pace: -12, feel: '4/4, very sparse' },
];

/** A track's own word in its title; the ones past the twelfth are for topping a style up. */
const WORDS = [
  ...[
    'Amber',
    'Birch',
    'Clover',
    'Dover',
    'Ember',
    'Fern',
    'Granite',
    'Hazel',
    'Indigo',
    'Juniper',
  ],
  ...[
    'Linden',
    'Maple',
    'Nectar',
    'Olive',
    'Pepper',
    'Quarry',
    'Russet',
    'Sorrel',
    'Thistle',
    'Willow',
  ],
] as const;

export const TRACKS_PER_STYLE = WORDS.length;

/** One track of a style, as it is asked for. `n` from 0. PURE. */
export function styledTrack(style: BgmStyle, n: number): { title: string; brief: string } {
  const turn = TURNS[n % TURNS.length] as (typeof TURNS)[number];
  // The lead moves on by one each time round, so a lead never meets the same
  // three neighbours of key and metre twice.
  const lead = style.leads[(n + Math.floor(n / 4)) % 4];
  return {
    title: `${WORDS[n % WORDS.length]} ${style.noun}`,
    brief: `${style.brief} ${lead}
Around ${style.bpm + turn.pace} BPM, ${turn.key}, ${turn.feel}.`,
  };
}

/** What a place is, as far as its music is concerned. */
export interface PlaceForMusic {
  /** Its name and the names of what its film shows of it. */
  own: readonly string[];
  /** The names of everything else in the film. */
  around: readonly string[];
  /** The middle year its homes were built, and their middle lot in acres. */
  built: number | null;
  lotAcres: number | null;
  /** It has an age rule of its own — a fact of the place, with its source. */
  ageRule: boolean;
  /** Half of what it has near it is within a mile. */
  onFoot: boolean;
}

/**
 * Which styles suit a place — the table the owner passed with 「160」: the
 * course gets strings, the lake a harp. Facts of the place only, never who
 * lives there. What sets it apart comes first; a pool or the age of its homes
 * speaks only for a place with nothing rarer. None may fit, and then every
 * style is as good. PURE.
 */
export function stylesForPlace(p: PlaceForMusic): string[] {
  const own = p.own.join(' | ').toLowerCase();
  const all = `${own} | ${p.around.join(' | ').toLowerCase()}`;
  const built = p.built ?? 0;
  const of = (fits: ReadonlyArray<[boolean, readonly string[]]>) => [
    ...new Set(fits.flatMap(([fit, styles]) => (fit ? styles : []))),
  ];
  const rare = of([
    [/\b(golf|country club|fairways?)\b/.test(own), ['string-quartet', 'cello-piano']],
    [/\b(lakes?|cove|marina|harbou?r|boat|dock)\b/.test(own), ['harp-kalimba', 'handpan']],
    [
      (p.lotAcres ?? 0) >= 1 ||
        /\b(equestrian|horses?|stables?|farms?|barn|ranch|polo)\b/.test(own),
      ['country-strings', 'slide-guitar'],
    ],
    [p.ageRule, ['nylon-guitar', 'harmonica']],
    [p.onFoot, ['soft-keys', 'vibraphone']],
    [/\bbeltline\b/.test(all), ['guitar-synth']],
  ]);
  if (rare.length > 0) return rare;
  return of([
    [/\b(pool|swim|splash|playground)\b/.test(own), ['marimba', 'hand-drum']],
    [built >= 2015, ['guitar-synth']],
    [built > 0 && built < 1980, ['nylon-guitar', 'woodwinds']],
    [
      /\b(historic|town square|old town|main street|downtown)\b/.test(all),
      ['southern-folk', 'twelve-string'],
    ],
  ]);
}
