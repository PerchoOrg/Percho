import { describe, expect, it } from 'vitest';
import { type ReadoutEvent, readout } from './readout';

const places = [
  { id: 'h', name: 'Harvest Park' },
  { id: 'v', name: 'Village Grove' },
  { id: 'w', name: 'Wild Timber' },
];

const at = (day: number, minute: number) =>
  `2026-12-${String(day).padStart(2, '0')}T15:${String(minute).padStart(2, '0')}:00Z`;

const ev = (
  when: string,
  kind: string,
  placeId: string | null = null,
  detail: Record<string, unknown> | null = null,
): ReadoutEvent => ({ at: when, kind, placeId, detail });

const dayOf = (when: string) => when.slice(5, 10);

describe('readout', () => {
  const events = [
    ev(at(18, 0), 'open'),
    ev(at(18, 1), 'play', 'h'),
    ev(at(18, 2), 'watch', 'h', { pct: 25 }),
    ev(at(18, 3), 'watch', 'h', { pct: 50 }),
    ev(at(18, 4), 'verdict', 'h', { verdict: 'like' }),
    ev(at(18, 5), 'map'),
    ev(at(18, 6), 'homes', 'v'),
    ev(at(18, 7), 'home', 'v', { home: 'a' }),
    ev(at(18, 8), 'home', 'v', { home: 'a' }),
    ev(at(18, 9), 'verdict', 'v', { verdict: 'maybe' }),
    ev(at(18, 10), 'verdict', 'w', { verdict: 'pass' }),
    ev(at(18, 11), 'verdict', 'w', { reason: 'far' }),
    ev(at(18, 12), 'send'),
    ev(at(20, 0), 'open'),
    ev(at(20, 1), 'note', 'v'),
  ];
  const reactions = [
    { placeId: 'h', verdict: 'like', passReason: null, note: null },
    { placeId: 'v', verdict: 'maybe', passReason: null, note: 'Close to work' },
    { placeId: 'w', verdict: 'pass', passReason: 'far', note: null },
  ];
  const r = readout({ places, reactions, events, dayOf });

  it('counts the visits and says whether they came back on another day', () => {
    expect(r.opens).toBe(2);
    expect(r.days).toEqual(['12-18', '12-20']);
    expect(r.cameBack).toBe(true);
    expect(r.firstOpen).toBe(at(18, 0));
    expect(r.lastAct).toBe(at(20, 1));
  });

  it('says of each place how far its tour went, the homes opened and the answer', () => {
    expect(r.places[0]).toMatchObject({ played: true, watched: 50, answer: 'like', homes: 0 });
    expect(r.places[1]).toMatchObject({
      played: false,
      homesSeen: true,
      homes: 1,
      answer: 'maybe',
      note: 'Close to work',
    });
    expect(r.places[2]).toMatchObject({ answer: 'pass', reason: 'Too far' });
    expect([r.played, r.watchedHalf, r.liked, r.maybe, r.passed, r.notes]).toEqual([
      1, 1, 1, 1, 1, 1,
    ]);
    expect(r.mapOpened).toBe(true);
  });

  it('knows the shortlist was sent, and that an answer came after', () => {
    expect(r.sentAt).toBe(at(18, 12));
    expect(r.changedSince).toBe(true);
  });

  it('tells the visit as lines, in the order things happened', () => {
    expect(r.timeline.map((t) => t.text)).toEqual([
      'Opened the page',
      'Played Harvest Park',
      'Watched a quarter of Harvest Park',
      'Watched half of Harvest Park',
      'Liked Harvest Park',
      'Opened the map',
      'Looked at the homes in Village Grove',
      'Opened a home in Village Grove',
      'Opened a home in Village Grove',
      'Maybe on Village Grove',
      'Not for us: Wild Timber',
      'Why not Wild Timber: Too far',
      'Sent the shortlist',
      'Opened the page',
      'Wrote a note on Village Grove',
    ]);
  });

  it('reads a page nobody has opened as nothing', () => {
    const none = readout({ places, reactions: [], events: [], dayOf });
    expect(none).toMatchObject({
      opens: 0,
      cameBack: false,
      firstOpen: null,
      sentAt: null,
      changedSince: false,
      played: 0,
    });
    expect(none.timeline).toEqual([]);
  });

  it('keeps a reason only beside a pass, and names a place that has left the page', () => {
    const odd = readout({
      places,
      reactions: [{ placeId: 'h', verdict: 'like', passReason: 'far', note: null }],
      events: [
        ev(at(18, 0), 'verdict', 'gone', { verdict: null }),
        ev(at(18, 1), 'watch', 'h', { pct: 90 }),
      ],
      dayOf,
    });
    expect(odd.places[0]?.reason).toBeNull();
    expect(odd.places[0]).toMatchObject({ played: true, watched: 90 });
    expect(odd.timeline.map((t) => t.text)).toEqual([
      'Took back their answer on a place no longer on the page',
      'Watched Harvest Park to the end',
    ]);
  });
});
