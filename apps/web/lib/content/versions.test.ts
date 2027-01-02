import { createHash } from 'node:crypto';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { promptKey } from '@/lib/ai/research-versions';
import { CURATOR_READS_FROM } from '@/lib/poi/tour-orchestrator/curator';
import { describe, expect, it } from 'vitest';
import { PROMPTS_TODAY } from './prompts-today';
import { TRACKS, TRACK_KEYS, type TrackKey, newestKey, versionAt, versionsOf } from './versions';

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

/** The key of each prompt track's prompt as it is asked today, for one fixed place (`prompts-today.ts`). */
const ASKED_TODAY: Record<string, () => string> = Object.fromEntries(
  Object.entries(PROMPTS_TODAY).map(([k, prompts]) => [
    k,
    () => (k === 'research' ? promptKey(prompts()[0] ?? '') : wordingKey(...prompts())),
  ]),
);

/** What a prompt is sent through: the Codex plan's runner and its three ways in, and Gemini's. */
const SENT = /\b(runCodex|askWords|askJson|askLong|geminiGenerate)\(/;

/**
 * Every file that sends a prompt, and the tracks that hold what it asks with
 * (phase1310; before it a list of the files whose prompts had none). A file
 * that begins to ask is named here with its track, or the test below says so.
 */
const ASKS: Record<string, readonly TrackKey[]> = {
  'lib/cities/work.ts': ['work.figures'],
  'lib/communities/fact-sections.ts': ['facts.section'],
  'lib/communities/fact-tiers.ts': ['facts.tier'],
  'lib/communities/facts-ask.ts': ['facts', 'city.facts', 'area.facts'],
  'lib/communities/find-links.ts': ['place.links'],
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
  'lib/poi/tour-steps/views.ts': ['tag.view'],
  'lib/poi/tour-steps/city-story.ts': ['city.story'],
  'lib/poi/tour-steps/fingerprint.ts': ['scenes'],
  'lib/poi/tour-steps/place-facts.ts': ['place.facts'],
  'lib/poi/tour-steps/elsewhere.ts': ['tag.elsewhere'],
  // `scripted` sends what the pictures are chosen by and, for `retell` and `where`, the lines' own.
  'lib/poi/tour-steps/plan.ts': ['pictures.pick', 'lines.retell', 'lines.where'],
  'lib/poi/tour-steps/research.ts': ['research', 'city.research', 'area.research'],
  '../../scripts/admin/area-parts.ts': ['area.parts'],
  '../../scripts/admin/city-around.ts': ['city.known'],
  '../../scripts/admin/city-work.ts': ['work.employers'],
  // One of the topics a city's profile looks up, asked alone for a city with no film.
  '../../scripts/admin/city-basics.ts': ['city.profile'],
  '../../scripts/admin/board-chinese.ts': ['translation'],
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
  '../../scripts/admin/basic-card-photos.ts':
    'the photographs that stand in on the card of a place with no film: each row keeps the wording that chose it (`ASKED`)',
  'lib/fmls-stats/search-amenities.ts':
    'what Search finds a community by: no page or film says it, and each row keeps the facts it read',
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

  it('leaves the number a kept photo reading carries alone: renumbering it would have every photograph read again, paid', () => {
    // `poi_photos.curator_version` holds 3 and 4 (17,804 photographs on 2026-12-28); the track's own number began at 1.
    expect(CURATOR_READS_FROM).toBe(3);
  });

  it('keeps how a level’s facts are asked for and worded as one track', () => {
    expect(TRACK_KEYS.filter((k) => /facts\.(ask|words)$/.test(k))).toEqual([]);
  });

  it('says which version something made at a moment stood on', () => {
    // The drafts before a track's version 1 are no versions.
    expect(versionAt('plan.rules', '2026-12-24T16:30:00.000Z')).toBe(0);
    expect(versionAt('plan.rules', '2026-12-25T00:00:00Z')).toBe(1);
    expect(versionAt('facts', '2026-12-25T12:00:00Z')).toBe(0);
    expect(versionAt('facts', '2026-12-28T00:00:00Z')).toBe(1);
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
