import { describe, expect, it } from 'vitest';
import {
  type BgmCandidate,
  MIN_PRICE_PEERS,
  musicSwitchAt,
  paletteForCommunity,
  paletteForListing,
  pricePercentile,
  selectBgm,
} from './select';
import type { BgmEnergy, BgmRole, BgmVibe } from './storage';

const track = (
  path: string,
  role?: BgmRole,
  vibe?: BgmVibe,
  energy: BgmEnergy = 'gentle',
): BgmCandidate => ({
  path,
  meta: role
    ? {
        title: path,
        vibe: vibe ?? (path.split('/')[0] as BgmVibe),
        energy,
        role,
        tags: [],
        source: 'lyria',
        created_at: '2026-08-20',
      }
    : undefined,
});

const beds = [
  track('acoustic/a.mp3', 'bed'),
  track('acoustic/b.mp3', 'bed'),
  track('acoustic/c.mp3', 'bed'),
];

describe('selectBgm', () => {
  it('gives one community the same track every time', () => {
    const first = selectBgm({ candidates: beds, vibe: 'acoustic', role: 'bed', seed: 'abc' });
    for (let i = 0; i < 20; i++) {
      expect(
        selectBgm({ candidates: beds, vibe: 'acoustic', role: 'bed', seed: 'abc' })?.path,
      ).toBe(first?.path);
    }
  });

  it('does not give every community the same track', () => {
    const picked = new Set(
      ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'].map(
        (s) => selectBgm({ candidates: beds, vibe: 'acoustic', role: 'bed', seed: s })?.path,
      ),
    );
    expect(picked.size).toBeGreaterThan(1);
  });

  it('is stable when Storage returns a different order', () => {
    const a = selectBgm({ candidates: beds, vibe: 'acoustic', role: 'bed', seed: 'x' });
    const b = selectBgm({
      candidates: [...beds].reverse(),
      vibe: 'acoustic',
      role: 'bed',
      seed: 'x',
    });
    expect(a?.path).toBe(b?.path);
  });

  it('never hands a narrated film a lead track when a bed exists', () => {
    const mixed = [track('acoustic/loud.mp3', 'lead'), ...beds];
    for (const seed of ['a', 'b', 'c', 'd', 'e', 'f']) {
      const got = selectBgm({ candidates: mixed, vibe: 'acoustic', role: 'bed', seed });
      expect(got?.meta?.role).toBe('bed');
    }
  });

  it('prefers the vibe but takes another rather than going silent', () => {
    const other = [track('piano/x.mp3', 'bed')];
    const got = selectBgm({
      candidates: other,
      vibe: 'acoustic',
      role: 'bed',
      seed: 'anything',
    });
    expect(got?.path).toBe('piano/x.mp3');
  });

  it('treats an untagged legacy track as a bed of its folder', () => {
    // Every track imported before metadata existed has been used as a bed for
    // months. Excluding them would have emptied the library on deploy day.
    const legacy = [track('acoustic/old.mp3')];
    const got = selectBgm({ candidates: legacy, vibe: 'acoustic', role: 'bed', seed: 's' });
    expect(got?.path).toBe('acoustic/old.mp3');
  });

  it('returns null only when there is nothing at all', () => {
    expect(selectBgm({ candidates: [], vibe: 'acoustic', role: 'bed', seed: 's' })).toBeNull();
  });
});

describe('paletteForCommunity', () => {
  // The real Aberdeen mix: 38 places, one of them a brewpub, median 1.83 mi.
  const aberdeen = {
    amenities: 7,
    dining: 6,
    daily_errands: 4,
    outdoor: 4,
    schools: 3,
    shopping: 3,
    fitness: 3,
    other: 3,
    nightlife: 1,
    civic: 1,
    pets: 1,
    healthcare: 1,
    asian_community: 1,
  };

  it('does not let one brewpub make a suburb urban', () => {
    // The first version returned 'electronic' here, on `has('nightlife')`.
    expect(paletteForCommunity({ bucketCounts: aberdeen, medianMiles: 1.83 })).toBe('acoustic');
  });

  it('calls a walkable, dining-heavy neighbourhood urban', () => {
    expect(
      paletteForCommunity({
        bucketCounts: { dining: 6, nightlife: 4, shopping: 4, work_hubs: 2, outdoor: 1 },
        medianMiles: 0.6,
      }),
    ).toBe('electronic');
  });

  it('needs BOTH density and character, not either', () => {
    const urbanMix = { dining: 6, nightlife: 4, shopping: 4 };
    // Same places, but three miles away — a strip of restaurants you drive to.
    expect(paletteForCommunity({ bucketCounts: urbanMix, medianMiles: 3.0 })).not.toBe(
      'electronic',
    );
    // Walkable, but it is parks and schools.
    expect(
      paletteForCommunity({ bucketCounts: { schools: 3, outdoor: 5 }, medianMiles: 0.5 }),
    ).toBe('acoustic');
  });

  it('reads a shops-and-gym pocket with no parks as new build', () => {
    expect(
      paletteForCommunity({
        bucketCounts: { shopping: 4, fitness: 3, amenities: 3 },
        medianMiles: 2,
      }),
    ).toBe('piano');
  });

  it('falls back to acoustic before the POIs are resolved', () => {
    expect(paletteForCommunity({ bucketCounts: {}, medianMiles: null })).toBe('acoustic');
  });
});

describe('incumbency', () => {
  it('keeps what the community already shipped with when the library grows', () => {
    // Approving five tracks re-scored all six test communities before this
    // existed — the seed picks an index, and a longer list moves every index.
    const grown = [
      ...beds,
      ...['x', 'y', 'z', 'p', 'q'].map((n) => track(`acoustic/${n}.mp3`, 'bed')),
    ];
    const before = selectBgm({ candidates: beds, vibe: 'acoustic', role: 'bed', seed: 'abc' })!;
    const after = selectBgm({
      candidates: grown,
      vibe: 'acoustic',
      role: 'bed',
      seed: 'abc',
      incumbent: before.path,
    })!;
    expect(after.path).toBe(before.path);
  });

  it('lets go of a track that is no longer a candidate', () => {
    // Rejected, deleted, or re-tagged as a lead: the way out is the review.
    const got = selectBgm({
      candidates: beds,
      vibe: 'acoustic',
      role: 'bed',
      seed: 'abc',
      incumbent: 'acoustic/deleted.mp3',
    });
    expect(got).not.toBeNull();
    expect(got!.path).not.toBe('acoustic/deleted.mp3');
  });

  it('will not hold on to a lead track for a narrated film', () => {
    const mixed = [track('acoustic/loud.mp3', 'lead'), ...beds];
    const got = selectBgm({
      candidates: mixed,
      vibe: 'acoustic',
      role: 'bed',
      seed: 'abc',
      incumbent: 'acoustic/loud.mp3',
    })!;
    expect(got.meta?.role).toBe('bed');
  });
});

describe('energy', () => {
  it('prefers the asked-for energy within the palette', () => {
    const mixed = [
      track('acoustic/still.mp3', 'bed', 'acoustic', 'still'),
      track('acoustic/moving.mp3', 'bed', 'acoustic', 'moving'),
    ];
    for (const seed of ['a', 'b', 'c', 'd']) {
      expect(
        selectBgm({ candidates: mixed, vibe: 'acoustic', role: 'bed', energy: 'still', seed })?.meta
          ?.energy,
      ).toBe('still');
    }
  });

  it('ignores energy rather than returning nothing', () => {
    const only = [track('acoustic/moving.mp3', 'bed', 'acoustic', 'moving')];
    expect(
      selectBgm({ candidates: only, vibe: 'acoustic', role: 'bed', energy: 'still', seed: 's' })
        ?.path,
    ).toBe('acoustic/moving.mp3');
  });

  it('drops the energy filter when it would leave a token pool', () => {
    // The real library on 2026-09-03: 24 acoustic beds tagged gentle, 3 moving.
    // Asking for `moving` used to pin 81 listings onto those three.
    const library = [
      ...Array.from({ length: 24 }, (_, i) =>
        track(`acoustic/g${i}.mp3`, 'bed', 'acoustic', 'gentle'),
      ),
      ...Array.from({ length: 3 }, (_, i) =>
        track(`acoustic/m${i}.mp3`, 'bed', 'acoustic', 'moving'),
      ),
    ];
    const picked = new Set(
      Array.from(
        { length: 60 },
        (_, i) =>
          selectBgm({
            candidates: library,
            vibe: 'acoustic',
            role: 'bed',
            energy: 'moving',
            seed: `l${i}`,
          })?.path,
      ),
    );
    expect(picked.size).toBeGreaterThan(3);
  });

  it('still narrows when the asked-for energy is a real part of the palette', () => {
    const library = [
      ...Array.from({ length: 6 }, (_, i) =>
        track(`acoustic/g${i}.mp3`, 'bed', 'acoustic', 'gentle'),
      ),
      ...Array.from({ length: 6 }, (_, i) =>
        track(`acoustic/s${i}.mp3`, 'bed', 'acoustic', 'still'),
      ),
    ];
    for (const seed of ['a', 'b', 'c', 'd']) {
      expect(
        selectBgm({ candidates: library, vibe: 'acoustic', role: 'bed', energy: 'still', seed })
          ?.meta?.energy,
      ).toBe('still');
    }
  });
});

describe('usage', () => {
  it('passes over a track other films already use', () => {
    const got = selectBgm({
      candidates: beds,
      vibe: 'acoustic',
      role: 'bed',
      seed: 'abc',
      usage: { 'acoustic/a.mp3': 4, 'acoustic/b.mp3': 4 },
    });
    expect(got?.path).toBe('acoustic/c.mp3');
  });

  it('spreads a book across the library instead of leaving some tracks unused', () => {
    const library = Array.from({ length: 5 }, (_, i) => track(`acoustic/${i}.mp3`, 'bed'));
    const usage: Record<string, number> = {};
    for (let i = 0; i < 20; i++) {
      const got = selectBgm({
        candidates: library,
        vibe: 'acoustic',
        role: 'bed',
        seed: `listing-${i}`,
        usage,
      })!;
      usage[got.path] = (usage[got.path] ?? 0) + 1;
    }
    // Perfectly even: 20 films over 5 tracks is 4 each, and least-used-first
    // cannot do otherwise.
    expect(Object.values(usage).sort()).toEqual([4, 4, 4, 4, 4]);
  });

  it('leaves the incumbent alone however heavily used it is', () => {
    const got = selectBgm({
      candidates: beds,
      vibe: 'acoustic',
      role: 'bed',
      seed: 'abc',
      incumbent: 'acoustic/a.mp3',
      usage: { 'acoustic/a.mp3': 99 },
    });
    expect(got?.path).toBe('acoustic/a.mp3');
  });
});

describe('paletteForListing', () => {
  it('reads price as restraint, not as a category', () => {
    // The old taxonomy had a $2M+ bucket that fires on under 5% of the book
    // and means something different in every market. A percentile does not.
    expect(paletteForListing({ pricePercentile: 0.95 }).energy).toBe('still');
    expect(paletteForListing({ pricePercentile: 0.5 }).energy).toBe('gentle');
    expect(paletteForListing({ pricePercentile: 0.1 }).energy).toBe('moving');
  });

  it('takes instruments from the building, not the price', () => {
    expect(paletteForListing({ yearBuilt: 2022, pricePercentile: 0.1 }).vibe).toBe('piano');
    expect(paletteForListing({ yearBuilt: 1974, pricePercentile: 0.99 }).vibe).toBe('acoustic');
  });

  it('has a sane answer when both fields are missing', () => {
    // year_built is absent on 11 of 265 listings and price on 4.
    expect(paletteForListing({})).toEqual({ vibe: 'acoustic', energy: 'gentle' });
  });
});

describe('pricePercentile', () => {
  const peers = [200_000, 300_000, 400_000, 500_000, 600_000, 700_000, 800_000, 900_000];

  it('refuses to compute one from a peer group too thin to mean anything', () => {
    // A "top 10% of what sells here" drawn from four listings is noise wearing
    // a statistic's clothes, and the caller turns the number into audible
    // restraint. Null tells it to widen the comparison or take the middle.
    expect(pricePercentile(500_000, peers.slice(0, MIN_PRICE_PEERS - 1))).toBeNull();
    expect(pricePercentile(500_000, peers)).not.toBeNull();
  });

  it('counts at-or-below, so the cheapest listing is not zero', () => {
    // It is still one of the prices this market contains.
    expect(pricePercentile(200_000, peers)).toBeCloseTo(1 / 8);
    expect(pricePercentile(900_000, peers)).toBe(1);
    expect(pricePercentile(500_000, peers)).toBeCloseTo(4 / 8);
  });

  it('ignores junk prices rather than letting them shift the answer', () => {
    const dirty = [...peers, 0, Number.NaN, -1];
    expect(pricePercentile(500_000, dirty)).toBe(pricePercentile(500_000, peers));
  });

  it('feeds the palette the restraint the market says it should', () => {
    // The end-to-end shape of the 2026-08-23 wiring: a top-decile home in its
    // own market gets the sparse cut, an entry-level one the moving cut.
    const top = pricePercentile(900_000, peers);
    const entry = pricePercentile(200_000, peers);
    expect(paletteForListing({ pricePercentile: top }).energy).toBe('still');
    expect(paletteForListing({ pricePercentile: entry }).energy).toBe('moving');
  });
});

describe('selectBgm — length (phase366.25)', () => {
  // Alpharetta's and Sugar Hill's city films ran 118 s on 80 s and 98 s
  // tracks; the mux loops a short track, so its opening was heard twice.
  const sized = (path: string, seconds?: number): BgmCandidate => ({
    ...track(path, 'bed'),
    ...(seconds !== undefined ? { seconds } : {}),
  });

  it('leaves out a track shorter than the film', () => {
    const picks = new Set(
      ['a', 'b', 'c', 'd', 'e', 'f'].map(
        (seed) =>
          selectBgm({
            candidates: [sized('acoustic/short.mp3', 80), sized('acoustic/long.mp3', 194)],
            vibe: 'acoustic',
            role: 'bed',
            seed,
            minSeconds: 118,
          })?.path,
      ),
    );
    expect([...picks]).toEqual(['acoustic/long.mp3']);
  });

  it('drops even the incumbent when it would loop', () => {
    const got = selectBgm({
      candidates: [sized('acoustic/short.mp3', 98), sized('acoustic/long.mp3', 124)],
      vibe: 'acoustic',
      role: 'bed',
      seed: 'x',
      incumbent: 'acoustic/short.mp3',
      minSeconds: 118,
    });
    expect(got?.path).toBe('acoustic/long.mp3');
  });

  it('keeps a track of unknown length, and never returns nothing', () => {
    expect(
      selectBgm({
        candidates: [sized('acoustic/unmeasured.mp3')],
        vibe: 'acoustic',
        role: 'bed',
        seed: 'x',
        minSeconds: 118,
      })?.path,
    ).toBe('acoustic/unmeasured.mp3');
    expect(
      selectBgm({
        candidates: [sized('acoustic/short.mp3', 60)],
        vibe: 'acoustic',
        role: 'bed',
        seed: 'x',
        minSeconds: 118,
      })?.path,
    ).toBe('acoustic/short.mp3');
  });
});

describe('musicSwitchAt (phase868)', () => {
  // Chapters change at 20, 45, 70 and 95 s of a 117 s city film.
  const chapters = [20, 45, 70, 95];

  it('changes at the latest chapter the first track still covers', () => {
    // An 88 s track covers through 70 (+1.5 s of fade); the second, 86 s, reaches the end.
    expect(musicSwitchAt(chapters, 88, 86, 117)).toBe(70);
  });

  it('needs the second track to reach the end', () => {
    // From 45, a 60 s track ends at 105 — short of 117; from 70 it reaches 130.
    expect(musicSwitchAt(chapters, 88, 60, 117)).toBe(70);
    expect(musicSwitchAt(chapters, 50, 60, 117)).toBeNull();
  });

  it('has no switch without a chapter to change at', () => {
    expect(musicSwitchAt([], 88, 88, 117)).toBeNull();
  });
});

describe('selectBgm — nearby (phase1276)', () => {
  const library = [...beds, track('piano/p.mp3', 'bed'), track('electronic/e.mp3', 'bed')];
  const pick = (over: Partial<Parameters<typeof selectBgm>[0]>) =>
    selectBgm({ candidates: library, vibe: 'acoustic', role: 'bed', seed: 'abc', ...over })?.path;

  it('takes a track no film nearby has, though the library uses it more', () => {
    expect(
      pick({
        near: { 'acoustic/a.mp3': 1, 'acoustic/b.mp3': 1 },
        usage: { 'acoustic/c.mp3': 9 },
      }),
    ).toBe('acoustic/c.mp3');
  });

  it('takes a piano before it repeats a guitar nearby, and never a synth', () => {
    const near = { 'acoustic/a.mp3': 1, 'acoustic/b.mp3': 1, 'acoustic/c.mp3': 1 };
    expect(pick({ near })).toBe('piano/p.mp3');
    // All heard: the palette asked for, not the synth nobody has.
    expect(pick({ near: { ...near, 'piano/p.mp3': 1 } })).toMatch(/^acoustic\//);
  });

  it('leaves the energy asked for before it repeats within it', () => {
    const mixed = [
      track('acoustic/still.mp3', 'bed', 'acoustic', 'still'),
      track('acoustic/moving.mp3', 'bed', 'acoustic', 'moving'),
    ];
    expect(pick({ candidates: mixed, energy: 'still', near: { 'acoustic/still.mp3': 1 } })).toBe(
      'acoustic/moving.mp3',
    );
  });

  it('lets a shipped track go only when another is heard less nearby', () => {
    const incumbent = 'acoustic/a.mp3';
    expect(pick({ incumbent, near: { 'acoustic/b.mp3': 1 } })).toBe(incumbent);
    expect(pick({ incumbent, near: { 'acoustic/a.mp3': 1 } })).not.toBe(incumbent);
    // Everything is heard once: moving would swap one repeat for another.
    expect(pick({ incumbent, near: Object.fromEntries(library.map((c) => [c.path, 1])) })).toBe(
      incumbent,
    );
  });

  it('gives a city no repeat until the library runs out', () => {
    const near: Record<string, number> = {};
    for (let i = 0; i < 4; i++) {
      const got = pick({ seed: `film-${i}`, near, usage: near }) as string;
      near[got] = (near[got] ?? 0) + 1;
    }
    expect(Object.values(near)).toEqual([1, 1, 1, 1]);
  });
});

describe('selectBgm — styles (phase1285)', () => {
  const styled = (style: string, n: number): BgmCandidate => {
    const t = track(`acoustic/${style}-${n}.mp3`, 'bed');
    return { ...t, meta: t.meta && { ...t.meta, style } };
  };
  const library = ['harp', 'marimba', 'folk'].flatMap((s) =>
    [1, 2, 3, 4, 5, 6].map((n) => styled(s, n)),
  );
  const run = (films: number, styles: string[]) => {
    const near: Record<string, number> = {};
    const order: string[] = [];
    for (let i = 0; i < films; i++) {
      const got = selectBgm({
        candidates: library,
        vibe: 'acoustic',
        role: 'bed',
        seed: `film-${i}`,
        near,
        styles,
      });
      if (!got) throw new Error('no track');
      near[got.path] = (near[got.path] ?? 0) + 1;
      order.push(got.meta?.style ?? '');
    }
    return { near, order };
  };

  it('gives a place its own style while its turn lasts', () => {
    expect(run(3, ['harp']).order).toEqual(['harp', 'harp', 'harp']);
  });

  it('turns the styles over where many films nearby suit the same one', () => {
    const { near, order } = run(12, ['harp']);
    expect(Object.values(near).every((n) => n === 1)).toBe(true);
    const n = (s: string) => order.filter((o) => o === s).length;
    expect([n('harp'), n('marimba'), n('folk')].sort()).toEqual([3, 3, 6]);
  });

  it('opens guitar and piano alike to a film, and still no synth', () => {
    const got = selectBgm({
      candidates: [track('piano/p.mp3', 'bed'), track('electronic/e.mp3', 'bed'), ...beds],
      vibe: 'acoustic',
      role: 'bed',
      seed: 's',
      near: { 'acoustic/a.mp3': 1 },
      styles: [],
    });
    expect(got?.path).toBe('piano/p.mp3');
  });
});
