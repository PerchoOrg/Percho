import { describe, expect, it } from 'vitest';
import { roomForLines } from './line-room';
import { onScreenS } from './scheduler';
import {
  claimsItsOwn,
  fillLines,
  fillTold,
  keepStops,
  toldShots,
  withoutPaperwork,
} from './told-script';

const shot = (photo_id: string, poi_id: string, engine = 'kenburns') => ({
  photo_id,
  poi_id,
  engine,
  duration_s: 3,
});
type S = ReturnType<typeof shot>;
const home = {
  id: 'home',
  home: true,
  name: 'Oakhurst',
  shots: [shot('roofs', 'own'), shot('street', 'own')],
  seen: ['roofs', 'a street of porches'],
};
const stop = (id: string, ...photos: string[]) => ({
  id,
  home: false,
  name: id,
  shots: photos.map((p) => shot(p, id)),
  seen: photos,
});
const words = (n: number) => `${Array(n).fill('word').join(' ')}.`;

describe('a community no picture shows', () => {
  it('is not told by what somebody planned', () => {
    const facts = [
      { fact: "Meritage's 2020 plan put the pool at the back." },
      { fact: 'The developer proposed one way in.' },
      { fact: 'Building it brought David Weekley Homes back to north Forsyth.' },
      { fact: 'The county lists the amenity site at 2808 Sweet Red Circle.', kind: 'record' },
      { fact: 'A creek marked the western edge of the land.', kind: 'history' },
    ];
    expect(withoutPaperwork(facts)).toEqual([facts[4]]);
  });
  it('does not claim its own things over another place', () => {
    const own = 'The new neighborhood has its own fishing lake, pool and playground.';
    expect(claimsItsOwn(own, 'Settingdown Farms')).toBe(true);
    expect(claimsItsOwn('Vines (West) has a pool.', 'Vines (West)')).toBe(true);
    expect(claimsItsOwn('From the playground it is a mile to Apremont.', 'Apremont')).toBe(false);
  });
});

describe('toldShots', () => {
  it('holds each picture as long as its sentence', () => {
    const shots = toldShots([
      {
        stop: 2,
        text: 'This was it. It was so for a very long time and nobody minded.',
        shots: [shot('a', 'x'), shot('b', 'x', 'seedance')],
      },
    ]);
    expect(shots.map((s) => s.stop)).toEqual([2, 2]);
    expect(shots[0]?.duration_s).toBeLessThan(shots[1]?.duration_s ?? 0);
    expect(shots[1]?.engine).toBe('kenburns');
    // 14 words at the narrator's pace, and the gap after them.
    expect(onScreenS(shots.map((s) => s.duration_s))).toBeGreaterThan(14 / 2.3 + 0.35);
  });

  it('counts the room the plan will make for a sentence longer than a still', () => {
    const lines = [
      { stop: 1, text: `Short one. ${words(26)}`, shots: [shot('a', 'x'), shot('b', 'x')] },
    ];
    const shots = toldShots(lines);
    const again = roomForLines(shots, [{ text: lines[0]?.text, startClip: 0, endClip: 1 }], 8);
    expect(again.map((s) => s.duration_s)).toEqual(shots.map((s) => s.duration_s));
  });
});

describe('fillLines', () => {
  const gym = stop('gym', 'rowers', 'sleds', 'ropes');
  const held = (lines: Parameters<typeof toldShots<S>>[0]) =>
    toldShots(lines).map((s) => s.duration_s);

  it('gives a still held long another picture of its place, under the same words', () => {
    const lines = [{ stop: 1, text: words(16), shots: [gym.shots[0] as S] }];
    expect(held(lines)).toEqual([8]);
    const filled = fillLines(lines, [gym], 90);
    expect(filled[0]?.shots.map((s) => s.photo_id)).toEqual(['rowers', 'sleds']);
    expect(filled[0]?.text).toBe(lines[0]?.text);
    expect(Math.max(...held(filled))).toBeLessThanOrEqual(5);
    expect(onScreenS(held(filled))).toBeLessThanOrEqual(onScreenS(held(lines)));
  });

  it('splits the long sentence, not the short one beside it', () => {
    const lines = [
      { stop: 1, text: `Short one. ${words(14)}`, shots: [gym.shots[0] as S, gym.shots[1] as S] },
    ];
    const filled = fillLines(lines, [gym], 90);
    expect(filled[0]?.shots.map((s) => s.photo_id)).toEqual(['rowers', 'sleds', 'ropes']);
    expect(held(filled)[0]).toBe(held(lines)[0]);
  });

  it('shows no picture twice, and leaves a place with no more as it is', () => {
    const lines = [
      { stop: 1, text: words(16), shots: [home.shots[0] as S] },
      { stop: 2, text: words(16), shots: [home.shots[1] as S] },
      { stop: 3, text: words(16), shots: [shot('sign', 'solarium')] },
    ];
    const filled = fillLines(lines, [home, home, stop('solarium', 'sign')], 90);
    expect(filled.map((line) => line.shots.map((s) => s.photo_id))).toEqual([
      ['roofs'],
      ['street'],
      ['sign'],
    ]);
  });

  it('leaves out a picture that would make the film longer', () => {
    // Ten words are 5.5 seconds over one still and 6 over two.
    const lines = [{ stop: 1, text: words(10), shots: [gym.shots[0] as S] }];
    expect(fillLines(lines, [gym], 5)[0]?.shots).toHaveLength(1);
    expect(fillLines(lines, [gym], 90)[0]?.shots).toHaveLength(2);
  });

  it("gives the community's opening what no line tells of its own, and its pool's line nothing of the courts", () => {
    const own = (id: string, ...photos: string[]) => ({ ...stop(id, ...photos), own: true });
    const stops = [home, own('pool', 'lanes'), own('courts', 'nets', 'lights')];
    const lines = [
      { stop: 1, text: words(40), shots: home.shots as S[] },
      { stop: 2, text: words(16), shots: [shot('lanes', 'pool')] },
    ];
    const filled = fillLines(lines, stops, 90);
    expect(filled[0]?.shots.map((s) => s.photo_id)).toEqual(['roofs', 'nets', 'street', 'lights']);
    expect(filled[1]?.shots.map((s) => s.photo_id)).toEqual(['lanes']);
  });

  it('plays three pictures of a place and no more, and of the community as many as it has', () => {
    const park = stop('park', 'lawn', 'pond', 'swings', 'bridge');
    const lines = [{ stop: 1, text: words(40), shots: [park.shots[0] as S, park.shots[1] as S] }];
    expect(fillLines(lines, [park], 90)[0]?.shots.map((s) => s.photo_id)).toEqual([
      'lawn',
      'swings',
      'pond',
    ]);
    const own = {
      ...home,
      shots: ['roofs', 'street', 'porch', 'gate', 'lawns'].map((x) => shot(x, 'own')),
    };
    const opening = [{ stop: 1, text: words(40), shots: [own.shots[0] as S] }];
    expect(fillLines(opening, [own], 90)[0]?.shots).toHaveLength(5);
  });

  it('shares a line out evenly when one of its pictures is left long beside a short one', () => {
    const pool = stop('pool', 'lanes', 'slide');
    const lines = [{ stop: 1, text: `${words(16)} Permanent marker.`, shots: pool.shots as S[] }];
    expect(held(lines)).toEqual([7.5, 2]);
    const filled = fillLines(lines, [pool], 90);
    expect(filled[0]?.shots.map((s) => s.photo_id)).toEqual(['lanes', 'slide']);
    expect(Math.max(...held(filled))).toBeLessThanOrEqual(5);
    expect(onScreenS(held(filled))).toBeLessThanOrEqual(onScreenS(held(lines)));
  });

  it('does not cut a clip made before, which is as long as it is', () => {
    const clip = { ...shot('rowers', 'gym'), clip_s: 6 };
    const lines = [{ stop: 1, text: words(10), shots: [clip as S] }];
    expect(fillLines(lines, [gym], 90)[0]?.shots).toHaveLength(1);
  });
});

describe('fillTold', () => {
  const gym = stop('gym', 'rowers', 'sleds');
  const film = [
    { ...shot('roofs', 'own'), stop: 1 },
    { ...shot('rowers', 'gym'), stop: 4 },
  ];
  const script = {
    sections: [
      { index: 0, startClip: 0, endClip: 0 },
      { index: 1, startClip: 1, endClip: 1 },
    ],
    segments: [
      { index: 0, text: words(16) },
      { index: 1, text: words(16) },
    ],
  };

  it("adds pictures under a film's own lines, each shot under its line's number", () => {
    const shots = fillTold(film, script, [home, gym], 90);
    expect(shots?.map((s) => s.photo_id)).toEqual(['roofs', 'street', 'rowers', 'sleds']);
    expect(shots?.map((s) => s.stop)).toEqual([1, 1, 4, 4]);
  });

  it('gives nothing to a line whose place the pool no longer holds', () => {
    const shots = fillTold(film, script, [gym], 90);
    expect(shots?.map((s) => s.photo_id)).toEqual(['roofs', 'rowers', 'sleds']);
  });

  it('is null for a film that was not cut to a script, or has a silent section', () => {
    expect(fillTold([shot('roofs', 'own'), film[1] as S], script, [home, gym], 90)).toBeNull();
    expect(
      fillTold(film, { ...script, segments: [script.segments[0]] as never }, [home, gym], 90),
    ).toBeNull();
  });
});

describe('keepStops', () => {
  const film = [
    { ...shot('roofs', 'own'), stop: 1 },
    { ...shot('rowers', 'gym'), stop: 3 },
    { ...shot('sleds', 'gym'), stop: 3 },
    { ...shot('sign', 'solarium'), stop: 2 },
  ];
  it("puts a new picture of the place under the place's line", () => {
    const now = [film[0], shot('weights', 'gym'), film[2], film[3]] as S[];
    expect(keepStops(film, now).map((s) => (s as { stop?: number }).stop)).toEqual([1, 3, 3, 2]);
  });
  it("does not put the lake under the pool's line, though both are the community's", () => {
    const own = (photo: string, name: string) => ({
      ...shot(photo, 'site'),
      bucket: 'amenities',
      poi_name: name,
    });
    const club = [
      { ...own('gate', 'Legacy Park Entrance'), home: true, stop: 1 },
      { ...own('pool', 'Legacy Park Pool'), stop: 2 },
      { ...own('slide', 'Legacy Park Pool'), stop: 2 },
    ];
    const lake = [club[0], own('lake', 'Legacy Park Lake'), club[2]] as typeof club;
    expect(keepStops(club, lake).map((s) => s.photo_id)).toEqual(['gate', 'slide']);
    const lanes = [club[0], own('lanes', 'Legacy Park Pool'), club[2]] as typeof club;
    expect(keepStops(club, lanes).map((s) => s.stop)).toEqual([1, 2, 2]);
  });
  it('leaves out another place while the line has a picture, else gives it a line', () => {
    const yoga = [film[0], shot('mats', 'yoga'), film[2], film[3]] as S[];
    expect(keepStops(film, yoga).map((s) => s.photo_id)).toEqual(['roofs', 'sleds', 'sign']);
    const hall = [film[0], film[1], film[2], shot('hall', 'town-hall')] as S[];
    expect((keepStops(film, hall).at(-1) as { stop?: number }).stop).toBe(4);
  });
});
