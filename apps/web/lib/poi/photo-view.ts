/**
 * A photograph's VIEW (phase1403): where it was taken from, its light, what
 * fills the frame, whether anybody is in it, whether a lens has bent it, and
 * whether a film could open on it. PURE — the prompt, the reading of its
 * answer, and the orders code puts photographs in by it. The read itself is
 * `tour-steps/views.ts`.
 *
 * Owner 2026-12-28, of four city films whose first pictures were weak: 「感觉前
 * 几个尤其是第一个镜头偏弱 你查查怎么改进」. A city's opening was chosen blind: a
 * photograph was "wide" by a word in its description (`isWideView`), so an
 * indoor court ("an overhead view of people playing") and a mural beside a
 * patio ("overhead hanging umbrellas") were views of the city, a street of
 * balconied shopfronts never was, and the writer chose among them by a
 * sentence each. Kennesaw opened on a roof with a concert on a lawn, from the
 * air, unused.
 *
 * His question, of having a photo model choose with the candidates before it:
 * 「照片tag多提供一点信息会有帮助吗？」. It does. Six answers read off each
 * photograph ALONE, and code ranking by them, chose the opening the model
 * shown twelve together chose in 11 of 16 cities, and nothing I would not
 * open on in the other five but one (phase1412). Five of the six are facts;
 * the sixth, `opens`, helps and is not relied on: Conyers' mural was read
 * "strong" and, truthfully, `sign_or_mural` and `warped`, and those rank it
 * out. This is not the `appeal` of phase1369, a number for how much a frame
 * draws one in, which did not rank his own picks.
 *
 * A read of its own, not six more questions in the tagger's prompt: he asked
 * for that too (「为啥不能把这个加到那个tag prompt里？」) and two wordings of it
 * came back blunter — a concert read as a park, the opening the eye's in 10
 * and 8 of 16 — and moved the tagger's own `primary_category` on one
 * photograph in seven (phase1414). His word on a short read: 「按照你建议的」.
 */

export const VANTAGES = ['air', 'raised', 'street', 'inside'] as const;
export const LIGHTS = ['day', 'golden', 'dusk', 'night'] as const;
export const SHOWN = [
  'town_centre',
  'street',
  'one_building',
  'park_or_water',
  'event_or_crowd',
  'homes',
  'roof_or_lot',
  'lawn_or_path',
  'playground_or_field',
  'sign_or_mural',
  'object',
  'other',
] as const;
export const LIFE = ['none', 'some', 'crowd'] as const;
export const OPENS = ['strong', 'fair', 'weak'] as const;

export interface PhotoView {
  vantage: (typeof VANTAGES)[number];
  light: (typeof LIGHTS)[number];
  shows: (typeof SHOWN)[number];
  life: (typeof LIFE)[number];
  warped: boolean;
  opens: (typeof OPENS)[number];
}

/** The question, for one photograph. `town` is the place its film is about: "Kennesaw, GA". */
export function buildViewPrompt(of: { place: string; town: string }): string {
  const town = of.town.split(',')[0]?.trim() || of.town;
  return `This photograph is filed under "${of.place}" in ${of.town}. Answer about the photograph as it is, with JSON only:
{
  "vantage": "air" | "raised" | "street" | "inside",
  "light": "day" | "golden" | "dusk" | "night",
  "shows": "town_centre" | "street" | "one_building" | "park_or_water" | "event_or_crowd" | "homes" | "roof_or_lot" | "lawn_or_path" | "playground_or_field" | "sign_or_mural" | "object" | "other",
  "life": "none" | "some" | "crowd",
  "warped": true | false,
  "opens": "strong" | "fair" | "weak"
}
vantage: from the air (a drone), from a raised point, from the ground outside, or inside a building or under a roof.
shows: what fills the frame. town_centre is several buildings of a centre or a square seen together; street is a street of shopfronts at eye level; one_building is a single building's front; roof_or_lot is mostly roofs or parking; lawn_or_path is grass, hedges or a footpath with nothing else.
life: people in it — none, a few, a crowd.
warped: bent by a very wide lens or a 360-degree stitch.
opens: as the FIRST picture of a two-minute film about ${town} for someone thinking of moving there. strong: says "this is ${town}" at a glance — its centre, its main street, what it is known by, outside, by day, sharp. weak: a roof, a plain lawn, a path, a playground, a sign, a mural, a room, a dark or warped picture, a building that could be anywhere. fair: between the two.`;
}

const oneOf = <T extends string>(all: readonly T[], v: unknown): T | null =>
  (all as readonly unknown[]).includes(v) ? (v as T) : null;

/** A view as answered, or as kept on a photograph (`ai_tags.view`); null when any of the six is wanting. PURE. */
export function parseView(answer: unknown): PhotoView | null {
  const a = (answer && typeof answer === 'object' ? answer : {}) as Record<string, unknown>;
  const vantage = oneOf(VANTAGES, a.vantage);
  const light = oneOf(LIGHTS, a.light);
  const shows = oneOf(SHOWN, a.shows);
  const life = oneOf(LIFE, a.life);
  const opens = oneOf(OPENS, a.opens);
  if (!vantage || !light || !shows || !life || !opens || typeof a.warped !== 'boolean') return null;
  return { vantage, light, shows, life, warped: a.warped, opens };
}

/** How many of his choosing rules a photograph falls short of: a room, the dark, a bent frame. */
export function faults(view: PhotoView | undefined): number {
  if (!view) return 0;
  return (
    Number(view.vantage === 'inside') +
    Number(view.light === 'dusk' || view.light === 'night') +
    Number(view.warped)
  );
}

/** Seen from above: what `isWideView` guessed from a word. */
export const fromAbove = (view: PhotoView): boolean =>
  view.vantage === 'air' || view.vantage === 'raised';

const OPENS_RANK = { strong: 2, fair: 1, weak: 0 } as const;
/** What a film about a town opens on, most wanted first; what is not here is wanted least. */
const SHOWS_RANK: Partial<Record<PhotoView['shows'], number>> = {
  town_centre: 5,
  event_or_crowd: 5,
  street: 4,
  one_building: 3,
  park_or_water: 2,
  homes: 1,
};
const LIGHT_RANK = { day: 2, golden: 1, dusk: 0, night: -5 } as const;
const LIFE_RANK = { crowd: 2, some: 1, none: 0 } as const;

/**
 * Which of two photographs a film would sooner open on: negative when it is
 * the first. By `opens`; then never a bent frame, the night or a room; then
 * what it shows, from above before the ground, people in it, the light; then
 * `tie`, the caller's own (a place research marked, the score). The order the
 * trial ranked by, unchanged. PURE.
 */
export function openingOrder(
  a: { view: PhotoView; tie?: number },
  b: { view: PhotoView; tie?: number },
): number {
  const key = ({ view, tie }: { view: PhotoView; tie?: number }) => [
    OPENS_RANK[view.opens],
    view.warped ? -5 : 0,
    view.light === 'night' ? -1 : 0,
    view.vantage === 'inside' ? -1 : 0,
    SHOWS_RANK[view.shows] ?? 0,
    fromAbove(view) ? 2 : view.vantage === 'street' ? 1 : -5,
    LIFE_RANK[view.life],
    LIGHT_RANK[view.light],
    tie ?? 0,
  ];
  const ka = key(a);
  const kb = key(b);
  for (let i = 0; i < ka.length; i++) {
    const d = (kb[i] ?? 0) - (ka[i] ?? 0);
    if (d !== 0) return d;
  }
  return 0;
}

const SHOWN_WORDS: Record<PhotoView['shows'], string> = {
  town_centre: 'the town centre',
  street: 'a street',
  one_building: 'one building',
  park_or_water: 'a park or water',
  event_or_crowd: 'an event',
  homes: 'homes',
  roof_or_lot: 'roofs or parking',
  lawn_or_path: 'a lawn or a path',
  playground_or_field: 'a playground or a field',
  sign_or_mural: 'a sign or a mural',
  object: 'an object',
  other: 'other',
};
const VANTAGE_WORDS = {
  air: 'from the air',
  raised: 'from above',
  street: 'from the ground',
  inside: 'inside',
} as const;

/** A view in a few words, for a writer who cannot see the photograph. PURE. */
export function viewWords(view: PhotoView): string {
  return [
    VANTAGE_WORDS[view.vantage],
    view.light === 'day' ? 'by day' : view.light === 'golden' ? 'low sun' : view.light,
    SHOWN_WORDS[view.shows],
    view.life === 'crowd' ? 'a crowd' : view.life === 'some' ? 'people' : null,
    view.warped ? 'bent by the lens' : null,
  ]
    .filter(Boolean)
    .join(', ');
}
