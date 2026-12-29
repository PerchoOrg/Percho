/**
 * The city film's cut (phase326). PURE: the script in the city's profile and
 * the city's photos in; the shot list and the narration out.
 *
 * The third shape of this file, and the reasons are the owner's:
 *
 *   v1 — a reel of places, the community recipe. "看完我对这个城市没有基本的了解."
 *   v2 — data frames, then one shot per place. "前半部分感觉在罗列数字 不生动
 *        像ppt 后半部分又过度到非常具体的店面."
 *   v3 — one claim, then the proof. Every second is a picture of the city; a
 *        figure is a callout on the shot it belongs to. On its storyboard:
 *        "第一个还不错 有几个没有照片的感觉不好 … 最好是全部都有对应的照片."
 *
 * So the script names its own photographs. A line is spoken over the photos
 * listed under it and no others, and a line whose photo this city does not
 * hold is a PROBLEM, not something to paper over with a related picture — the
 * plan step refuses to plan until there are none. Nothing here chooses a
 * photo: choosing is the editor's job, done when the line is written — except
 * that a rejected photo gives way to another of the SAME place
 * (`swapRejectedPhotos`, phase1049).
 */

import { TOUR_XFADE_S } from '@/lib/feed/tour-segments';
import { WORDS_PER_SECOND } from '@/lib/poi/tour-orchestrator/pace';
import type { CityFilmCallout, CityFilmLine, CityProfile } from '@/lib/zod/city-profile';
import { MIN_SECTION_SHARE, sectionOf, sectionStretch, shortSections } from './chapters';
import { type DrawnCard, oneCardALine } from './held-cards';

/** What the cut needs to know about one of the city's photos. */
export interface FilmPhoto {
  id: string;
  poiId: string;
  poiName: string;
  bucket: string;
  width: number | null;
  height: number | null;
  /** A paid Seedance clip is already rendered for this photo. */
  seedanceReady: boolean;
  /** Why the city may not use it, when it may not (phase343). */
  rejected?: string;
}

/** One clip of the film, in the shape the generate and assemble steps read. */
export interface FilmShot {
  photo_id: string;
  poi_id: string;
  poi_name: string;
  bucket: string;
  engine: 'kenburns' | 'depthflow' | 'seedance';
  /**
   * Null until the shot is directed (`lib/cities/motion.ts`), unless the
   * script asked for a Ken Burns move by name.
   */
  move: string | null;
  duration_s: number;
  /** Seedance only — written when the shot is directed. */
  prompt: string | null;
  ai_generated: boolean;
  label: string;
  chip_label: string;
  /** The chapter's chip label, where only the city can name it (`signature`). */
  bucket_label?: string;
  label_distance: '';
  sort_order: number;
  /** Drawn over the clip by the render worker at assembly. */
  callout?: DrawnCard;
}

export interface NarrationSegment {
  index: number;
  text: string;
  words: number;
  startClip: number;
  endClip: number;
  startS: number;
  endS: number;
  trimmed: false;
}

export interface CityFilm {
  shots: FilmShot[];
  segments: NarrationSegment[];
  /** Why the film cannot be made as written. Empty, or nothing is planned. */
  problems: string[];
  warnings: string[];
  /** Running time before the end card. */
  seconds: number;
}

// ─── timing ─────────────────────────────────────────────────────────────────

/** Every clip gives this much to the crossfade (`TOUR_XFADE_S`, the worker's own). */
const XFADE_S = TOUR_XFADE_S;
/**
 * Silence a line needs besides its clips' crossfades: the worker keeps 0.35s
 * between lines (`NARRATION_MIN_GAP_S`), and the pace above is an average.
 */
const LINE_AIR_S = 0.6;
/** A Seedance clip is this long, whatever the plan asks for. */
const SEEDANCE_S = 4;
/** Owner 2026-11-17: "总体不要超过三个就好". */
export const MAX_SEEDANCE_SHOTS = 3;
/** The longest a picture is held to bring its section to its share: the picture changes every 3 to 5 seconds. */
const HOLD_MAX_S = 5;
/** Shorter than this and a clip is two crossfades with nothing between them. */
const MIN_SHOT_S = 2.5;

const half = (s: number) => Math.round(s * 2) / 2;
const halfUp = (s: number) => Math.ceil(s * 2 - 1e-9) / 2;
const tokens = (text: string) =>
  text
    .trim()
    .split(/\s+/)
    .filter((t) => /[A-Za-z0-9]/.test(t));

/**
 * Words as they are SPOKEN: a figure is one token on the page and two or three
 * words aloud ("1990", "85").
 */
export function spokenWords(text: string): number {
  return tokens(text).reduce((a, t) => a + (/\d/.test(t) ? 2.5 : 1), 0);
}

/**
 * A full stop, a colon or a dash INSIDE a line is a breath: the voice stops for
 * about this long. The first v3 cut timed lines by words alone and the four it
 * had to speed up were the four with a sentence break in them — "Most suburbs
 * just spread. Suwanee, Georgia, built itself a downtown." took 4.9s, not 4.3.
 */
const BREATH_S = 0.35;

/** How long a line takes to say. */
export function speechSeconds(text: string): number {
  const breaths = (
    text
      .trim()
      .replace(/[.!?]+$/, '')
      .match(/[.!?:;—]\s/g) ?? []
  ).length;
  return spokenWords(text) / WORDS_PER_SECOND + breaths * BREATH_S;
}

/**
 * How many seconds of clip a line needs across `shots` clips.
 *
 * A line owns the screen from its first clip's start to the next line's first
 * clip, and each clip overlaps its neighbour by the crossfade — so n clips of
 * total length T give the line T − n × 0.5s to be spoken in.
 */
export function lineSeconds(text: string, shots: number): number {
  return speechSeconds(text) + LINE_AIR_S + XFADE_S * shots;
}

// ─── moves ──────────────────────────────────────────────────────────────────

/** The film canvas, `CANVAS_W / CANVAS_H` in the worker. */
const CANVAS_ASPECT = 1080 / 1576;

/**
 * A camera move for a shot nobody could direct — a photo the Curator returned
 * no annotation for (`lib/cities/motion.ts`). Until phase347 this was EVERY
 * shot's move, which made a film of landscape photos a film of pans.
 *
 * A landscape photo is wider than the canvas, so a pan shows what a centred
 * crop would cut off; an upright one already fills the frame and gets a push.
 * `nth` alternates the direction so two neighbours never move alike.
 */
export function defaultMove(photo: Pick<FilmPhoto, 'width' | 'height'>, nth: number): string {
  const aspect = photo.width && photo.height ? photo.width / photo.height : 1.33;
  if (aspect > CANVAS_ASPECT * 1.25) return nth % 2 === 0 ? 'pan_lr' : 'pan_rl';
  return nth % 2 === 0 ? 'push_in_slow' : 'pull_back';
}

// ─── the cut ────────────────────────────────────────────────────────────────

/**
 * A script shot whose photo the city rejected plays another photo of the same
 * place (phase1049): the first one not rejected and not named anywhere in the
 * script. The line keeps its words; the move and any Seedance ask were for the
 * old picture and are left to the directing step. A place with no photo left
 * leaves the line when the line has another photo to play (phase1069.18);
 * a line with nothing else stays a problem for `buildCityFilm` to report
 * (owner 2026-12-16, on Ellijay and Dawsonville stopped by a board's "Not
 * this place").
 */
export function swapRejectedPhotos(
  lines: readonly CityFilmLine[],
  photos: readonly FilmPhoto[],
): { lines: CityFilmLine[]; swapped: string[] } {
  const named = (p: FilmPhoto, ref: string) => p.id === ref || p.id.startsWith(ref);
  const taken = new Set(
    photos
      .filter((p) => lines.some((l) => l.shots.some((s) => named(p, s.photo))))
      .map((p) => p.id),
  );
  const swapped: string[] = [];
  const out = lines.map((line, li) => ({
    ...line,
    shots: line.shots
      .map((s) => {
        const hits = photos.filter((p) => named(p, s.photo));
        const hit = hits.length === 1 ? hits[0] : undefined;
        if (!hit?.rejected) return s;
        const next = photos.find((p) => p.poiId === hit.poiId && !p.rejected && !taken.has(p.id));
        if (!next) {
          // Nothing of the place left: the shot leaves the line when the line
          // keeps another photo that plays (phase1069.18 — a rejected photo is
          // not in a film; Acworth's re-plan stopped on one).
          const others = line.shots.some(
            (o) => o !== s && photos.some((p) => named(p, o.photo) && !p.rejected),
          );
          if (others) {
            swapped.push(
              `line ${li + 1}: ${s.photo} is ${hit.rejected} — left out, nothing of the place to play`,
            );
            return null;
          }
          return s;
        }
        taken.add(next.id);
        swapped.push(
          `line ${li + 1}: ${s.photo} is ${hit.rejected} — plays ${next.id.slice(0, 8)} of the same place`,
        );
        const { move: _move, seedance: _seedance, ...rest } = s;
        return { ...rest, photo: next.id };
      })
      .filter((s): s is NonNullable<typeof s> => s !== null),
  }));
  return { lines: out, swapped };
}

/**
 * The script's shots with Seedance only where a clip is already made, three at
 * most: a new one is not bought (owner 2026-12-19: 「不用新的seedance」), so an
 * ask for one plays as a photo from the start. Counted as asked, Woodstock's
 * plan was refused for three clips its render would never have made
 * (phase1430). A made clip past the third plays as its photo too. PURE.
 */
export function onlyMadeSeedance<
  L extends { shots?: ReadonlyArray<{ photo?: string; seedance?: boolean }> },
>(lines: readonly L[], photos: readonly Pick<FilmPhoto, 'id' | 'seedanceReady'>[]): L[] {
  let clips = 0;
  return lines.map((line) => ({
    ...line,
    shots: line.shots?.map((s) => {
      if (s.seedance === false) return s;
      const made =
        !!s.photo && photos.some((p) => p.seedanceReady && p.id.startsWith(s.photo ?? ''));
      if (made && clips < MAX_SEEDANCE_SHOTS) {
        clips += 1;
        return s;
      }
      return made || s.seedance ? { ...s, seedance: false } : s;
    }),
  }));
}

export function buildCityFilm(input: {
  /** Only its script is read: a draft's film stands for a whole profile here. */
  profile: Pick<CityProfile, 'film'>;
  /** Every photo linked to this city; a rejected one carries `rejected`. */
  photos: readonly FilmPhoto[];
}): CityFilm {
  const problems: string[] = [];
  const warnings: string[] = [];
  const shots: FilmShot[] = [];
  const segments: NarrationSegment[] = [];
  const usedAt = new Map<string, number>();
  const lines = input.profile.film.lines;
  let at = 0;

  const find = (ref: string): FilmPhoto | string => {
    const hits = input.photos.filter((p) => p.id === ref || p.id.startsWith(ref));
    if (hits.length === 1) {
      const hit = hits[0] as FilmPhoto;
      return hit.rejected ? `${ref} is ${hit.rejected}` : hit;
    }
    return hits.length === 0
      ? `no photo ${ref} among this city's photos`
      : `${ref} matches ${hits.length} photos — use the full id`;
  };

  lines.forEach((line, li) => {
    const n = li + 1;
    const resolved: Array<{
      photo: FilmPhoto;
      weight: number;
      /** Plays as a Seedance clip: one is cached, or the script asks for one. */
      seedance: boolean;
      move?: string;
      label?: string;
      callout?: CityFilmCallout;
    }> = [];
    for (const s of line.shots) {
      const photo = find(s.photo);
      if (typeof photo === 'string') {
        problems.push(`line ${n} ("${line.say.slice(0, 40)}…"): ${photo}`);
        continue;
      }
      const before = usedAt.get(photo.id);
      if (before != null) {
        problems.push(
          `line ${n}: photo ${s.photo} is already under line ${before} — a picture is shown once`,
        );
        continue;
      }
      usedAt.set(photo.id, n);
      resolved.push({
        photo,
        weight: s.weight ?? 1,
        // A cached clip plays unless the script says no: another film can buy
        // one for a photo this film shares, and it must not push a cut the
        // owner has seen past the three (Alpharetta, phase720).
        seedance: s.seedance === false ? false : photo.seedanceReady || s.seedance === true,
        move: s.move,
        label: s.label,
        callout: s.callout,
      });
    }
    // A line that lost a photo is already a problem; do not time what is left.
    if (resolved.length !== line.shots.length) return;

    // Seedance clips are four seconds, fixed; the line's other clips share
    // what remains by weight.
    const need = lineSeconds(line.say, resolved.length);
    const fixed = resolved.filter((r) => r.seedance);
    const free = resolved.filter((r) => !r.seedance);
    let remaining = need - fixed.length * SEEDANCE_S;
    let weightLeft = free.reduce((a, r) => a + r.weight, 0);
    // The last line may run on over the end card; any other would run into the
    // next line's clip.
    if (free.length === 0 && remaining > 0.25 && li < lines.length - 1) {
      warnings.push(
        `line ${n} needs ${need.toFixed(1)}s and its clips are ${fixed.length * SEEDANCE_S}s — it will be sped up or run late; give it another photo`,
      );
    }

    const first = shots.length;
    const lineStart = at;
    for (const r of resolved) {
      let seconds = SEEDANCE_S;
      if (!r.seedance) {
        // The last free clip takes what is left, rounded UP, so half-second
        // rounding never leaves the line short.
        const last = weightLeft === r.weight;
        const share = last ? remaining : (remaining * r.weight) / weightLeft;
        seconds = Math.max(MIN_SHOT_S, last ? halfUp(share) : half(share));
        remaining -= seconds;
        weightLeft -= r.weight;
      }
      const sort = shots.length;
      // What the card's place pill reads, and what its progress dashes are
      // grouped by (`lib/feed/tour-segments.ts` reads `poi_name`). Empty when
      // the shot is not of a named place: the card then shows no pill.
      const place = r.label ?? '';
      shots.push({
        photo_id: r.photo.id,
        poi_id: r.photo.poiId,
        poi_name: place,
        // The city page's chip strip groups by this: the line's chapter.
        bucket: line.chapter ?? r.photo.bucket,
        engine: r.seedance ? 'seedance' : 'kenburns',
        move: r.seedance ? null : (r.move ?? null),
        duration_s: seconds,
        prompt: null,
        ai_generated: r.seedance,
        label: place,
        chip_label: place,
        ...(line.chapter === 'signature' && input.profile.film.signature
          ? { bucket_label: input.profile.film.signature }
          : {}),
        label_distance: '',
        sort_order: sort,
        ...(r.callout ? { callout: r.callout } : {}),
      });
      at += seconds;
    }
    segments.push({
      index: segments.length,
      text: line.say,
      words: tokens(line.say).length,
      startClip: first,
      endClip: shots.length - 1,
      startS: lineStart,
      endS: at,
      trimmed: false,
    });
  });

  const seedanceShots = shots.filter((s) => s.engine === 'seedance').length;
  if (seedanceShots > MAX_SEEDANCE_SHOTS) {
    problems.push(
      `${seedanceShots} shots play as Seedance — a film has at most ${MAX_SEEDANCE_SHOTS} (photos with a cached clip count)`,
    );
  }

  // A section a few seconds short of its share holds its pictures a little
  // longer (phase1022.3), half a second at a time and none past `HOLD_MAX_S`:
  // each line's last picture first, which leaves the voice where it is. All of
  // it went on that one picture until phase1437, and one photograph of
  // Woodstock High stood for nine seconds.
  if (problems.length === 0 && lines.every((l) => l.chapter)) {
    const stretch = sectionStretch(
      segments.map((s, i) => ({ chapter: lines[i]?.chapter, seconds: s.endS - s.startS })),
    );
    const held: string[] = [];
    if (stretch.size > 0) {
      for (const [key, seconds] of stretch) {
        const own = segments.filter((_, i) => sectionOf(lines[i]?.chapter ?? '')?.key === key);
        const ends = own.map((seg) => seg.endClip);
        const rest = own.flatMap((seg) =>
          Array.from({ length: seg.endClip - seg.startClip }, (_, k) => seg.startClip + k),
        );
        let left = seconds;
        for (const clips of [ends, rest]) {
          for (let gave = true; gave && left > 0; ) {
            gave = false;
            for (const c of clips) {
              const shot = shots[c];
              if (!shot || left <= 0 || shot.engine === 'seedance') continue;
              if (shot.duration_s + 0.5 > HOLD_MAX_S) continue;
              shot.duration_s += 0.5;
              left -= 0.5;
              gave = true;
            }
          }
        }
        if (left < seconds) held.push(`${key} ${seconds - left}s`);
      }
      // Re-time every line from its clips.
      let t = 0;
      for (const seg of segments) {
        seg.startS = t;
        for (let c = seg.startClip; c <= seg.endClip; c++) t += shots[c]?.duration_s ?? 0;
        seg.endS = t;
      }
      at = t;
      if (held.length > 0) {
        warnings.push(
          `held ${held.join(', ')} longer toward ${Math.round(MIN_SECTION_SHARE * 100)}% of the film`,
        );
      }
    }
  }

  // A section still short of its share is said, not refused: the share was the
  // room its name needed on the card's bar, and the card has drawn none since
  // phase1410. Only for a film written in chapters throughout — an older script
  // has no sections.
  if (problems.length === 0 && lines.every((l) => l.chapter)) {
    warnings.push(
      ...shortSections(
        segments.map((s, i) => ({ chapter: lines[i]?.chapter, seconds: s.endS - s.startS })),
      ),
    );
  }

  const seconds = at - XFADE_S * Math.max(0, shots.length - 1);
  if (problems.length === 0 && (seconds < 60 || seconds > 120)) {
    warnings.push(`the film runs ${Math.round(seconds)}s — the owner asked for one to two minutes`);
  }
  return {
    shots: input.profile.film.cards === 'line' ? oneCardALine(shots, segments) : shots,
    segments,
    problems,
    warnings,
    seconds,
  };
}
