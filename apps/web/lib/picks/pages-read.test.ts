import { describe, expect, it } from 'vitest';
import { type ClientPage, PAGE_STEPS, did, placesAcross } from './pages-read';
import { type ReadoutEvent, type ReadoutReaction, readout } from './readout';

const page = (
  reactions: Partial<ReadoutReaction>[] = [],
  events: ReadoutEvent[] = [],
  over: Partial<ClientPage> = {},
): ClientPage => ({
  id: 'p',
  code: 'x',
  client: 'Ann',
  agent: { slug: 'v', name: 'V', demo: false },
  draft: false,
  closed: false,
  brief: false,
  sentAt: '2026-12-20T00:00:00Z',
  opened: events.length > 0,
  openedAt: null,
  communityIds: ['a', 'b'],
  cityOf: new Map([
    ['a', 'Suwanee'],
    ['b', 'Duluth'],
  ]),
  read: readout({
    places: [
      { id: 'a', name: 'Aberdeen' },
      { id: 'b', name: 'Bellmoore' },
    ],
    reactions: reactions.map((r) => ({
      placeId: 'a',
      verdict: null,
      passReason: null,
      note: null,
      ...r,
    })),
    events,
    dayOf: (at) => at.slice(0, 10),
  }),
  ...over,
});
const act = (kind: string, day: number, placeId: string | null = null): ReadoutEvent => ({
  at: `2026-12-${day}T10:00:00Z`,
  kind,
  placeId,
  detail: null,
});

describe('how far a client got with a page', () => {
  const steps = (p: ClientPage) => PAGE_STEPS.filter((s) => did(p, s.key)).map((s) => s.key);

  it('counts each step on its own', () => {
    expect(steps(page())).toEqual(['sent']);
    expect(steps(page([], [act('open', 20), act('homes', 20, 'a'), act('open', 22)]))).toEqual([
      'sent',
      'opened',
      'homes',
      'back',
    ]);
    expect(steps(page([{ note: 'Close to work' }], [], { opened: true }))).toEqual([
      'sent',
      'opened',
      'answered',
    ]);
  });

  it('counts nothing of a draft', () => {
    expect(steps(page([{ verdict: 'like' }], [act('open', 20)], { draft: true }))).toEqual([]);
  });
});

describe('the places across pages', () => {
  it('adds them up, liked first, and leaves out one nobody touched', () => {
    const got = placesAcross([
      page([{ placeId: 'a', verdict: 'pass' }]),
      page([{ placeId: 'a', watchedAt: '2026-12-20T00:00:00Z', openedHomes: ['h1', 'h2'] }]),
      page([{ placeId: 'b', verdict: 'like' }]),
    ]);
    expect(got.map((p) => [p.name, p.city, p.pages, p.played, p.homes, p.liked, p.passed])).toEqual(
      [
        ['Bellmoore', 'Duluth', 3, 0, 0, 1, 0],
        ['Aberdeen', 'Suwanee', 3, 1, 2, 0, 1],
      ],
    );
    expect(placesAcross([page()])).toEqual([]);
  });
});
