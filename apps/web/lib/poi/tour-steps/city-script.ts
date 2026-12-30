/**
 * `script` step — a city film's lines, written by the pipeline (phase843;
 * rebuilt on highlights in phase849). City films only; runs after `profile`
 * and `tag`.
 *
 * A city film is its script (`city-plan.ts`): spoken lines, each over the
 * photographs it is about. The first pipeline script (Roswell, phase843) had
 * only census figures to say and one photo a line — ten shots of eleven
 * seconds, the town square under three different lines. Owner 2026-12-09:
 * 「城市的内容不够丰富，编排也比较呆板」. So the script is now written from the
 * city's HIGHLIGHTS — the places research found, each with a checked fact and
 * its own photos — as well as its figures, inside the rules the owner set for
 * the eight hand-written films:
 *
 *   - every line is spoken over one to three photos of the place it is about,
 *     a photo plays once, and a place is told under one line only;
 *   - a picture changes about every four seconds, and there is no set number
 *     of lines or places: the length is the limit (phase1300 — a community
 *     film's rule since 2026-12-24, owner: 「内容要丰富 有好的照片可以展示生活的
 *     不要浪费」);
 *   - the film is told in chapters — Overview, Schools, Homes, Commute, Life —
 *     each one block and about 15% of the film, opening on the overview,
 *     in an order no other city's film uses;
 *   - one to two minutes; the city's history is one line unless it is the story;
 *   - not a template: what leads is whatever is true of THIS city only.
 *
 * What it may SAY is the `profile` step's checked facts — the figures and the
 * highlights' facts that stood on their pages — and what the photos' own
 * descriptions show. A figure in a line or a callout that is not among them
 * is refused (`unknownFigures`), and a second call that cannot search reads
 * the lines against the facts and names anything unsupported.
 *
 * The photos offered are the city's usable ones (`readCityPhotoPool`). On
 * success the film is kept on its run as a draft (phase1308,
 * `lib/cities/film-draft.ts`) and `plan` cuts it like any city film; the
 * city's row takes it — and its fundamentals, when they are wanting or were
 * asked for — when a cut is asked for, after a person's pass. Until then
 * `script` stored the whole profile on the city before anybody had looked.
 */
import { spawnSync } from 'node:child_process';
import { resolve } from 'node:path';
import { askJson, askLong } from '@/lib/cities/ask';
import { chapterProblems, sectionOf, sectionOrder, sectionStretch } from '@/lib/cities/chapters';
import { cityFilmFacts } from '@/lib/cities/facts';
import {
  type CityFilm,
  type FilmPhoto,
  buildCityFilm,
  lineSeconds,
  onlyMadeSeedance,
} from '@/lib/cities/film';
import { filmScriptSchema } from '@/lib/cities/film-draft';
import { type CityHighlight, KIND_CHAPTER, highlightsOf } from '@/lib/cities/highlights';
import { type PoolPhoto, type SceneMap, readCityPhotoPool } from '@/lib/cities/photo-pool';
import { readFactsOf } from '@/lib/communities/facts-store';
import { stamp } from '@/lib/content/stamps';
import { RESEARCH_CODEX_MODEL } from '@/lib/insights/codex';
import {
  CITY_FILM_CHAPTERS,
  cityFilmCalloutSchema,
  cityProfileSchema,
} from '@/lib/zod/city-profile';
import { factHost } from '@percho/shared/community-profile';
import { POI_PHOTO_BUCKET } from '../entity-scope';
import { faults, fromAbove, openingOrder, viewWords } from '../photo-view';
import { refuseStamped, stampedOf } from '../stamped-photos';
import { type OwnFact, ownId } from '../tour-orchestrator/own-facts';
import { CATCH_LINES, PLACE_PICTURES, TOLD_STILL_AIM_S } from '../tour-orchestrator/told-script';
import { VISION_MODEL } from '../vision-tagger';
import { otherCitiesFilms, readScript, storeScript } from './city-draft';
import { cityFundamentalsSchema } from './city-profile';
import { renderPython } from './fingerprint';
import { type RunRow, type TourDb, saveStep } from './shared';
import { readViews } from './views';

/** Photos of one place shown to the writer; of the city's general views. */
const PHOTOS_PER_PLACE = 5;
const PHOTOS_OF_THE_CITY = 14;
/**
 * ONE draft (phase899 — owner: 「只跑一次！」): a draft that breaks a rule
 * stops the step with its problems for the owner to see; only a call that
 * itself fails (no answer, an HTTP error) is asked once more.
 */
const ATTEMPTS = 2;
/** The orders the four sections after the Overview can be told in. */
const SECTION_ORDERS = 24;

/**
 * The orders a new film is not told in (owner 2026-12-06: 「叙事顺序不要同质化」):
 * those other films use; and once all twenty-four are used, those used more
 * than the rarest is (phase1301 — asked for none, twelve films in one evening
 * all ended on Life and five were the same order). PURE.
 */
export function ordersToAvoid(orders: readonly string[]): string[] {
  const count = new Map<string, number>();
  for (const order of orders) count.set(order, (count.get(order) ?? 0) + 1);
  if (count.size < SECTION_ORDERS) return [...count.keys()];
  const rarest = Math.min(...count.values());
  return [...count].flatMap(([order, n]) => (n > rarest ? [order] : []));
}
/**
 * Fewer photos than this cannot make a film of five sections at all. Eight since
 * phase1485, twelve before: Pendergrass has ten and Bethlehem eleven, one of
 * nearly every place they have, and both are to be filmed (owner 2026-12-26 on
 * the fourteen small towns: 「都做」; on Lithonia: 「不跳过 有啥拍啥」).
 */
const MIN_POOL = 8;
/** The longest a photo may stay up. Roswell's first highlight script held them 6–8 s. */
const MAX_SHOT_S = 5.5;
/** Planned length: the assembly adds about 2.5 s, and a film ends under two minutes. */
const MAX_FILM_S = 116;
/** Words a film of `MAX_FILM_S` holds at the narrator's measured ~2.2 a second, the end card aside. */
const FILM_WORDS = 220;
/**
 * The most words a line is asked for (phase1022). Asked for "16 to 24" over
 * "10 to 11 lines", Hoschton's draft came to 250 words and Dacula's to 258 —
 * 122 s and 124 s: the ranges allowed 264 while the budget said 220.
 */
const LINE_WORDS = 21;

export interface DraftLine {
  say?: string;
  chapter?: string;
  /** A directed script's line: the direction's beat it tells, from 1 (phase861). */
  beat?: number;
  /**
   * The city's Facts the line tells: by the ids the prompt gave them
   * (`livingBlock`) as a writer returns it, as stored (`storedLine`) when a
   * line already in a film is carried through `cards` or `section`.
   */
  facts?: Array<string | { fact: string; source?: string }>;
  shots?: Array<{
    photo?: string;
    weight?: number;
    seedance?: boolean;
    callout?: Record<string, unknown>;
  }>;
}

/** Every run of digits in a text, thousands separators closed up. PURE. */
export function figuresIn(text: string): string[] {
  return (text.replace(/(\d),(?=\d{3})/g, '$1').match(/\d+(?:\.\d+)?/g) ?? []).filter(
    (n) => n.length >= 2,
  );
}

/**
 * Figures a script states that the facts do not hold — in a line or on a
 * callout. A film may round ("six hundred thousand") in words; a number it
 * prints or says in digits has to be one the profile carries. PURE.
 */
export function unknownFigures(lines: readonly DraftLine[], facts: unknown): string[] {
  const known = new Set(figuresIn(JSON.stringify(facts)));
  const out: string[] = [];
  lines.forEach((line, i) => {
    const stated = [
      ...figuresIn(line.say ?? ''),
      ...(line.shots ?? []).flatMap((s) => figuresIn(JSON.stringify(s.callout ?? {}))),
    ];
    for (const n of new Set(stated)) {
      if (!known.has(n)) out.push(`line ${i + 1} states ${n}, which is not in the facts`);
    }
  });
  return out;
}

/**
 * The tagger's mark from which a photograph is a good picture. Greater
 * Atlanta's second board had seven under it — a motorway through a wire
 * fence, a skyline in haze from a car — each chosen by its description alone
 * while its place held better.
 */
export const STRONG = 0.8;

/**
 * A place's good pictures; its one best when it has none, so that a place a
 * line must show is not lost. PURE.
 */
export function strongOf(own: readonly PoolPhoto[]): PoolPhoto[] {
  const strong = own.filter((p) => p.score >= STRONG);
  if (strong.length > 0) return strong;
  const best = [...own].sort((a, b) => b.score - a.score)[0];
  return best ? [best] : [];
}

/** A place the writer may put a line over, with the photos it is offered. */
export interface ScriptPlace {
  key: string;
  poiId: string;
  name: string;
  /** The chapter its kind is told in; null for a place research did not name. */
  chapter: string | null;
  /** Its checked fact. Null: show it, and say only what the photos show. */
  fact: string | null;
  /** The city's general views: any line may draw on them. */
  general: boolean;
  /** The pipeline's own place — general views, a neighbourhood's footage — not one research named. */
  made: boolean;
  /** Its tour bucket: 'schools' for a school (phase862). */
  bucket?: string;
  /** Whether research marked it to carry the film (phase896). */
  priority?: 'hero' | 'supporting' | 'context';
  photos: PoolPhoto[];
}

/**
 * The places a script may use, from the city's usable photos: every highlight
 * with one (phase1300 — Dawsonville's Pool Room, which its research put first,
 * has a single good photo and was kept from the writer for want of three), and
 * the pipeline's own places (a filmed community's footage, the city's general
 * views); nothing else. Its good pictures only (`strongOf`), best first. PURE.
 */
/**
 * Photos of one scene a script is offered: its best one (phase948 — owner on
 * Lawrenceville v2's courthouse by day and by night from the same spot:
 * 「第三第四基本就是一个照片？」; phase859 offered two).
 */
const PER_SCENE = 1;

/**
 * A place's photos as the writer is offered them: best first, at most
 * `PER_SCENE` of any one scene, so the choice is between different pictures.
 *
 * The best of a scene is the best of those GIVEN (phase1485). It was the scene's
 * first alone, and where that one had been left out before this (a weak score, a
 * pool under a home's price) the whole scene went with it: Hampton High School's
 * one offered photo was second in its scene, so the school was listed with no
 * photo, last of the places, and the writer took its input for cut off. PURE.
 */
export function offeredPhotos(own: readonly PoolPhoto[], max: number): PoolPhoto[] {
  // The owner's own choosing rules come before the score (phase1403): outside
  // before a room, light before dark, a frame no lens has bent. An order only:
  // a place that is all rooms is still offered its rooms.
  const order = (a: PoolPhoto, b: PoolPhoto) =>
    faults(a.view) - faults(b.view) || b.score - a.score;
  const ofScene = new Map<string, number>();
  return [...own]
    .sort((a, b) => (a.sceneRank ?? 1) - (b.sceneRank ?? 1) || order(a, b))
    .filter((p) => {
      const scene = p.scene ?? p.id;
      const n = (ofScene.get(scene) ?? 0) + 1;
      ofScene.set(scene, n);
      return n <= PER_SCENE;
    })
    .slice(0, max)
    .sort(order);
}

/**
 * A neighbourhood's photo that shows its homes (phase1022) — not its pool,
 * clubhouse, pavilion or entrance sign, which is what a listing's gallery
 * mostly holds: Hoschton's and Dacula's Homes cards ("$386,300 median home
 * value") sat over a clubhouse car park, a pool cabana and a monument sign.
 * PURE.
 */
export function showsHomes(description: string): boolean {
  return (
    /\b(homes?|houses?|townhomes?|townhouses?|residential|neighbou?rhood|subdivision|rooftops?|cul-de-sac)\b/i.test(
      description,
    ) &&
    !/^\W*(aerial view of |a view of |view of )?(a |an |the )?([\w'’-]+ ){0,4}(pools?|clubhouse|pavilion|cabana|playground|tennis|pickleball|parking|gate|gatehouse|fitness)\b/i.test(
      description,
    )
  );
}

/**
 * A neighbourhood's photos as a Homes line is offered them: those that show
 * homes and no pool or clubhouse, when one does (two until phase1300: a price
 * played over Rainhill's pool beside its one house); else all of them. PURE.
 */
export function homesFirst(own: readonly PoolPhoto[]): PoolPhoto[] {
  const homes = own.filter((p) => showsHomes(p.description));
  const without = homes.filter((p) => !AMENITY.test(p.description));
  return without.length > 0 ? without : homes.length > 0 ? homes : [...own];
}

/**
 * A neighbourhood's wide photo that shows the town and no homes (phase1300):
 * Dawsonville's only view of its own centre — the water tower, the courthouse
 * — came with a townhome listing, and was kept from the writer as no picture
 * of homes. It is a view of the city. PURE.
 */
export function showsTheTown(p: Pick<PoolPhoto, 'description' | 'placeType'>): boolean {
  return (
    p.placeType === 'community_amenity' &&
    isWideView(p.description) &&
    !showsHomes(p.description) &&
    /\b(town|downtown|city|main street|commercial buildings?)\b/i.test(p.description)
  );
}

/**
 * A photo filed under one school whose description names another level
 * (phase1300): "Front entrance and facade of Dawson County Middle School" is
 * Google's for the Junior High. PURE.
 */
export function anotherSchool(p: Pick<PoolPhoto, 'description' | 'bucket' | 'place'>): boolean {
  if (p.bucket !== 'schools') return false;
  const own = schoolLevel(p.place);
  const shown = schoolLevel(p.description);
  return own !== null && shown !== null && own !== shown;
}

/** No film of living somewhere shows a grave or a ward (phase1301: Snellville's did both). */
const GRIM =
  /\b(cemeter(y|ies)|graveyard|graves?|gravestones?|headstones?|tombs?|tombstones?|mausoleums?|hospital (bed|room)|(patient|emergency|treatment|medical) (bed|room)|exam(ination)? room)\b/i;

export function scriptPlaces(
  pool: readonly PoolPhoto[],
  highlights: readonly CityHighlight[],
  cityName: string,
  /** Places the `shots` step found for the direction's wanted pictures (phase859). */
  found: ReadonlySet<string> = new Set(),
): ScriptPlace[] {
  const byPlace = new Map<string, PoolPhoto[]>();
  const views = pool.find((p) => p.placeType === 'city_view' && p.place === cityName);
  for (const photo of pool) {
    if (!photo.usable || anotherSchool(photo)) continue;
    if (GRIM.test(photo.description) || GRIM.test(photo.place)) continue;
    const p: PoolPhoto =
      views && showsTheTown(photo)
        ? { ...photo, poiId: views.poiId, place: cityName, placeType: 'city_view', sceneRank: 1 }
        : photo;
    byPlace.set(p.poiId, [...(byPlace.get(p.poiId) ?? []), p]);
  }
  const places: ScriptPlace[] = [];
  for (const [poiId, own] of byPlace) {
    const first = own[0] as PoolPhoto;
    const highlight = highlights.find((h) => h.place_id && h.place_id === first.placeId);
    const general = first.placeType === 'city_view' && first.place === cityName;
    // A place this run's research did not name is the film's only when the
    // pipeline made it — the city's general views, a neighbourhood's footage.
    // What an earlier research linked (a restaurant, a brewery) stays out.
    const made = first.placeType === 'city_view' || first.placeType === 'community_amenity';
    if (!highlight && !made && !found.has(poiId)) continue;
    if (general && !own.some((p) => isWideView(p.description))) continue;
    places.push({
      key: '',
      poiId,
      name: first.place,
      chapter: highlight
        ? KIND_CHAPTER[highlight.kind]
        : first.placeType === 'community_amenity'
          ? 'homes'
          : null,
      // A place the owner's approved direction chose carries the direction's
      // fact (phase856); a researched one its fact when research cited a page
      // and a quote for it (phase875 — research's citations are not re-read).
      fact:
        highlight?.verified || highlight?.story_id || (highlight?.url && highlight?.quote)
          ? (highlight?.fact ?? null)
          : null,
      general,
      made: !highlight,
      bucket: first.bucket,
      ...(highlight?.film_priority ? { priority: highlight.film_priority } : {}),
      // The city's general views are offered only wide (phase901): a quiet
      // street or an office front says nothing a line names, and Johns
      // Creek's drafts kept reaching for them.
      photos: general
        ? offeredPhotos(
            own.filter((p) => isWideView(p.description)),
            PHOTOS_OF_THE_CITY,
          )
        : offeredPhotos(
            strongOf(first.placeType === 'community_amenity' ? homesFirst(own) : own),
            PHOTOS_PER_PLACE,
          ),
    });
  }
  // Highlights with a fact first: they are what the film is made of.
  places.sort(
    (a, b) =>
      Number(b.fact !== null) - Number(a.fact !== null) ||
      Number(b.chapter !== null) - Number(a.chapter !== null) ||
      b.photos.length - a.photos.length,
  );
  return places.map((p, i) => ({ ...p, key: `P${i + 1}` }));
}

/**
 * What a draft gets wrong about its photos and its shape, one line per
 * problem. PURE.
 *
 *   a photo not offered, or used twice;
 *   a line over more than two places, or a place under two lines — Roswell's
 *     town square carried a ranking, a home value and a drive time;
 *   a callout that is words, not a figure.
 */
export function shapeProblems(
  lines: readonly DraftLine[],
  places: readonly ScriptPlace[],
  short: (id: string) => string,
  /**
   * A script that follows an approved direction (phase861): the direction
   * decides which places a line is over. A line may then hold up to three of
   * them (Old Mill Park, its covered bridge and its machine shop are one
   * beat), and a place may come back when `mayRepeat` says the direction
   * put it there — Roswell High under both Schools beats, the Town Square
   * under a Commute beat and a Life beat.
   */
  directed?: { mayRepeat: (poiId: string, lineA: number, lineB: number) => boolean },
): string[] {
  const maxPlaces = directed ? 3 : 2;
  const placeOf = new Map<string, ScriptPlace>();
  for (const place of places) for (const p of place.photos) placeOf.set(short(p.id), place);
  const problems: string[] = [];
  const used = new Set<string>();
  const lineOf = new Map<string, number>();
  lines.forEach((line, i) => {
    const n = i + 1;
    const shots = line.shots ?? [];
    const here = new Set<ScriptPlace>();
    for (const shot of shots) {
      const place = placeOf.get(shot.photo ?? '');
      if (!place) {
        problems.push(`line ${n}: photo ${shot.photo} is not in PLACES`);
        continue;
      }
      if (used.has(shot.photo as string)) {
        problems.push(`line ${n}: photo ${shot.photo} is used twice`);
      }
      used.add(shot.photo as string);
      here.add(place);
    }
    // A callout is a FIGURE over its shot ("#3", "$567,100", "1839"), not a
    // caption: "Bike trails" and "Red Line" came back as callouts once.
    for (const shot of shots) {
      const big = shot.callout?.big;
      if (typeof big === 'string' && !/\d/.test(big)) {
        problems.push(
          `line ${n}: the callout "${big}" is not a figure — a callout prints a number from the facts, or the shot has none`,
        );
      }
    }
    if (here.size > maxPlaces) {
      problems.push(
        `line ${n} is spoken over ${here.size} places — a line is about one place, ${maxPlaces === 2 ? 'two' : 'three'} at most`,
      );
    }
    for (const place of here) {
      if (place.general) continue;
      const before = lineOf.get(place.poiId);
      if (before !== undefined && before !== n && !directed?.mayRepeat(place.poiId, before, n)) {
        problems.push(
          `${place.name} (${place.key}) is under line ${before} and line ${n} — a place is told once; put line ${n} over another place`,
        );
      } else {
        lineOf.set(place.poiId, n);
      }
    }
  });
  return problems;
}

const NAME_FILLER = new Set(
  `the of and at park school high middle elementary center centre city historic district national
  area street road trail river town square hall old museum memorial library hospital home house
  college station club community`.split(/\s+/),
);

/**
 * Lines that do not say where they are. A chapter can be jumped to cold, so
 * the film's first line names the city, and a line over a highlight names
 * it — "this Greek Revival mansion" opened Roswell's film over Bulloch Hall
 * without the hall's name or the city's. A place whose name is all common
 * words ("Town Square") is not checked. PURE.
 */
export function unnamedPlaces(
  lines: readonly DraftLine[],
  places: readonly ScriptPlace[],
  short: (id: string) => string,
  cityName: string,
  /** Lines whose place was named by the line before, of the same beat (phase861). */
  named: ReadonlySet<number> = new Set(),
): string[] {
  const placeOf = new Map<string, ScriptPlace>();
  for (const place of places) for (const p of place.photos) placeOf.set(short(p.id), place);
  const words = (text: string) =>
    text
      .toLowerCase()
      .replace(/['’]s\b/g, '')
      .split(/[^a-z0-9]+/)
      .filter((w) => w.length > 2);
  const city = words(cityName);
  const problems: string[] = [];
  lines.forEach((line, i) => {
    const said = new Set(words(line.say ?? ''));
    if (i === 0 && !city.every((w) => said.has(w))) {
      problems.push(`line 1 opens the film without saying "${cityName}" — name the city`);
    }
    if (named.has(i)) return;
    const here = new Set((line.shots ?? []).flatMap((s) => placeOf.get(s.photo ?? '') ?? []));
    for (const place of here) {
      // The pipeline's own places are shown under any line; a highlight is told.
      if (place.general || place.chapter === null || place.made) continue;
      const distinctive = words(place.name).filter((w) => !NAME_FILLER.has(w) && !city.includes(w));
      if (distinctive.length > 0 && !distinctive.some((w) => said.has(w))) {
        problems.push(
          `line ${i + 1} is spoken over ${place.name} without naming it — say its name, so the line stands on its own`,
        );
      }
    }
  });
  return problems;
}

/** Where the repository's root is, from this file. */
const REPO_ROOT = resolve(__dirname, '../../../../..');

/** The fewest pixels a 9:16 frame may take from a photo the film opens on. */
const OPENING_MIN_PX = 1080;

/** A photo whose description shows a place from above or across the whole of it. PURE. */
export function isWideView(description: string): boolean {
  return /\b(aerial|drone|bird['’]?s[- ]eye|overhead|panoram\w*|skyline|from above)\b/i.test(
    description,
  );
}

/**
 * A photo seen from above, by its view where it has been read (phase1403):
 * the word list took an indoor court ("an overhead view of people playing")
 * and a mural beside a patio ("overhead hanging umbrellas") for views of a
 * city. PURE.
 */
export function seenWide(p: Pick<PoolPhoto, 'description' | 'view'>): boolean {
  return p.view ? fromAbove(p.view) && !p.view.warped : isWideView(p.description);
}

/** How many pixels across a 9:16 frame cut from a photo keeps. PURE. */
function frameWidth(p: { width: number | null; height: number | null }): number {
  return Math.round(Math.min(p.width ?? 0, ((p.height ?? 0) * 9) / 16));
}

/**
 * The wide photos that show the CITY (phase1022): its own general views, and
 * any place's wide view whose description names the city or its centre —
 * best first (the city's own, then the largest in the frame). Hoschton's
 * first cut opened on a sports complex's metal building because that was the
 * only wide view sharp enough for `openingPhotos`; the owner replaced it by
 * hand with "Aerial view of Hoschton city center", filed under a
 * neighbourhood. A school's aerial is its school's. PURE.
 */
export function cityViews(
  places: readonly ScriptPlace[],
  cityName: string,
  blanked: ReadonlySet<string> = new Set(),
): PoolPhoto[] {
  const city = cityName.replace(/[^A-Za-z0-9 ]/g, '.');
  // The city as the picture's subject — "Aerial view of Hoschton city center",
  // "…over downtown Canton" — not where something else is: Flowery Branch's
  // first board opened on "…the Sterling on the Lake residential community
  // in Flowery Branch, GA" (phase1022.1).
  const names = new RegExp(
    `\\b(of|over|above|across) (the )?((city of|downtown|historic) )*${city}(?=$|[,.]|['’]s| (city|town) cent| downtown| skyline| showing| with| featuring| from| at | and )|\\b(downtown|city cent(er|re)|town cent(er|re)|main street|skyline)\\b`,
    'i',
  );
  return places
    .filter((place) => place.bucket !== 'schools' && place.chapter !== 'schools')
    .flatMap((place) =>
      place.photos
        .filter(
          (p) =>
            seenWide(p) &&
            !blanked.has(p.id) &&
            (place.general || (names.test(p.description) && !showsHomes(p.description))),
        )
        .map((p) => ({ p, general: place.general })),
    )
    .sort(
      (a, b) =>
        Number(b.general) - Number(a.general) ||
        frameWidth(b.p) - frameWidth(a.p) ||
        b.p.score - a.p.score,
    )
    .map((x) => x.p);
}

/**
 * Whether a film may open on a place (phase1301): not on a neighbourhood, a
 * school or a hospital — Monroe opened on an apartment complex and its pool,
 * Snellville on a medical center and a ward. PURE.
 */
export function opensAFilm(
  place: Pick<ScriptPlace, 'chapter' | 'bucket' | 'name' | 'photos'>,
): boolean {
  return (
    !place.photos.some((ph) => /\b(apartments?|condominiums?)\b/i.test(ph.description)) &&
    place.chapter !== 'homes' &&
    place.chapter !== 'schools' &&
    place.bucket !== 'schools' &&
    !/\b(hospital|medical|clinic|health)\b/i.test(place.name)
  );
}

/**
 * The photograph a film opens on, chosen by the views (phase1403): of the
 * places a film may open on, the landscape photograph `openingOrder` puts
 * first — a place research marked to carry the film, then the score, where
 * two are alike. `weak` when even that one was read as no opening: the city
 * has no photograph to open on, and its film says so in its notes. Null when
 * none has been read. PURE.
 */
export function openingByView(
  places: readonly ScriptPlace[],
  blanked: ReadonlySet<string> = new Set(),
): { photo: PoolPhoto; place: ScriptPlace; weak: boolean } | null {
  const best = places
    .filter(opensAFilm)
    .flatMap((place) =>
      place.photos.flatMap((photo) =>
        photo.view && (photo.width ?? 0) > (photo.height ?? 0) && !blanked.has(photo.id)
          ? [
              {
                photo,
                place,
                view: photo.view,
                tie: Number(place.general || place.priority === 'hero') + photo.score / 10,
              },
            ]
          : [],
      ),
    )
    .sort(openingOrder)[0];
  return best ? { photo: best.photo, place: best.place, weak: best.view.opens === 'weak' } : null;
}

/** A closing shot may be softer than the opening: it is on screen as the film ends. */
const CLOSING_MIN_PX = 720;

/**
 * A Schools or Homes line shows only its own kind (phase862/863), so a film
 * that ends on one ends on that place's own wide view, never the city's.
 */
const ownKindOnly = (line: { chapter?: string } | undefined) =>
  line?.chapter === 'schools' || line?.chapter === 'homes';

/**
 * The photos fit to open a film on: a wide view, sharp in a 9:16 frame, with
 * no blank band (`blanked`, phase868 — Milton's v2 opened on a white sky). PURE.
 */
export function openingPhotos(
  places: readonly ScriptPlace[],
  blanked: ReadonlySet<string> = new Set(),
  minPx = OPENING_MIN_PX,
): PoolPhoto[] {
  return places.flatMap((place) =>
    place.photos.filter((p) => seenWide(p) && frameWidth(p) >= minPx && !blanked.has(p.id)),
  );
}

/**
 * What is wrong with the film's last picture (phase868): Milton's v1 and v2
 * both ended on a path through the woods. The last shot is a wide view too —
 * of the city's own views or of a place the last line is over, never the
 * opening's photo — when there is one to end on. PURE.
 */
export function closingProblems(
  lines: readonly DraftLine[],
  places: readonly ScriptPlace[],
  short: (id: string) => string,
  blanked: ReadonlySet<string> = new Set(),
): string[] {
  const lastLine = lines[lines.length - 1];
  const last = lastLine?.shots?.[lastLine.shots.length - 1];
  if (!lastLine || !last?.photo || lines.length < 2) return [];
  const opening = lines[0]?.shots?.[0]?.photo;
  const own = new Set(
    (lastLine.shots ?? []).flatMap(
      (s) => places.find((pl) => pl.photos.some((p) => short(p.id) === s.photo))?.poiId ?? [],
    ),
  );
  const fit = openingPhotos(
    places.filter((pl) => (pl.general && !ownKindOnly(lastLine)) || own.has(pl.poiId)),
    blanked,
    CLOSING_MIN_PX,
  ).filter((p) => short(p.id) !== opening);
  if (fit.length === 0 || fit.some((p) => short(p.id) === last.photo)) return [];
  return [
    `the film ends on ${last.photo}, not a wide view — end the last line on one of ${fit
      .map((p) => short(p.id))
      .join(', ')}`,
  ];
}

/**
 * The film's first and last pictures put right in code (phase896), before any
 * rule is checked: the writer chooses lines and photos, and where a line
 * already holds a fitting wide view — or its place has one no line uses — the
 * opening and the closing shot become it. What cannot be put right this way
 * is left for `openingProblems` / `closingProblems` to name. PURE.
 */
export function settleEnds(
  lines: readonly DraftLine[],
  places: readonly ScriptPlace[],
  short: (id: string) => string,
  blanked: ReadonlySet<string> = new Set(),
  /**
   * The city's name (phase1022): the film then opens on a view of the CITY
   * when there is one (`cityViews`) — whichever line 1's own place is — and
   * may close on one.
   */
  cityName?: string,
  /**
   * The photograph the views chose to open on (`openingByView`): the film's
   * first shot is it, wherever the writer put it — a line that holds it
   * gives it up for line 1's own first.
   */
  opening?: PoolPhoto,
): DraftLine[] {
  const ofCity = cityName ? cityViews(places, cityName, blanked) : [];
  const out = lines.map((l) => ({ ...l, shots: (l.shots ?? []).map((sh) => ({ ...sh })) }));
  const head = out[0]?.shots[0];
  if (opening && head && head.photo !== short(opening.id)) {
    const first = out[0] as (typeof out)[number];
    const held = first.shots.findIndex((sh) => sh.photo === short(opening.id));
    if (held > 0) {
      // In line 1 already: it moves up.
      first.shots.unshift(...first.shots.splice(held, 1));
    } else {
      // In another line, or in none: the two change places, or it comes in.
      const holder = out.flatMap((l) => l.shots).find((sh) => sh.photo === short(opening.id));
      const was = head.photo;
      head.photo = short(opening.id);
      if (holder) holder.photo = was;
    }
  }
  const used = () => new Set(out.flatMap((l) => l.shots.map((sh) => sh.photo)));
  const placeOf = (photo: string | undefined) =>
    places.find((pl) => pl.photos.some((p) => short(p.id) === photo));
  const settle = (
    line: DraftLine & { shots: NonNullable<DraftLine['shots']> },
    at: 'first' | 'last',
    fit: readonly PoolPhoto[],
    /** Take any free fitting photo, not only one of the line's own place. */
    anyFree = at === 'last',
  ) => {
    const ids = new Set(fit.map((p) => short(p.id)));
    const i = at === 'first' ? 0 : line.shots.length - 1;
    if (line.shots.length === 0 || ids.has(line.shots[i]?.photo ?? '')) return;
    const held = line.shots.findIndex((sh) => ids.has(sh.photo ?? ''));
    if (held >= 0) {
      const [shot] = line.shots.splice(held, 1);
      if (shot) at === 'first' ? line.shots.unshift(shot) : line.shots.push(shot);
      return;
    }
    // Its own place's wide view first; else any that fits (phase901: the
    // closing may be the city's general view, as `closingProblems` allows).
    const place = placeOf(line.shots[i]?.photo);
    const free = fit.filter((p) => !used().has(short(p.id)));
    const spare =
      free.find((p) => place?.photos.some((q) => q.id === p.id)) ?? (anyFree ? free[0] : undefined);
    const target = line.shots[i];
    if (spare && target) target.photo = short(spare.id);
  };
  const first = out[0];
  if (first) {
    if (opening) {
      // Chosen: nothing to settle.
    } else if (ofCity.length > 0) settle(first, 'first', ofCity, true);
    else settle(first, 'first', openingPhotos(places, blanked));
    const firstShot = first.shots[0];
    if (firstShot) firstShot.seedance = false;
  }
  const last = out[out.length - 1];
  if (last && out.length > 1) {
    const own = new Set(last.shots.flatMap((sh) => placeOf(sh.photo)?.poiId ?? []));
    const opened = first?.shots[0]?.photo;
    const fit = openingPhotos(
      places.filter((pl) => (pl.general && !ownKindOnly(last)) || own.has(pl.poiId)),
      blanked,
      CLOSING_MIN_PX,
    );
    settle(
      last,
      'last',
      [...fit, ...(ownKindOnly(last) ? [] : ofCity.filter((p) => !fit.includes(p)))].filter(
        (p) => short(p.id) !== opened,
      ),
    );
  }
  return out;
}

/**
 * What is wrong with the film's first picture (phase867). Milton's first cut
 * opened on a blurred boardwalk trail, moved by Seedance, under a line about
 * City Hall — the prompt had asked for Seedance on the opening. Owner: 「开头要
 * 对应地方 并且格局要有」. So the opening shot is the place line 1 names (or
 * the city's own views), a wide view of it — from the air or across the whole
 * of it — sharp in the frame, and a photo, not a generated clip. When no
 * photo is wide and sharp enough, only the place and the clip are held. PURE.
 */
export function openingProblems(
  lines: readonly DraftLine[],
  places: readonly ScriptPlace[],
  short: (id: string) => string,
  cityName: string,
  blanked: ReadonlySet<string> = new Set(),
): string[] {
  const first = lines[0]?.shots?.[0];
  if (!first?.photo) return [];
  const place = places.find((pl) => pl.photos.some((p) => short(p.id) === first.photo));
  const photo = place?.photos.find((p) => short(p.id) === first.photo);
  if (!place || !photo) return [];
  const words = (text: string) =>
    text
      .toLowerCase()
      .replace(/['’]s\b/g, '')
      .split(/[^a-z0-9]+/)
      .filter((w) => w.length > 2);
  const city = words(cityName);
  const said = new Set(words(lines[0]?.say ?? ''));
  const own = words(place.name).filter((w) => !city.includes(w));
  const problems: string[] = [];
  if (first.seedance) {
    problems.push(
      `the opening shot ${first.photo} is marked seedance — the film opens on a photo of its place; Seedance may go on a later shot of water, trees or sky`,
    );
  }
  if (!place.general && own.length > 0 && !own.every((w) => said.has(w))) {
    problems.push(
      `the film opens on ${place.name}, which line 1 does not name — open on the place line 1 is about`,
    );
  }
  const fit = openingPhotos(places, blanked);
  if (fit.length > 0 && !fit.some((p) => p.id === photo.id)) {
    problems.push(
      `the opening shot ${first.photo} ("${photo.description.slice(0, 80)}") is not a wide, sharp view — open on one of ${fit
        .map((p) => short(p.id))
        .join(', ')}, and have line 1 name its place`,
    );
  }
  return problems;
}

/**
 * What a line's general photos of the city get wrong (phase872). A photo filed
 * under the city itself — no place of its own — says nothing unless it shows
 * what its line names or is a wide view of the city: Roswell's opening played
 * a trail's zero-mile marker and a church labyrinth after its river, and its
 * Historic District line a shopping centre's clock tower (owner: 「看不出来没有
 * 信息量」). So such a photo is a wide view, or its description holds one of
 * the names its line says — a capitalised word past a sentence's first, the
 * city's and state's own names aside. PURE.
 */
export function cityViewProblems(
  lines: readonly DraftLine[],
  places: readonly ScriptPlace[],
  short: (id: string) => string,
  cityName: string,
): string[] {
  const general = new Map<string, PoolPhoto>();
  for (const place of places) {
    if (place.general) for (const p of place.photos) general.set(short(p.id), p);
  }
  const city = new Set(cityName.toLowerCase().split(/\s+/));
  // "Roswell, Georgia": the state after the city's name is no place either.
  const withState = new RegExp(`\\b${cityName},\\s+[A-Z][a-z]+`, 'g');
  const problems: string[] = [];
  lines.forEach((line, i) => {
    const names = new Set(
      (line.say ?? '')
        .replace(withState, cityName)
        .split(/(?<=[.!?])\s+/)
        .flatMap((sentence) => sentence.split(/[^A-Za-z0-9'’-]+/).slice(1))
        .filter((w) => /^[A-Z][a-z]/.test(w))
        .map((w) => w.toLowerCase().replace(/['’]s$/, ''))
        .filter((w) => !city.has(w)),
    );
    for (const shot of line.shots ?? []) {
      const photo = general.get(shot.photo ?? '');
      if (!photo || isWideView(photo.description)) continue;
      const said = photo.description
        .replace(withState, cityName)
        .toLowerCase()
        .split(/[^a-z0-9]+/);
      if (said.some((w) => names.has(w))) continue;
      problems.push(
        `line ${i + 1} plays ${shot.photo} ("${photo.description.slice(0, 80)}"), a general photo of ${cityName} that shows nothing line ${i + 1} names — use a photo of a place the line names, or a wide view of the city`,
      );
    }
  });
  return problems;
}

const NAME_STOP = new Set(
  `the of and at park school high middle elementary center centre city historic district hall
  square`.split(/\s+/),
);

/**
 * What a line's pictures get wrong about its places (phase862), one line per
 * problem. PURE.
 *
 *   A callout that names a place sits on that place's own photo — Roswell's
 *   third cut put Mountain Park Elementary's "Top 2%" over Crabapple Middle,
 *   and Crabapple's over the Crabapple Center shopping sign. A place with no
 *   photo of its own gets no callout.
 *   A Schools line plays schools' photos only.
 */
/** The words of a place's name that tell it from others: the city's own name and filler left out. PURE. */
function tellingWords(name: string, cityName: string): string[] {
  const city = cityName.toLowerCase().split(/\s+/);
  return name
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((w) => w.length > 2 && !NAME_STOP.has(w) && !city.includes(w));
}

/**
 * Where a line says a place, in characters; -1 where it does not. Its whole
 * name, or that without its last word ("School", or the "Community" a filmed
 * one is stored with); else every word that tells it from others —
 * or, with `part`, any one of them ("the stadium"). "Bethlehem Elementary
 * School" has no such word, being the city's name and filler, and read as not
 * said at all (phase1492). PURE.
 */
function saidAt(say: string, name: string, cityName: string, part = false): number {
  const plain = (s: string) => s.toLowerCase().replace(/[‘’]/g, "'");
  const text = plain(say);
  const whole = plain(name);
  for (const form of [whole, whole.replace(/ (school|community)$/, '')]) {
    const at = text.indexOf(form);
    if (at >= 0) return at;
  }
  const words = tellingWords(name, cityName);
  const at = words.map((w) => text.search(new RegExp(`\\b${w}\\b`))).filter((i) => i >= 0);
  return at.length > 0 && (part || at.length === words.length) ? Math.min(...at) : -1;
}

/** Which place a text names. PURE. */
function placeNamer(
  places: readonly ScriptPlace[],
  photoless: readonly string[],
  cityName: string,
) {
  const words = (name: string) => tellingWords(name, cityName);
  const named = (label: string) => {
    const said = new Set(label.toLowerCase().split(/[^a-z0-9]+/));
    const hit = (name: string) => {
      const w = words(name);
      return w.length > 0 && w.every((x) => said.has(x));
    };
    const place = places.find((p) => !p.general && hit(p.name));
    if (place) return { name: place.name, place };
    const none = photoless.find(hit);
    return none ? { name: none, place: null } : null;
  };
  return { words, named };
}

/**
 * Each line's photos in the order its words name their places (phase909 —
 * owner: 「旁白要非常贴合画面」): the place said first is on screen first. A
 * photo of a place the line does not name (the city's view, a second photo
 * of the same scene) keeps its place after those that are named. PURE.
 */
export function orderBySaying(
  lines: readonly DraftLine[],
  places: readonly ScriptPlace[],
  short: (id: string) => string,
  cityName: string,
): DraftLine[] {
  const placeOf = new Map<string, ScriptPlace>();
  for (const place of places) for (const p of place.photos) placeOf.set(short(p.id), place);
  return lines.map((line) => {
    const at = (shot: { photo?: string }) => {
      const place = placeOf.get(shot.photo ?? '');
      if (!place || place.general) return Number.POSITIVE_INFINITY;
      const said = saidAt(line.say ?? '', place.name, cityName, true);
      return said >= 0 ? said : Number.POSITIVE_INFINITY;
    };
    const shots = (line.shots ?? [])
      .map((shot, i) => ({ shot, i, at: at(shot) }))
      .sort((a, b) => a.at - b.at || a.i - b.i)
      .map((x) => x.shot);
    return { ...line, shots };
  });
}

/**
 * Each callout on the shot that is on screen as its figure is spoken
 * (phase917 — owner: 「每次字幕显示的时候需要配合声音 旧的版本这点很好 让人有
 * 掌控感」). Johns Creek's preview put every card on its line's first photo:
 * "about eighty-two thousand people" was said nine seconds after its card
 * came and went, and two cards showed acres the narration never said. The
 * writer copies the words that say the figure ("said"); where they sit in the
 * line places the card (`putCards`) — a line's photos share its time about
 * evenly. A card whose words the line does not say is dropped, and so is one
 * that is no figure (phase1424). A metro area's film too since phase1492.
 * PURE.
 */
export function timeCallouts(
  lines: readonly DraftLine[],
  /** The name of the place a photo shows; nothing for the city's general views. */
  placeOf: (photo: string) => string | null | undefined,
  cityName: string,
): DraftLine[] {
  return lines.map((line) => {
    const cards = (line.shots ?? []).flatMap((sh) =>
      sh.callout && /\d/.test(String(sh.callout.big ?? '')) ? [sh.callout] : [],
    );
    const shots: NonNullable<DraftLine['shots']> = (line.shots ?? []).map(
      ({ callout: _c, ...shot }) => shot,
    );
    putCards(shots, line.say ?? '', cards, (sh) => placeOf(sh.photo ?? ''), cityName);
    return { ...line, shots };
  });
}

/**
 * A line's cards on its free pictures (phase1492): as many as fit, NEVER on
 * the photograph of another place the line names, in the order the line says
 * them, each as near its words as that allows. The place a figure is said of
 * is the one it is said "at" ("about half at Shorewood"), else the last named
 * before it, else the first after.
 *
 * A card went to the free picture nearest its words, first come first served,
 * whoever was in it. "Quail Run Elementary ranks around three hundredth and
 * Feagin Mill Middle around ninetieth" showed each school under the other's
 * rank (Warner Robins), and an elementary school's "Top 1%" sat on a middle
 * school (Milton). The metro areas' cards had been put in the order they are
 * said since phase1271; this is one rule for both. Mutates `shots`.
 */
function putCards<S extends { callout?: Record<string, unknown> }>(
  shots: S[],
  say: string,
  cards: readonly Record<string, unknown>[],
  placeOf: (shot: S) => string | null | undefined,
  cityName: string,
): void {
  const text = say.toLowerCase();
  const names = shots.map((shot) => placeOf(shot));
  const saids = names.map((name) => (name ? saidAt(say, name, cityName) : -1));
  const said = cards
    .flatMap((card) => {
      const words = typeof card.said === 'string' ? card.said.toLowerCase().trim() : '';
      const at = words ? text.indexOf(words) : -1;
      if (at < 0) return [];
      const end = at + words.length;
      const places = [...shots.keys()]
        .map((i) => ({ name: names[i], at: saids[i] ?? -1 }))
        .filter((p) => p.at >= 0)
        .sort((a, b) => a.at - b.at);
      const own =
        places.find(
          (p) => p.at >= end && /^\s+(at|in|for|of)\s+(the\s+)?$/.test(text.slice(end, p.at)),
        ) ??
        places.findLast((p) => p.at < end) ??
        places[0];
      const free = [...shots.keys()].filter(
        (i) => !shots[i]?.callout && ((saids[i] ?? -1) < 0 || names[i] === own?.name),
      );
      // The picture on screen at the middle of its words. Of two as near, the
      // later: a figure is better shown after it is said than before.
      const mid = (at + words.length / 2) / text.length;
      const want = Math.min(shots.length - 1, Math.floor(mid * shots.length));
      return { card, at, want, free: free.reverse() };
    })
    .sort((a, b) => a.at - b.at);
  // Every way to give each a picture, or none: a line holds four at the most.
  const ways = said.reduce<Array<Array<number | null>>>(
    (all, c) =>
      all.flatMap((way) =>
        [...c.free.filter((i) => !way.includes(i)), null].map((i) => [...way, i]),
      ),
    [[]],
  );
  // The fewest left out, then the fewest out of order, then the nearest to their words.
  const cost = (way: ReadonlyArray<number | null>) => {
    const on = way.flatMap((i, n) => (i === null ? [] : [{ i, want: said[n]?.want ?? 0 }]));
    const turned = on.filter((p, n) => n > 0 && p.i < (on[n - 1]?.i ?? 0)).length;
    const off = on.reduce((sum, p) => sum + Math.abs(p.i - p.want), 0);
    return (way.length - on.length) * 10_000 + turned * 100 + off;
  };
  const best = ways.reduce((a, b) => (cost(b) < cost(a) ? b : a));
  best.forEach((i, n) => {
    const shot = i === null ? undefined : shots[i];
    if (!shot) return;
    const { said: _s, ...shown } = said[n]?.card ?? {};
    shot.callout = shown;
  });
}

/** A card's kind, best first: what a card is worth on screen. */
function cardRank(card: Record<string, unknown>): number {
  const big = String(card.big ?? '');
  if (/^#\d/.test(big)) return 0;
  if (big.includes('$')) return 1;
  if (big.includes('%')) return 2;
  if (/\bmin\b/i.test(big)) return 3;
  return 4;
}

/** The most cards a film carries — the hand-made films had 16–18 in ~2 min. */
export const MAX_FILM_CARDS = 16;

/**
 * Each section's cards, as the hand-made films carry them (phase948). Told to
 * both the script and the `cards` step.
 */
export const CARD_KIT = `- CARDS, SECTION BY SECTION — 12 to 16 in the film, as the hand-made films carry them (owner: five and six were too few; fifteen that were years and repeats were 「矫枉过正」). Each section SAYS these figures in its lines, each with its card, wherever FACTS or a place's FACT holds them:
    Overview: the city's ranking; with none, its population and its growth.
    Schools: each school on screen, its standing — its state rank or share ("#9 in Georgia", "Top 7%"), or its graduation rate against its district's.
    Homes: the median home value against the state's and the share of homes owned in one line; the median rent and household income against the state's in the other.
    Commute: the drive to downtown, off-peak and at rush; the average trip to work.
    Every other line: a place's size or count from its FACT — acres, seats, beds, jobs — one card a place.
  A comparison FACTS holds goes on the card's label ("median home value · 1.2× Georgia", "to downtown Atlanta · 78 at rush"). A figure the narration says gets its card, on the shot it is said over — two in a row are fine; a line may carry two.
  The figures take the place of words, not add to them: every line still at most ${LINE_WORDS} words, the film at most ${FILM_WORDS}.`;

/**
 * Cards paced like the hand-made films (phase948 — owner on Lawrenceville's
 * five: 「字幕还是有点少 你参考下suwanee或者jc 给一个规则出来」). Suwanee,
 * Johns Creek and Alpharetta carry 16–18 cards, one about every 7 s; phase937's
 * one-a-line cap left Roswell 6 and Lawrenceville 5. Roswell v2's fifteen were
 * 「矫枉过正」 for what they printed (1839 three times, bare years, 19 mi), so
 * those rules stay: no card on a year alone, a figure once in the film, and at
 * most MAX_FILM_CARDS, the weakest dropped (a rank, a price, a share, minutes,
 * the rest), and no card for a figure another card's label prints. Phase948
 * also kept cards off two shots in a row; that rule ate
 * every card Braselton's `cards` step offered (its lines hold one or two
 * shots), and the owner lifted it: 「改规则 该出数字就出数字」 (phase971). PURE.
 */
export function paceCards<L extends DraftLine>(lines: readonly L[]): L[] {
  const out = lines.map((line) => ({
    ...line,
    shots: (line.shots ?? []).map((sh) => ({ ...sh })),
  }));
  const flat = out.flatMap((line) => line.shots);
  const seen = new Set<string>();
  // A figure another card's label already prints ("~58 min" · "91 at rush")
  // is not a card of its own (phase971: Braselton's "91 min").
  const inLabels = (own: Record<string, unknown>) =>
    new Set(
      flat.flatMap((sh) =>
        sh.callout && sh.callout !== own ? figuresIn(String(sh.callout.label ?? '')) : [],
      ),
    );
  for (const sh of flat) {
    const card = sh.callout;
    if (!card) continue;
    const big = String(card.big ?? '').trim();
    const figures = figuresIn(big);
    const labelled = inLabels(card);
    if (
      !/\d/.test(big) ||
      /^(1[6-9]|20)\d\d$/.test(big) ||
      seen.has(big) ||
      (figures.length > 0 && figures.every((n) => labelled.has(n)))
    ) {
      sh.callout = undefined;
      continue;
    }
    seen.add(big);
  }
  const kept = flat.flatMap((sh, i) => (sh.callout ? [{ i, rank: cardRank(sh.callout) }] : []));
  for (const { i } of kept.sort((a, b) => a.rank - b.rank || a.i - b.i).slice(MAX_FILM_CARDS)) {
    const sh = flat[i];
    if (sh) sh.callout = undefined;
  }
  return out;
}

/**
 * A line whose photos are none of those offered plays one that can stand for
 * the town (phase1301): four small towns with no photo of a road or of homes
 * had their Commute and Homes lines come back with no photo at all, and the
 * film stopped. `spares` best first, each used once, the lost shots' card
 * kept; with none left the line goes. PURE.
 */
export function withPictures(
  lines: readonly DraftLine[],
  offered: ReadonlySet<string>,
  spares: readonly string[],
): DraftLine[] {
  const used = new Set(lines.flatMap((l) => (l.shots ?? []).map((s) => s.photo)));
  // A photo is the first line's that names it: twice in a film, `plan` refuses it.
  const shown = new Set<string>();
  return lines.flatMap((line) => {
    const shots = line.shots ?? [];
    const kept = shots.filter((s) => {
      const id = s.photo ?? '';
      if (!offered.has(id) || shown.has(id)) return false;
      shown.add(id);
      return true;
    });
    if (kept.length > 0) return [kept.length === shots.length ? line : { ...line, shots: kept }];
    const spare = spares.find((id) => !used.has(id));
    if (!spare) return [];
    used.add(spare);
    const callout = shots.find((s) => s.callout)?.callout;
    return [{ ...line, shots: [{ photo: spare, ...(callout ? { callout } : {}) }] }];
  });
}

/**
 * At most `PLACE_PICTURES` of one place in the whole film (phase1300 — owner
 * 2026-12-24, of every film: 「同一个地方不要超过三张」), the city's general views
 * aside (`placeOf` names no place for them). One past it is dropped, its card
 * moved to a kept shot of its line without one; a line keeps its last shot. PURE.
 */
export function threeAPlace<L extends DraftLine>(
  lines: readonly L[],
  placeOf: (photo: string) => string | undefined,
): L[] {
  const count = new Map<string, number>();
  return lines.map((line) => {
    const kept: NonNullable<DraftLine['shots']> = [];
    const over: NonNullable<DraftLine['shots']> = [];
    for (const shot of line.shots ?? []) {
      const place = placeOf(shot.photo ?? '');
      const n = place ? (count.get(place) ?? 0) + 1 : 0;
      if (n > PLACE_PICTURES) {
        over.push(shot);
        continue;
      }
      if (place) count.set(place, n);
      kept.push({ ...shot });
    }
    if (kept.length === 0) return { ...line, shots: over.slice(0, 1) };
    for (const shot of over) {
      const free = shot.callout ? kept.find((s) => !s.callout) : undefined;
      if (free) free.callout = shot.callout;
    }
    return { ...line, shots: kept };
  });
}

/**
 * At most two shots of one place in a line (phase948 — owner on Lawrenceville
 * v2 opening on the courthouse three times: 「前三张全都是同一个建筑？」). A
 * third of the same place is dropped, its card moved to a kept shot without
 * one (the card is re-timed to its words after). PURE.
 */
export function twoAPlace<L extends DraftLine>(
  lines: readonly L[],
  placeOf: (photo: string) => string | undefined,
): L[] {
  return lines.map((line) => {
    const count = new Map<string, number>();
    const kept: NonNullable<DraftLine['shots']> = [];
    const cards: Record<string, unknown>[] = [];
    for (const shot of line.shots ?? []) {
      const place = placeOf(shot.photo ?? '') ?? shot.photo ?? '';
      const n = (count.get(place) ?? 0) + 1;
      count.set(place, n);
      if (n <= 2) kept.push({ ...shot });
      else if (shot.callout) cards.push(shot.callout);
    }
    for (const card of cards) {
      const free = kept.find((sh) => !sh.callout);
      if (free) free.callout = card;
    }
    return { ...line, shots: kept };
  });
}

/** The least a picture stays on screen: under it a film feels hurried (owner 2026-12-25: 「节奏感觉有点赶 不是很沉浸」, of cuts that held each for 2.5 s). */
const STILL_S = 3.3;
/** The same in a section short of its share, whose pictures `buildCityFilm` then holds longer. */
const THIN_STILL_S = 2.8;

/**
 * No line shows more pictures than its words give time to look at: a line's
 * pictures share its time, each at least `STILL_S` — `least` at the fewest. The
 * ones left out are the last; a card on one of them moves to a kept picture
 * without one. PURE.
 */
export function unhurried(lines: readonly DraftLine[], least = 2): DraftLine[] {
  return lines.map((line) => {
    const shots = line.shots ?? [];
    const room = Math.max(least, Math.floor(lineSeconds(line.say ?? '', 3) / STILL_S));
    if (shots.length <= room) return line;
    const kept = shots.slice(0, room).map((shot) => ({ ...shot }));
    for (const dropped of shots.slice(room)) {
      const free = dropped.callout ? kept.find((shot) => !shot.callout) : undefined;
      if (free) free.callout = dropped.callout;
    }
    return { ...line, shots: kept };
  });
}

/**
 * What a Commute line may be filled with (phase1300): good views of homes from
 * the air — a small town has no other picture of its roads — and no pool or
 * clubhouse. PURE.
 */
export function commuteViews(pool: readonly PoolPhoto[]): PoolPhoto[] {
  return pool.filter(
    (p) =>
      p.usable &&
      p.placeType === 'community_amenity' &&
      p.score >= STRONG &&
      (p.sceneRank ?? 1) <= 3 &&
      isWideView(p.description) &&
      showsHomes(p.description) &&
      !AMENITY.test(p.description),
  );
}

/** A neighbourhood's pool or clubhouse, wherever its description names it. */
const AMENITY =
  /\b(pool|clubhouse|playground|community center|tennis|courts?|gym|fitness|lounge|lobby|interior)\b/i;

/**
 * A Commute line's pictures of an attraction, a school or a pool — the race
 * track under "the average trip to work" — give way to one of `views`, their
 * card kept; with none free the shot goes, and the line keeps its last. PURE.
 */
export function commutePictures(
  lines: readonly DraftLine[],
  places: readonly ScriptPlace[],
  short: (id: string) => string,
  views: readonly PoolPhoto[],
): DraftLine[] {
  const says = new Map(
    places.flatMap((p) =>
      p.photos.map((ph) => {
        const home = p.chapter === 'homes' && !AMENITY.test(ph.description);
        return [short(ph.id), p.general || p.chapter === 'commute' || home] as const;
      }),
    ),
  );
  const used = new Set(lines.flatMap((l) => (l.shots ?? []).map((s) => s.photo)));
  return lines.map((line) => {
    if (line.chapter !== 'commute') return line;
    const swapped = (line.shots ?? []).map((shot) => {
      if (says.get(shot.photo ?? '') !== false) return { shot, fits: true };
      const view = views.find((ph) => !used.has(short(ph.id)));
      if (!view) return { shot, fits: false };
      used.add(short(view.id));
      return { shot: { ...shot, photo: short(view.id) }, fits: true };
    });
    const kept = swapped.filter((s) => s.fits);
    return { ...line, shots: (kept.length > 0 ? kept : swapped).map((s) => s.shot) };
  });
}

/** Whether a photo a city's own site had on a place's page is said to show that place. */
const saysItsPlace = (p: PoolPhoto) =>
  p.source !== 'city_site' ||
  p.place
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .some((w) => w.length > 3 && p.description.toLowerCase().includes(w));

/**
 * More pictures under a line that holds a still long (phase1300, as
 * `fillLines` does for a community's): while its pictures are each held past
 * `TOLD_STILL_AIM_S` the line takes another of a place it already shows — a
 * strong one no line uses — to `PLACE_PICTURES` of a place in the film. Dawsonville's Main
 * Street Park held one photo of its gate for ten and a half seconds with the
 * festival on its lawn unused. A Commute line, whose drive is no place, and a
 * Homes line whose neighbourhood has no more take a second picture from
 * `views`, of a neighbourhood they do not show; and with no view free, or
 * still held long, more from their section's own (phase1403): other
 * neighbourhoods' houses under a Homes line, a road, a station or the city
 * seen wide under a Commute line; and with none of those either, the town's
 * centre from outside. A fact of the whole city — a tax, a bus, an employer —
 * has no place of its own, and Conyers, with two photographs of homes in all,
 * told four of them over one photograph each for eight to ten seconds. PURE.
 */
/** The sections of a draft that come in under their share of it. PURE. */
export function thinSections(lines: readonly DraftLine[]): Set<string> {
  return new Set(
    sectionStretch(
      lines.map((l) => ({
        chapter: l.chapter,
        seconds: lineSeconds(l.say ?? '', l.shots?.length ?? 0),
      })),
    ).keys(),
  );
}

export function fillStills(
  lines: readonly DraftLine[],
  places: readonly ScriptPlace[],
  short: (id: string) => string,
  views: readonly PoolPhoto[] = [],
  /** Sections short of their share: their lines take another picture sooner (phase1437). */
  thin: ReadonlySet<string> = new Set(),
): DraftLine[] {
  const placeOf = new Map(places.flatMap((p) => p.photos.map((ph) => [short(ph.id), p] as const)));
  const poiOf = new Map(
    [...views, ...places.flatMap((p) => p.photos)].map((ph) => [short(ph.id), ph.poiId]),
  );
  const used = new Set(lines.flatMap((l) => (l.shots ?? []).map((s) => s.photo)));
  const shownOf = (poiId: string) => [...used].filter((id) => poiOf.get(id ?? '') === poiId).length;
  const free = (ph: PoolPhoto) =>
    ph.score >= STRONG && !used.has(short(ph.id)) && shownOf(ph.poiId) < PLACE_PICTURES;
  // Views of a scene the film does not show yet come first: Braselton played
  // one house from the air under the Commute and again under Homes.
  const all = [...views, ...places.flatMap((p) => p.photos)];
  const fresh = () => {
    const scenes = new Set(all.flatMap((ph) => (used.has(short(ph.id)) ? [ph.scene] : [])));
    return views.filter((ph) => !ph.scene || !scenes.has(ph.scene));
  };
  return lines.map((line) => {
    const shots = [...(line.shots ?? [])];
    const held = (n: number) => lineSeconds(line.say ?? '', n) / Math.max(1, n);
    const spareView = () => {
      const shown = new Set(shots.map((s) => poiOf.get(s.photo ?? '')));
      return shots.length < 2
        ? (fresh().find((ph) => free(ph) && !shown.has(ph.poiId)) ??
            views.find((ph) => free(ph) && !shown.has(ph.poiId)))
        : undefined;
    };
    const ofItsSection = () =>
      (line.chapter === 'homes'
        ? places
            .filter((p) => p.chapter === 'homes')
            .flatMap((p) =>
              p.photos.filter((ph) => showsHomes(ph.description) && !AMENITY.test(ph.description)),
            )
        : places.flatMap((p) =>
            p.chapter === 'commute'
              ? p.photos
              : p.general || p.chapter === 'downtown'
                ? p.photos.filter((ph) => isWideView(ph.description))
                : [],
          )
      ).find(free) ??
      // Not to bring a section to its share (phase1450): the town's centre was put
      // under three Homes lines in ten for that, and nothing is padded with it.
      (thin.size > 0 ? [] : places)
        .filter((p) => p.general || ['downtown', 'signature', 'history'].includes(p.chapter ?? ''))
        .flatMap((p) => p.photos)
        .find((ph) => free(ph) && !/\b(interior|inside|indoor|lobby)\b/i.test(ph.description));
    // A line stores four shots at the most, none held for less than it takes to look.
    while (
      shots.length < 4 &&
      (thin.has(sectionOf(line.chapter ?? '')?.key ?? '')
        ? held(shots.length + 1) >= THIN_STILL_S
        : held(shots.length) > TOLD_STILL_AIM_S && held(shots.length + 1) >= STILL_S)
    ) {
      let at = shots.length;
      let spare: PoolPhoto | undefined;
      if (line.chapter !== 'commute') {
        for (let i = shots.length - 1; i >= 0 && !spare; i--) {
          const place = placeOf.get(shots[i]?.photo ?? '');
          if (!place || place.general) continue;
          spare = place.photos.find(
            (ph) =>
              free(ph) &&
              saysItsPlace(ph) &&
              (place.chapter !== 'homes' || !AMENITY.test(ph.description)),
          );
          at = i + 1;
        }
      }
      if (!spare && (line.chapter === 'commute' || line.chapter === 'homes')) {
        spare =
          (thin.size > 0 && line.chapter === 'homes' ? undefined : spareView()) ?? ofItsSection();
        at = shots.length;
      }
      if (!spare) break;
      used.add(short(spare.id));
      shots.splice(at, 0, { photo: short(spare.id) });
    }
    return { ...line, shots };
  });
}

/**
 * The closing view of the city carries no card of the last line's place
 * (phase1300): "2 miles · road circuit" sat on Dawsonville's town from the
 * air. The card goes to the shot before it, or stays when that has its own.
 * PURE.
 */
export function cardOffClosing(
  lines: readonly DraftLine[],
  closing: string | undefined,
): DraftLine[] {
  const last = lines[lines.length - 1];
  const shots = (last?.shots ?? []).map((s) => ({ ...s }));
  const end = shots[shots.length - 1];
  const before = shots[shots.length - 2];
  if (!last || !closing || end?.photo !== closing || !end.callout || !before || before.callout) {
    return [...lines];
  }
  before.callout = end.callout;
  end.callout = undefined;
  return [...lines.slice(0, -1), { ...last, shots }];
}

/**
 * More cards on a film already written (phase936 — owner on Roswell's
 * preview: 「给的字幕太少了 有数字就多给几个」, 「视频本身不错」): the cards a
 * line already shows stay where they are; each new one goes on a free shot as
 * its words are spoken, skipped when the line shows that figure already.
 * PURE.
 */
export function addCallouts<L extends DraftLine>(
  lines: readonly L[],
  cards: ReadonlyArray<{ line: number } & Record<string, unknown>>,
  cityName: string,
): L[] {
  return lines.map((line, i) => {
    const shots = (line.shots ?? []).map((sh) => ({ ...sh }));
    const say = (line.say ?? '').toLowerCase();
    const shown = new Set(shots.flatMap((sh) => (sh.callout ? [String(sh.callout.big)] : [])));
    const more = cards.flatMap(({ line: n, ...card }) => {
      if (n !== i + 1 || shown.has(String(card.big))) return [];
      if (!say.includes(String(card.said).toLowerCase().trim())) return [];
      shown.add(String(card.big));
      return [card];
    });
    // A stored line's shot carries the name of its place.
    putCards(shots, line.say ?? '', more, (sh) => (sh as { label?: string }).label, cityName);
    return { ...line, shots };
  });
}

/** A school's level from its name. PURE. */
export function schoolLevel(name: string): 'elementary' | 'middle' | 'high' | 'college' | null {
  if (/\belementary\b|\bprimary\b/i.test(name)) return 'elementary';
  if (/\bmiddle\b/i.test(name)) return 'middle';
  if (/\bhigh\b/i.test(name)) return 'high';
  if (/\bcollege\b|\buniversity\b/i.test(name)) return 'college';
  return null;
}

/**
 * What the writer is told about schools, from the photos there are (phase903).
 * Johns Creek's preview had photos of three high schools and no middle
 * school; told to name "every level", the writer named one from memory. Now
 * it is given the schools it may name and the levels it may not. PURE.
 */
export function schoolsRule(places: readonly ScriptPlace[]): string {
  const schools = places.filter((p) => p.bucket === 'schools' || p.chapter === 'schools');
  if (schools.length === 0) {
    return "- Schools: no school has photos. Tell the Schools section from FACTS over the city's views, and name no school.";
  }
  const levels = new Set(schools.map((p) => schoolLevel(p.name)));
  const missing = (['elementary', 'middle', 'high'] as const).filter((l) => !levels.has(l));
  // A school with one photo cannot carry a line (phase1022): West Jackson
  // Middle's and Legacy Knoll's single photos were each held 10–12 s.
  const about = (p: ScriptPlace) =>
    [schoolLevel(p.name), p.photos.length === 1 ? '1 photo' : null].filter(Boolean).join(', ');
  const single = schools.some((p) => p.photos.length === 1);
  return `- Schools: name ONLY these, each over its own photos: ${schools
    .map((p) => `${p.name}${about(p) ? ` (${about(p)})` : ''}`)
    .join('; ')}.${
    single
      ? ` A school with 1 photo shares its line with another school, each named over its own photo, wherever the photos allow — and Schools STILL has its 2 lines (a one-line Schools section cannot be cut: Flowery Branch's first plan was refused for it). With fewer than 4 school photos, a Schools line may stand on one photo: keep that line to ${LINE_WORDS - 6} words so the photo is not held long.`
      : ''
  }${
    missing.length
      ? ` No ${missing.join(' or ')} school has photos: say nothing of ${missing.length === 1 ? 'that level' : 'those levels'}, and never name a school that is not listed here.`
      : ' Never name a school that is not listed here.'
  }`;
}

/**
 * The city's own wide view kept for the film's last shot (phase903): Johns
 * Creek's two aerials were both spent earlier in the draft, so the closing
 * rule could not be met by moving shots. The second-best opening view is
 * held back from the writer and played last; a city with one wide view
 * opens on it and closes on the last place's own. PURE.
 */
export function closingReserve(
  places: readonly ScriptPlace[],
  blanked: ReadonlySet<string> = new Set(),
  /** With the city's name, any view of the city counts (`cityViews`, phase1022). */
  cityName?: string,
): PoolPhoto | null {
  const city = cityName
    ? cityViews(places, cityName, blanked)
    : openingPhotos(
        places.filter((p) => p.general),
        blanked,
        CLOSING_MIN_PX,
      );
  return city.length >= 2 ? (city[1] ?? null) : null;
}

/** The reserved closing view played as the film's last shot. PURE. */
export function withClosing(
  lines: readonly DraftLine[],
  closing: PoolPhoto | null,
  short: (id: string) => string,
): DraftLine[] {
  const last = lines[lines.length - 1];
  if (!closing || !last || lines.length < 2 || ownKindOnly(last)) return [...lines];
  const shots = [...(last.shots ?? [])];
  // A line of three keeps its length: its last photo gives way. So does one
  // whose words leave no time for another (phase1301: 2.5 s each).
  const n = shots.length + 1;
  if (shots.length >= 3 || (shots.length > 1 && lineSeconds(last.say ?? '', n) / n < STILL_S)) {
    shots.pop();
  }
  shots.push({ photo: short(closing.id) });
  return [...lines.slice(0, -1), { ...last, shots }];
}

/**
 * The checked figures as the writer is shown them (phase901): the schools
 * the film cannot show — no usable photo — are left out, so a line neither
 * names one nor prints its standing. Johns Creek's draft named Autrey Mill
 * Middle for the middle-school level and put its "Top 2%" on screen. PURE.
 */
export function withShownSchools<T extends { education?: unknown }>(
  facts: T,
  places: readonly ScriptPlace[],
  cityName: string,
): T {
  const education = facts.education as { schools?: Array<{ name?: string }> } | undefined;
  if (!education?.schools) return facts;
  const { words } = placeNamer(places, [], cityName);
  const shown = places.filter((p) => p.bucket === 'schools' || p.chapter === 'schools');
  const schools = education.schools.filter((school) => {
    const w = words(school.name ?? '');
    return w.length > 0 && shown.some((p) => w.every((x) => words(p.name).includes(x)));
  });
  return { ...facts, education: { ...education, schools } };
}

export function placeProblems(
  lines: ReadonlyArray<DraftLine & { chapter?: string }>,
  places: readonly ScriptPlace[],
  short: (id: string) => string,
  /** Places the film may name that hold no usable photo. */
  photoless: readonly string[],
  cityName: string,
): string[] {
  const placeOf = new Map<string, ScriptPlace>();
  for (const place of places) for (const p of place.photos) placeOf.set(short(p.id), place);
  const { words, named } = placeNamer(places, photoless, cityName);
  const problems: string[] = [];
  lines.forEach((line, i) => {
    const n = i + 1;
    // A place the film cannot show is not named (phase868: Milton's v2 said
    // "the Thomas Byrd Senior House" over an old chimney — the house was
    // never found).
    const said = new Set((line.say ?? '').toLowerCase().split(/[^a-z0-9]+/));
    const unseen = photoless.find((name) => {
      // Two words at least: "Hopewell" alone is a road as often as a school.
      const w = words(name);
      if (w.length < 2 || !w.every((x) => said.has(x))) return false;
      // Inside a shown place's name it is that place: "The Green at Crabapple
      // Market" says "Crabapple Market" too, and "Birmingham Falls Elementary"
      // is the direction's "Birmingham Falls Elementary School".
      return !places.some((p) => {
        const own = words(p.name);
        return w.every((x) => own.includes(x)) && own.every((x) => said.has(x));
      });
    });
    if (unseen) {
      problems.push(
        `line ${n} names ${unseen}, which the film has no photo of — leave it out and tell what the photos show`,
      );
    }
    for (const shot of line.shots ?? []) {
      const at = placeOf.get(shot.photo ?? '');
      if (line.chapter === 'schools' && at && at.bucket !== 'schools') {
        problems.push(
          `line ${n} is about schools but photo ${shot.photo} is ${at.name} — a Schools line plays schools' photos only`,
        );
      }
      // Homes are shown by homes (phase863: the rent played over a wooded trail).
      if (line.chapter === 'homes' && at && at.chapter !== 'homes') {
        problems.push(
          `line ${n} is about homes but photo ${shot.photo} is ${at.name} — a Homes line plays neighbourhoods' photos only`,
        );
      }
      const label = `${String(shot.callout?.label ?? '')} ${String(shot.callout?.big ?? '')}`;
      const who = shot.callout ? named(label) : null;
      if (!who) continue;
      if (!who.place) {
        problems.push(
          `line ${n}'s callout names ${who.name}, which has no photo — say its figure, but put no callout of it on screen`,
        );
      } else if (at && who.place.poiId !== at.poiId) {
        problems.push(
          `line ${n}'s callout about ${who.name} sits on a photo of ${at.name} — put it on a photo of ${who.name}`,
        );
      }
    }
  });
  return problems;
}

/**
 * Where a cut drags: a photo held past `MAX_SHOT_S` (its line needs another
 * photo), or a film past `MAX_FILM_S`. A Seedance clip is four seconds
 * whatever its line, so it is never the one held. PURE.
 */
export function paceProblems(cut: Pick<CityFilm, 'shots' | 'segments' | 'seconds'>): string[] {
  const problems: string[] = [];
  for (const line of cut.segments) {
    const shots = cut.shots.slice(line.startClip, line.endClip + 1);
    const longest = Math.max(
      0,
      ...shots.filter((s) => s.engine !== 'seedance').map((s) => s.duration_s),
    );
    if (longest > MAX_SHOT_S) {
      problems.push(
        `line ${line.index + 1} holds a photo for ${longest} s over ${shots.length} photo(s) — a picture changes every 3 to 5 seconds: give the line another photo of its place, or shorten it`,
      );
    }
  }
  if (cut.seconds > MAX_FILM_S) {
    problems.push(
      `the film runs ${Math.round(cut.seconds)} s — it must end by ${MAX_FILM_S} s: shorten the longest lines or drop one`,
    );
  }
  return problems;
}

/**
 * A callout's source cut to what the card prints (48 characters), at a word.
 * The writer's sources ran long — "U.S. Census Bureau, American Community
 * Survey 5-year estimates 2020–2024" — and every repair spent a draft on
 * them (phase861). The figure itself is never touched. PURE.
 */
export function fitCallout(callout: Record<string, unknown>): Record<string, unknown> {
  const source = callout.source;
  if (typeof source !== 'string' || source.length <= 48) return callout;
  const cut = source.slice(0, 48);
  const at = Math.max(cut.lastIndexOf(','), cut.lastIndexOf(' '));
  return { ...callout, source: (at > 20 ? cut.slice(0, at) : cut).replace(/[\s,·—-]+$/, '') };
}

/**
 * How a directed draft's lines cover the direction: every beat, in order, in
 * one line or two. PURE.
 */
export function directedBeats(
  lines: ReadonlyArray<{ beat?: number }>,
  direction: readonly unknown[],
): string[] {
  const problems: string[] = [];
  const seen: number[] = [];
  lines.forEach((line, i) => {
    const b = line.beat;
    if (typeof b !== 'number' || b < 1 || b > direction.length) {
      problems.push(`line ${i + 1} has no "beat" from 1 to ${direction.length}`);
      return;
    }
    const lastBeat = seen[seen.length - 1];
    if (lastBeat !== undefined && b < lastBeat) {
      problems.push(`line ${i + 1} goes back to beat ${b} — the beats are told in order`);
    }
    seen.push(b);
  });
  for (let b = 1; b <= direction.length; b++) {
    const n = seen.filter((x) => x === b).length;
    if (n === 0) problems.push(`beat ${b} has no line — every beat is told`);
    if (n > 2)
      problems.push(`beat ${b} has ${n} lines — one, or two when it will not fit in 26 words`);
  }
  return problems;
}

/** A beat of the approved direction, as the script is given it. */
export interface DirectionBeat {
  chapter: string;
  seconds: number;
  say: string;
  /** The places it is about, by name. */
  places: string[];
  shots: string[];
  figures: Array<{ value: string; label: string; source?: string }>;
}

/**
 * The script of a film whose direction the owner approved (phase856): one
 * line per beat, in its order, its callouts kept, its pictures chosen from
 * what the fetch found. Owner 2026-12-09: 「用比较好的大模型定下基调 … 然后结合
 * 管线去取对应的内容」 — the writer no longer chooses the story, only the words
 * and the photos.
 */
function directedPrompt(
  input: Parameters<typeof scriptPrompt>[0] & { direction: DirectionBeat[] },
) {
  const place = (p: ScriptPlace) =>
    `[${p.key}] ${p.name}${p.general ? ' — general views of the city: any line may use them' : ''}\n${p.photos
      .map((ph) => `  ${input.short(ph.id)} | ${ph.description.slice(0, 130)}`)
      .join('\n')}`;
  return `Write the final narration of a film about ${input.city}, ${input.state}, for someone deciding whether to buy a home there. Its DIRECTION is approved: follow it beat by beat. Your job is the final words and the photographs.

Return ONLY JSON:
{ "lines": [ { "beat": 1, "say": "one spoken line, at most 26 words", "shots": [ { "photo": "8-character id from PLACES", "seedance": true, "callout": { "type": "stat", "big": "$567,100", "label": "median home value · 1.9× Georgia", "source": "U.S. Census Bureau, ACS 2020–2024" } } ] } ] }

THE DIRECTION — every beat told, in this order; "beat" on each line says which. A beat is one line, or two when its words will not fit in 26:
${input.direction
  .map(
    (b, i) =>
      `${i + 1}. [${b.chapter}] about ${b.seconds} s — ${b.say}\n   places: ${b.places.join(', ') || '(none named — use the general views or a neighbourhood)'}\n   pictures wanted: ${b.shots.join('; ')}${
        b.figures.length
          ? `\n   callouts: ${b.figures.map((f) => `${f.value} — ${f.label}${f.source ? ` (${f.source})` : ''}`).join('; ')}`
          : ''
      }`,
  )
  .join('\n')}

THE LINES
- Keep what each beat says. Tighten it so it is spoken in about its seconds (2.3 words a second). A line is at most 26 words: a beat that needs more is two lines with the same "beat". Never invent a new claim.
- A figure is said rounded in words; its exact value goes on the CALLOUT, as listed under the beat, on the shot it belongs to (each line's callouts on different shots). A year is written in digits. A callout's "big" is the figure alone, at most 12 characters ("$567,100", "Top 17%", "33 min"); its "label" at most 64; its "source" at most 48 ("U.S. Census Bureau, ACS 2020–2024").
- Every line names the place it is over, and the first names ${input.city}.
- A callout that names a place sits on that place's OWN photo. A place with no photo in PLACES is not named at all — tell what the photos show.
- No praise words. Nothing about who lives there. No crime or safety.

THE PHOTOS
- Every line plays over 2 or 3 photos (3 for a line over 20 words): from the PLACES its beat names, the ones that best show the "pictures wanted". A beat with no place, or too few photos of its own, borrows by its section: a Homes beat another NEIGHBOURHOOD's photos (a Homes line plays neighbourhoods' photos only), a Schools beat another SCHOOL's (a Schools line plays schools' photos only), any other the city's general views — never a picture of something else the line is not about.
- A photo is used once. A place is told under one line, except the city's general views.
- The OPENING shot (line 1's first) is the place line 1 names, seen WIDE — from the air or across the whole of it: ${input.opening.length ? `one of ${input.opening.join(', ')}` : 'its widest photo'}. Never a trail, a detail, a sign or a close-up. The LAST shot of the film is a wide view too.
- Seedance: "seedance": true on at most 3 shots, never the opening — only water, trees or sky in motion; no people, no readable sign, no building front filling the frame.

FACTS — every figure on a callout must be here exactly:
${JSON.stringify(input.facts)}

PLACES — id | what the photo shows
${input.places.map(place).join('\n')}${
  input.problems.length
    ? `\n\nYOUR LAST DRAFT WAS REFUSED. Fix exactly these, keep every other line and photo as it was, and return the whole film again:\n- ${input.problems.join('\n- ')}${input.last ? `\n\nTHE REFUSED DRAFT\n${input.last}` : ''}`
    : ''
}`;
}

/**
 * The cards of a film told from the city's Facts: a fact's own figure first,
 * the census pairs down to one a section, no building's square feet.
 */
const LIVING_CARD_KIT = `- CARDS — 12 to 16 in the film: count them before you answer. Every figure a line says gets its card, on the shot it is said over:
    a fact's own figure — a tax on $100,000 of value, a score beside the state's, how many an employer employs, a trail's miles — its "source" the publisher of the fact's page and its year ("City of Braselton, 2025");
    Overview: the city's ranking, where FACTS holds one.
    Schools: each school on screen, its standing or its score beside the state's.
    Homes: the median home value against the state's.      Commute: the drive to downtown, off-peak and at rush.
    A place's size only where it says what one can do there — a trail's miles, a lawn's seats — never a building's square feet.
  A comparison goes on the card's label ("median home value · 1.2× Georgia", "town tax · $272 in Hoschton"). Two cards in a row are fine; a line may carry two.
  The figures take the place of words, not add to them: every line still at most ${LINE_WORDS} words, the film at most ${FILM_WORDS}.`;

/**
 * The city's Facts as the film's writer is given them, and how they are told
 * (phase1403). Until now a city's film never saw them: of the 674 facts on
 * the 55 cities' pages about one in twenty-five had its words in a film,
 * which told the census and the size of each place instead (owner 2026-12-28,
 * of telling a film from them: 「好」). They are told as
 * a community's are (`told-script.ts`, owner 2026-12-27: 「facts要生动的融入现有
 * 的台词并且占有重要比例 言之有物 可以track」; 「balance 好的和不好的」): at least
 * half the lines, each naming what it tells, a trade-off only as the catch of
 * a good thing. The nine questions a city's facts answer fall into the film's
 * five sections, so each is told in its own.
 */
function livingBlock(city: string, living: readonly OwnFact[]): string {
  return `WHAT SIX MONTHS OF LIVING HERE TEACHES — found on ${city}'s own pages and held against the cities beside it, each checked on its page. "+" is something a buyer is glad of, "−" something an owner lives with:
${living
  .map(
    (f, i) =>
      `  [${ownId(i)}] ${f.side === 'good' ? '+' : '−'} ${f.line}. ${f.why}${factHost(f.source) ? ` (${factHost(f.source)})` : ''}`,
  )
  .join('\n')}
THESE ARE THE HEART OF THE FILM. By its end the viewer knows what choosing ${city} over the city next door gives and what it costs — what a neighbour would tell a friend before they bought — not its census.
- AT LEAST HALF THE LINES tell one of them, and each such line names what it tells: "facts": ["c3"]. A fact is told in the section it belongs to: where life happens here and what one can do here and not next door, in the Overview or Life; which part of the city to look in, what owning here costs or spares, a line that changes the tax bill or who serves a home, in Homes; a school figure and how the schools work, in Schools; where the work is, the road that backs up, the bus there is, in Commute.
- A fact is told over a picture that can carry it: the place it names, when PLACES holds that place; a fact about the city as a whole over its section's own pictures — a tax over homes, a school figure over a school, an employer over the road or the town from the air. A fact no picture here can carry stays on the page under the film.
- Homes and Commute each keep ONE line of the figures from FACTS (what a home costs; the drive) and give the rest to these. Schools sets a school's figure beside the state's where a fact gives both.
- The film is on the buyer's side: most of what it tells is good, and it is fair. A "−" is told as the catch of a good thing — after it, in the same line or the next, with the way round it where the fact gives one. ${CATCH_LINES} such lines in the film at most, never one after another, never the first line or the last; the "−" listed first matters most.
- A fact keeps its reach and its figures as written: nothing added, stretched, or made rounder than saying a number aloud makes it, and no "only", "first" or "largest" that it does not say.
`;
}

export function scriptPrompt(input: {
  city: string;
  state: string;
  facts: unknown;
  angle: string | null;
  signature: { name?: string; what?: string } | null;
  places: readonly ScriptPlace[];
  short: (id: string) => string;
  usedOrders: readonly string[];
  /** Which schools the writer may name, from the photos (phase903). */
  schools?: string;
  /** Places research named that the film has no photo of: never named (phase905). */
  photoless?: readonly string[];
  problems: string[];
  /** The refused draft, so a repair changes what was wrong and keeps the rest. */
  last: string | null;
  /** The owner's approved direction (phase856): the script follows it beat by beat. */
  direction?: DirectionBeat[];
  /** Short ids of the photos fit to open the film on (phase867). */
  opening: readonly string[];
  /** Those are views of the city itself, not of line 1's place (phase1022). */
  cityOpening?: boolean;
  /**
   * How research said this city's film tells it (phase896): hook, spine,
   * tone, opening, how it differs, its takeaways, its trade-offs.
   */
  telling?: unknown;
  /**
   * The city's Facts (`cityFilmFacts`), for a film told from them: research's
   * `telling` is then only how the city differs and its takeaways.
   */
  living?: readonly OwnFact[];
  /**
   * The photograph the film opens on, chosen by the views (`openingByView`):
   * the writer is told it, not offered a choice it cannot see.
   */
  openingShot?: { id: string; description: string; place: string };
}): string {
  if (input.direction?.length) return directedPrompt({ ...input, direction: input.direction });
  const living = input.living?.length ? input.living : null;
  const place = (p: ScriptPlace) =>
    `[${p.key}] ${p.name}${p.general ? ' — general views of the city: any line may use them' : ''}${p.chapter ? ` — chapter "${p.chapter}"` : ''}${p.priority === 'hero' || p.priority === 'supporting' ? ` — research: ${p.priority}` : ''}\n  ${
      p.fact ? `FACT: ${p.fact}` : 'no checked fact — show it; say only what its photos show'
    }\n${p.photos.map((ph) => `  ${input.short(ph.id)} [${ph.score.toFixed(2)}]${ph.view ? ` ${viewWords(ph.view)}` : ''} | ${ph.description.slice(0, 130)}`).join('\n')}`;
  const viewed = input.places.some((p) => p.photos.some((ph) => ph.view));
  return `Write the narration of a film of about a minute and fifty seconds about ${input.city}, ${input.state}, for someone deciding whether to buy a home there. It is spoken over photographs of the city's places.

Return ONLY JSON:
{ "spine": "one sentence: the idea this film is organised around, true of this city and no other",
  "signature": "optional — the chips' name for the 'signature' chapter, at most 14 characters",
  "lines": [ { "say": "one spoken line", "chapter": "overview",${living ? ' "facts": ["c2"],' : ''} "shots": [ { "photo": "8-character id from PLACES", "seedance": true, "callout": { "type": "stat", "big": "#3", "label": "in Georgia · Best Places to Live", "source": "U.S. News, 2026", "said": "third in Georgia" } } ] } ] }

THE FILM
- Show as much of living there as fits. There is NO set number of lines or places: the length is the only limit — AT MOST ${FILM_WORDS} words in all, ${MAX_FILM_S} seconds at the narrator's pace: count them before you answer. A place with much to tell gets a line of 14 to ${LINE_WORDS} words, never more; a place with a good picture and little to tell gets a short one of 7 to 12, not none. Plain sentences a person would say aloud to a friend, not a brochure.
- Every line is ABOUT A PLACE in PLACES and is spoken over that place's photos. THE PICTURE CHANGES ABOUT EVERY FOUR SECONDS — one photo for every 9 words or so: one under a line of up to 10 words, two up to 18, three past that — so the film shows about 25. Count a place's photos before you write its line: over a place with ONE photo a line is 10 words at most, and any other fact goes to a place with more. At most ${PLACE_PICTURES} of one place, each showing something else of it, never one building again. Two places of the same kind may share a line (two parks, an elementary and a middle school). A place is told under ONE line only; a photo is used once. EVERY line has at least one photo of PLACES, by its id, never null: a Homes line in a town with no photo of homes goes over a view of the town.
${viewed ? `- THE FIRST THREE LINES ARE THE FILM'S FACE. Each photo below says where it was taken from, its light and what it is of. Under the first three lines the pictures are taken outside and by day wherever their place has one: no room, no dusk or night, nothing bent by the lens, and never the same view twice.\n` : ''}- PICTURES THAT SHOW LIFE COME FIRST: a market with people at its stalls, a festival on the green, karts on the track, before an empty lawn, an office's front or a thing hung on a wall. A good picture of a place people go to is not left out while a dull one plays. The number in brackets is how good a picture it is, 1 the best: of two that fit take the higher; one under ${STRONG.toFixed(2)} only when nothing else shows what the line says.
- A line about a figure with no place of its own (home value, income) goes over a place that shows it: homes over a neighbourhood's photos — the ones that show its houses, never a pool, a clubhouse or a sign under a home's price.
- THE COMMUTE IS TOLD FROM THE CITY, not from a subdivision: the drive is "from ${input.city}" — a Commute line never names a neighbourhood. Its pictures, best first: a road, a bridge, a rail line or a station; the city's centre or the city from the air, whatever place that photo is filed under; only when PLACES holds none of these, neighbourhoods' widest aerials, two under a line, shown and not named; and in a town with none of those either, its main street or its best-known building from outside. NEVER a pool, a government office, a school, a wall, a park or an attraction: they say nothing of a drive.
- Lead with the places. Say what a resident would tell you standing there — the FACT under each place — and let the figures from FACTS arrive as callouts over the picture they belong to, not as a list of numbers read aloud.
- WHAT IS SAID IS WHAT IS ON SCREEN (owner: the narration fits the pictures closely). A line's photos play in the order its words come to them: the place it names first is on screen first. Choose each photo for what its description shows of what the line says — a line about the trail plays the trail, a line about the stage plays the stage, a line about the clubhouse plays the clubhouse. A figure is said over the place it belongs to, its callout on that shot. Never speak of a place, a school or a number over another place's picture.
- NEVER DESCRIBE THE PICTURE. The viewer can see the lawn, the benches, the buses: a line says what cannot be seen — what the place is, when it was built, what happens there, what it means for living here. A place with no checked fact still gets a line that SAYS something, from FACTS: a school its standing, a neighbourhood what homes cost, a park the city's own figures. If nothing can be said about a place, do not use it.
- The first line says "${input.city}" and ${living ? 'what kind of place it is to live in today, never how many people live here or how fast it grew,' : 'what kind of place it is,'} over the town's centre or the place it is best known for — NEVER over a neighbourhood, an apartment complex, a school or a hospital; every line names the place it is over, so it makes sense heard on its own. Never say a street address.
- Chapters, each ONE unbroken block:
    Overview section: "overview" first, then any of "signature", "history", "growth", "future"
    Schools section: "schools"      Homes section: "homes"      Commute section: "commute"
    Life section: any of "daily", "outdoor", "downtown", "events"
  "overview", "schools", "homes" and "commute" are required. The film OPENS on the Overview section. Every section takes about 15% of the film — some 17 seconds, 30 words or more between a section's two lines — so that no part is told at the cost of another: the Overview has 2 or 3 lines, Schools, Homes and Commute have 2 each, and LIFE HAS THE REST. It is a mark to aim at, not a floor: a section with many good pictures may run over, and one with few comes in under it before a photo is talked over for long. Life is a line for every place people go that has a good picture, usually 4 to 6 of them: the market, the parks, the library, what is on.
- A place marked "research: hero" with a good picture is ALWAYS told, whatever else is left out: it is what the city is known by.
- THE ORDER of the four sections after the Overview is yours to choose for THIS city — put first what its spine needs first.${
    input.usedOrders.length
      ? ` It must NOT be one of the orders other cities' films already use:\n${input.usedOrders.map((o) => `    ${o}`).join('\n')}`
      : ''
  }
- Open on what is true of this city and no other${input.signature ? ` — for instance ${input.signature.what}` : ''}${input.angle ? ` (research's reading of it: ${input.angle})` : ''}. ${living ? 'The past is told only for what is left of it to see or use today, in one line at most.' : 'Its history is ONE line unless the history is the reason to live there.'} Do not tour the facts in the order they are listed.${
    input.telling && living
      ? `
- What research found sets this city apart, and the three things the film should leave behind: tell them where the Facts below and the photos bear them out.
${JSON.stringify(input.telling)}`
      : input.telling
        ? `
- THE TELLING is set — research found this city's hook, spine, tone and opening, how it differs from the cities around it, and the three things the film should leave behind. Tell THAT story with the photos in PLACES: the hook's place and the places research marked "hero" carry the film when their photos allow; a part of the telling the photos cannot show is left out, never told over another place's pictures. A trade-off is said only where it is a plain fact a buyer should hear in its section (the Commute's "no rail station"), never as a judgement.
${JSON.stringify(input.telling)}`
        : ''
  }
${input.schools ?? '- Schools: name the schools whose photos the line is over, at every level the places allow.'}${
  input.photoless?.length
    ? `\n- Never name these places — the film has no photo of them, not even in passing: ${input.photoless.join('; ')}.`
    : ''
}
- No praise words (vibrant, charming, thriving, nestled, boasts, beloved). Nothing about who lives there. No crime or safety claims.

SAYING NUMBERS
- Aloud, a figure is ROUNDED and in words: "about ninety-three thousand people", "around five hundred seventy thousand dollars", "just over half an hour". Never read an exact figure digit by digit. A year is written in digits ("1839"), never spelled out.
- A drive time from FACTS reads "~37 min · 55 at rush": the first is off-peak, the second at rush hour — say which one you use. One reading "without traffic" is just that: say so, or say "off-peak" — never as how long the commute takes.
- The exact figure goes on the CALLOUT: {"type":"stat","big":"at most 12 characters","label":"at most 64 characters","source":"at most 48 characters","said":"the words of the line that say this figure, copied exactly from \"say\""}. A callout shows ONLY a figure its line says aloud — the card appears as those words are spoken, and code puts it on the shot on screen at that moment. A figure the line does not say gets no callout. A card goes on a figure that tells what living there is like — a rank, a price, a share, minutes, a size — not on every number: never a year, a figure once in the film. Only a figure from FACTS or a place's FACT, with its source.
${living ? LIVING_CARD_KIT : CARD_KIT}

${living ? `${livingBlock(input.city, living)}\n` : ''}OPENING — ${
    input.openingShot
      ? `the film's first shot is ${input.openingShot.id}: "${input.openingShot.description.slice(0, 130)}" (${input.openingShot.place}). It is chosen: line 1 is spoken over it, and any other photo of line 1 comes after it.`
      : input.cityOpening
        ? `the film's first shot is ${input.city} itself, seen from the air: one of ${input.opening.join(', ')}. Line 1 is about the city as a whole and is spoken over it; a place line 1 names comes second.`
        : `the film's first shot is the place line 1 names, seen WIDE — from the air or across the whole of it: ${input.opening.length ? `one of ${input.opening.join(', ')}` : 'its widest photo'}.`
  } Never a trail, a detail, a sign or a close-up. The LAST shot of the film is a wide view too.${
    living
      ? `\nLINE 1 IS THE CITY IN ONE SENTENCE: "${input.city}" and research's reading of it${input.angle ? ` (${input.angle})` : ''}, in plain words a person would say aloud — what the city is known by that the cities beside it do not have. It tells none of the "+": they begin at line 2.`
      : ''
  }

SEEDANCE — optional: "seedance": true on at most 3 shots in the film, never the opening shot. Only a photo that is water, trees or sky in motion — a river, a waterfall, a lake, a canopy — with no people, no readable sign and no building front filling the frame.

FACTS — say nothing that is not here, under a place, or visible in a photo's description. Every figure printed on a callout must be here or in a place's FACT exactly.
${JSON.stringify(input.facts)}

PLACES — id [how good a picture] | what the photo shows
${input.places.map(place).join('\n')}${
  input.problems.length
    ? `\n\nYOUR LAST DRAFT WAS REFUSED. Fix exactly these, keep every other line and photo as it was, and return the whole film again:\n- ${input.problems.join('\n- ')}${input.last ? `\n\nTHE REFUSED DRAFT\n${input.last}` : ''}`
    : ''
}`;
}

export async function runCityScript(
  sb: TourDb,
  run: RunRow,
  /**
   * `dry`: write nothing and return the lines — for trying the writer on a
   * city with other `fundamentals`.
   * `draft`: a draft the writer already wrote (a run's `script.draft`) taken
   * as its answer, no call made — Canton's first draft was refused on a rule
   * since lifted, and the call after it came back empty twice.
   */
  opts: { dry?: boolean; fundamentals?: unknown; draft?: unknown } = {},
) {
  if (run.scope.kind !== 'city') {
    return { error: 'not_supported', message: "A script is a city film's step." };
  }
  const saved = run.step_results.profile as
    | { fundamentals?: unknown; signature?: { name?: string; what?: string } | null }
    | undefined;
  const { data: city } = await sb
    .from('cities')
    .select('id, slug, name, state, profile')
    .eq('id', run.entity_id)
    .maybeSingle();
  if (!city) return { error: 'not_found', message: 'No such city.' };
  // The eight cities whose profile was researched by hand have no `profile`
  // step: theirs is on the row, and stays there as it is — a cut changes the
  // row's film alone (`rowOnCut`). They kept their hand-written films until
  // phase1460 (owner 2026-12-29: 「必须要用facts 做好这8个」).
  const fundamentals = cityFundamentalsSchema.safeParse(
    opts.fundamentals ?? saved?.fundamentals ?? city.profile,
  );
  if (!fundamentals.success) {
    return { error: 'no_profile', message: 'Run the profile step first.' };
  }

  const pool = await readCityPhotoPool(
    sb,
    run.entity_id,
    city.name,
    (run.step_results.fingerprint as { scenes?: SceneMap } | undefined)?.scenes,
  );
  const highlights = highlightsOf(run.step_results);
  // The places the direction's wanted pictures were found at, by beat.
  const beatPlaces = ((
    run.step_results.shots as { beat_places?: Record<string, string[]> } | undefined
  )?.beat_places ?? {}) as Record<string, string[]>;
  const found = new Set(Object.values(beatPlaces).flat());
  // No photo with a competitor's mark is offered: `plan` refuses one wherever
  // it plays (phase1287), and a line written over it alone would stop the film.
  let places = scriptPlaces(pool, highlights, city.name, found);
  for (const looked = new Set<string>(); ; ) {
    const fresh = places
      .flatMap((p) => p.photos)
      .filter((p) => p.source === 'google_places' && !looked.has(p.id));
    if (fresh.length === 0) break;
    for (const p of fresh) looked.add(p.id);
    const { data } = await sb
      .from('poi_photos')
      .select('id, storage_path')
      .in(
        'id',
        fresh.map((p) => p.id),
      );
    const marked = await stampedOf(sb, data ?? []);
    if (marked.length === 0) break;
    if (!opts.dry) await refuseStamped(sb, marked);
    for (const p of pool) if (marked.includes(p.id)) p.usable = false;
    places = scriptPlaces(pool, highlights, city.name, found);
  }
  // Where each offered photograph was taken from and what it is of
  // (phase1403, `photo-view.ts`): read once and kept on the photograph. What
  // is offered is ordered by it, so a second look reads what the new order
  // brought in.
  let viewsRead = 0;
  for (let pass = 0; pass < 3; pass++) {
    const unread = places
      .flatMap((p) => p.photos.map((ph) => ({ id: ph.id, place: p.name, view: ph.view })))
      .filter((ph) => !ph.view);
    if (unread.length === 0) break;
    const { views, read } = await readViews(sb, unread, {
      town: `${city.name}, ${city.state}`,
      keep: !opts.dry,
    });
    viewsRead += read;
    if (views.size === 0) break;
    for (const p of pool) {
      const view = views.get(p.id);
      if (view) p.view = view;
    }
    places = scriptPlaces(pool, highlights, city.name, found);
  }
  // Not for a trial's run: its film is not the place's (`plan.ts`).
  if (viewsRead > 0 && !opts.dry && !run.step_results.trial) {
    await stamp(sb, { level: 'city', placeId: city.id, runId: run.id, model: VISION_MODEL }, [
      'tag.view',
    ]);
  }
  // Only a pool too small to make a film at all stops the step (phase1022.13 —
  // owner on Lithonia's 18: 「不跳过 有啥拍啥」).
  const offered = places.flatMap((p) => p.photos);
  if (offered.length < MIN_POOL) {
    return {
      error: 'too_few_photos',
      message: `${offered.length} usable photo(s) of ${places.length} place(s) in ${city.name} — too few for any film (${MIN_POOL} at least). Run the fetch steps (Fetch POIs, Fetch Sites, Commons, Homes, School Sites) and Tag & Filter.`,
    };
  }
  const short = (id: string) => id.slice(0, 8);
  const aerials = commuteViews(pool);
  const byShort = new Map([...aerials, ...offered].map((r) => [short(r.id), r]));

  // The orders other cities' films tell their sections in: this one's differs.
  // Another row of the same city is not another city (phase891): a preview
  // copy of a city on show would otherwise be told its own film's order.
  // Each as its script stands now — a draft waiting on /review as much as a
  // film on show (phase1308: the script no longer reaches the row before a pass).
  const usedOrders = ordersToAvoid(
    (await otherCitiesFilms(sb, run.entity_id, city.name)).flatMap((film) => {
      const order = sectionOrder(film.lines);
      return order.length === 5 ? [order.join(' → ')] : [];
    }),
  );

  // The owner's approved direction, when there is one (phase856).
  const story = run.step_results.story as
    | {
        signature?: string;
        highlights?: Array<{ id: string; name: string }>;
        beats?: Array<{
          chapter: string;
          seconds: number;
          say: string;
          highlights: string[];
          shots: string[];
          figures?: DirectionBeat['figures'];
        }>;
      }
    | undefined;
  const nameOfPoi = new Map(pool.map((p) => [p.poiId, p.place]));
  const direction: DirectionBeat[] | undefined = story?.beats?.map((b, i) => ({
    chapter: b.chapter,
    seconds: b.seconds,
    say: b.say,
    places: [
      ...new Set([
        ...b.highlights.flatMap((id) => story.highlights?.find((h) => h.id === id)?.name ?? []),
        ...(beatPlaces[String(i)] ?? []).flatMap((id) => nameOfPoi.get(id) ?? []),
      ]),
    ],
    shots: b.shots,
    figures: b.figures ?? [],
  }));

  const research = (
    run.step_results.agent_research as
      | {
          agents?: {
            gemini_a?: {
              parsed?: {
                narrative_angle?: string;
                context?: {
                  storytelling?: unknown;
                  differentiators?: Array<{ title?: string; fact?: string }>;
                  tradeoffs?: Array<{ fact?: string }>;
                  film_selection?: { three_takeaways?: unknown };
                };
              } | null;
            };
          };
        }
      | undefined
  )?.agents?.gemini_a?.parsed;
  // The city's Facts (phase1403): the film is told from them. A city that has
  // none yet is told as before, from its figures and its places' own facts.
  const living = cityFilmFacts(await readFactsOf(sb, 'city', city.id));
  // Research's telling (phase896), less its pages: what the film tells.
  const context = research?.context;
  // A research from before phase896 has no storytelling: its differences and
  // takeaways are still the telling it can give.
  // A film told from the city's Facts takes neither research's hook and
  // opening (a story of the past, by how they were asked for) nor its
  // trade-offs (the Facts' own are held against their pages).
  const telling =
    context?.storytelling || context?.differentiators?.length
      ? {
          ...(living.length ? {} : ((context.storytelling as object | undefined) ?? {})),
          differs: (context.differentiators ?? []).map((d) => ({ title: d.title, fact: d.fact })),
          takeaways: context.film_selection?.three_takeaways ?? [],
          ...(living.length ? {} : { tradeoffs: (context.tradeoffs ?? []).map((t) => t.fact) }),
        }
      : undefined;

  // What a line may state: the fundamentals, the highlights' facts, and the
  // approved direction's own words.
  // The schools the film cannot show are not offered (phase901).
  const shownFacts = withShownSchools(fundamentals.data, places, city.name);
  const facts = {
    ...shownFacts,
    places: places.flatMap((p) => (p.fact ? [{ place: p.name, fact: p.fact }] : [])),
    ...(direction ? { direction: direction.map((b) => b.say) } : {}),
    ...(telling ? { telling } : {}),
    ...(living.length ? { living: living.map((f) => `${f.line}. ${f.why}`) } : {}),
  };

  // Photos with a Seedance clip already rendered play as it and count toward
  // the three (phase861: the plan refused a script that had not counted them).
  const seedanceReady = new Set<string>();
  const offeredIds = places.flatMap((p) => p.photos.map((ph) => ph.id));
  for (let i = 0; i < offeredIds.length; i += 200) {
    const { data } = await sb
      .from('photo_clips')
      .select('photo_id')
      .in('photo_id', offeredIds.slice(i, i + 200))
      .eq('engine', 'seedance')
      .eq('status', 'ready');
    for (const r of data ?? []) seedanceReady.add(r.photo_id);
  }
  const filmPhotos: FilmPhoto[] = pool.map((p) => ({
    id: p.id,
    poiId: p.poiId,
    poiName: p.place,
    bucket: p.bucket,
    width: p.width,
    height: p.height,
    seedanceReady: seedanceReady.has(p.id),
    ...(p.rejected ? { rejected: p.rejected } : {}),
  }));

  // The names a line may not say: no photo of their own.
  const photoless = highlights
    .filter((h) => !places.some((p) => p.name === h.name))
    .map((h) => h.name);

  // Wide photos with a blank band (a white sky, a black edge) open and close
  // nothing (phase868).
  const blanked = await blankBanded(
    sb,
    openingPhotos(places, new Set(), CLOSING_MIN_PX).map((p) => p.id),
  );

  let problems: string[] = [];
  let last: string | null = null;
  // A call that failed is not a draft that was refused: it is asked again
  // with the same prompt, never told to "fix" the HTTP error (phase1024).
  let callError: string | null = null;
  let attempts = 0;
  for (; attempts < ATTEMPTS; attempts++) {
    const live = places;
    // The film opens on the photograph the views choose (phase1403), where
    // they have been read; the writer is told it.
    const opens = direction ? null : openingByView(live, blanked);
    // The last shot is the city's own wide view, kept back from the writer
    // (phase903); the checks still know it. Never the opening's.
    const closing = direction
      ? null
      : closingReserve(
          live.map((p) => ({ ...p, photos: p.photos.filter((ph) => ph.id !== opens?.photo.id) })),
          blanked,
          city.name,
        );
    const offered = closing
      ? live
          .map((p) => ({ ...p, photos: p.photos.filter((ph) => ph.id !== closing.id) }))
          .filter((p) => p.photos.length > 0)
      : live;
    const asked =
      opts.draft !== undefined && attempts === 0
        ? { ok: true as const, value: opts.draft }
        : await askLong(
            scriptPrompt({
              city: city.name,
              state: city.state,
              facts: shownFacts,
              angle: research?.narrative_angle ?? null,
              signature: saved?.signature ?? null,
              places: offered,
              short,
              usedOrders,
              problems,
              last,
              opening: (cityViews(offered, city.name, blanked).length
                ? cityViews(offered, city.name, blanked)
                : openingPhotos(
                    offered
                      .filter(opensAFilm)
                      .sort(
                        (a, b) => Number(b.priority === 'hero') - Number(a.priority === 'hero'),
                      ),
                    blanked,
                  )
              ).map((p) => short(p.id)),
              cityOpening: cityViews(offered, city.name, blanked).length > 0,
              schools: schoolsRule(offered),
              photoless,
              ...(direction ? { direction } : {}),
              ...(telling ? { telling } : {}),
              ...(living.length ? { living } : {}),
              ...(opens
                ? {
                    openingShot: {
                      id: short(opens.photo.id),
                      description: opens.photo.description,
                      place: opens.place.name,
                    },
                  }
                : {}),
            }),
            // The strongest model writes the film (phase861, and since phase896
            // every film: it sets the sections and their order from the photos):
            // the Codex plan's, as it writes a community's (phase1300).
            {
              model: RESEARCH_CODEX_MODEL,
              label: `script ${run.id}`,
              place: city.name,
            },
          );
    if (!asked.ok) {
      callError = asked.error;
      continue;
    }
    callError = null;
    const draft = asked.value as { spine?: string; signature?: string; lines?: DraftLine[] };
    const offeredShort = new Set([...byShort.keys()]);
    // What can stand for the town: homes from the air, its own views, then
    // its centre and its landmarks, then anywhere but a school, all from outside.
    const outside = (of: (p: ScriptPlace) => boolean) =>
      offered
        .filter((p) => of(p) && p.chapter !== 'schools' && p.bucket !== 'schools')
        .flatMap((p) => p.photos)
        .filter(
          (ph) => ph.score >= STRONG && !/\b(interior|inside|indoor|lobby)\b/i.test(ph.description),
        );
    const spares = [
      ...aerials,
      ...offered.filter((p) => p.general).flatMap((p) => p.photos),
      ...outside((p) => p.chapter === 'downtown' || p.chapter === 'history'),
      ...outside(() => true).sort(
        (a, b) => Number(isWideView(b.description)) - Number(isWideView(a.description)),
      ),
    ].map((ph) => short(ph.id));
    const shownBy = (photo: string) =>
      live.find((p) => !p.general && p.photos.some((ph) => short(ph.id) === photo));
    const placeOfShort = (photo: string) => shownBy(photo)?.poiId;
    // The first and last pictures are put right in code before any check.
    // …and each callout onto its own place's photo (phase901).
    // …no more than three of one place in the film (phase1300), more of a place
    // under a line that holds a still long, none for less than it can be looked at.
    // …in the order the line names their places (phase909), before the ends
    // are settled.
    // …and each card on the shot on screen as its figure is said (phase917),
    // the city's closing view aside (phase1300).
    // …paced like the hand-made films: no years, no repeats, 16 at most
    // (phase948; two in a row allowed since phase971).
    // A draft taken from an earlier run was timed then: its cards have lost
    // their "said" words and would all be dropped by timing them again.
    const timed = opts.draft !== undefined && attempts === 0;
    // …and a section short of its share with more of its places' pictures (phase1437).
    const evenly = (drafted: DraftLine[]) => {
      const filled = fillStills(drafted, offered, short, aerials);
      return fillStills(filled, offered, short, aerials, thinSections(filled));
    };
    let lines = paceCards(
      cardOffClosing(
        (timed
          ? (l: DraftLine[]) => l
          : (l: DraftLine[]) => timeCallouts(l, (photo) => shownBy(photo)?.name, city.name))(
          settleEnds(
            withClosing(
              orderBySaying(
                evenly(
                  commutePictures(
                    unhurried(
                      threeAPlace(
                        withPictures(draft.lines ?? [], offeredShort, spares),
                        placeOfShort,
                      ),
                      1,
                    ),
                    offered,
                    short,
                    aerials,
                  ),
                ),
                live,
                short,
                city.name,
              ),
              closing,
              short,
            ),
            live,
            short,
            blanked,
            city.name,
            opens?.photo,
          ),
        ),
        closing ? short(closing.id) : undefined,
      ),
    );
    // A film past its length loses a line of a three-line section, never the
    // film (phase1022): the draft is not sent back.
    const dropped: string[] = [];
    // Timed as `plan` will time it: no new Seedance clip (phase1430).
    lines = onlyMadeSeedance(lines, filmPhotos);
    while (!direction) {
      const trial = cityProfileSchema.safeParse({
        ...fundamentals.data,
        film: { lines: lines.map((line) => storedLine(line, byShort, city.name, living)) },
      });
      if (!trial.success) break;
      const trialCut = buildCityFilm({ profile: trial.data, photos: filmPhotos });
      if (trialCut.seconds <= MAX_FILM_S) break;
      const drop = lineToDrop(lines);
      if (drop < 0) break;
      dropped.push(
        `line ${drop + 1} ("${(lines[drop]?.say ?? '').slice(0, 60)}…") left out — the film ran ${Math.round(trialCut.seconds)} s, past ${MAX_FILM_S}`,
      );
      lines = lines.filter((_, i) => i !== drop);
    }
    draft.lines = lines;
    last = JSON.stringify(draft);
    // A directed line's chapter is its beat's, set here — never the writer's.
    const beatProblems = direction ? directedBeats(lines, direction) : [];
    if (direction) {
      for (const line of lines) line.chapter = direction[(line.beat ?? 0) - 1]?.chapter;
      if (story?.signature) draft.signature = story.signature;
    }
    const beatOfLine = (n: number) => lines[n - 1]?.beat ?? n;
    problems = [
      ...beatProblems,
      ...placeProblems(lines, live, short, photoless, city.name),
      // An opening the views chose is not held to the word list's "wide".
      ...(opens ? [] : openingProblems(lines, live, short, city.name, blanked)),
      ...closingProblems(lines, live, short, blanked),
      ...cityViewProblems(lines, live, short, city.name),
      ...shapeProblems(
        lines,
        live,
        short,
        direction
          ? {
              // Where the direction itself put the place, or two lines of one
              // section (a Schools beat borrowing the high school the next
              // beat is about).
              mayRepeat: (poiId, a, b) => {
                const listed = (line: number) =>
                  (beatPlaces[String(beatOfLine(line) - 1)] ?? []).includes(poiId);
                const section = (line: number) => {
                  const ch = direction[beatOfLine(line) - 1]?.chapter;
                  return ch ? (sectionOf(ch)?.label ?? ch) : '';
                };
                return (
                  beatOfLine(a) === beatOfLine(b) ||
                  (listed(a) && listed(b)) ||
                  (section(a) !== '' && section(a) === section(b))
                );
              },
            }
          : undefined,
      ),
      ...unnamedPlaces(
        lines,
        live,
        short,
        city.name,
        // A beat's second line goes on from its first.
        new Set(
          lines.flatMap((line, i) =>
            direction && i > 0 && line.beat !== undefined && lines[i - 1]?.beat === line.beat
              ? [i]
              : [],
          ),
        ),
      ),
      ...unknownFigures(lines, facts),
      ...longLines(lines),
      ...commuteFromANeighbourhood(lines, live, city.name),
      ...dropped,
      // A city with nothing to open on is said, not hidden behind its least bad.
      ...(opens?.weak
        ? [
            `no photograph of ${city.name} is fit to open a film on — the least weak is ${short(opens.photo.id)} ("${opens.photo.description.slice(0, 70)}"): it wants a picture of its centre first`,
          ]
        : []),
    ];

    const film = {
      lines: lines.map((line) => storedLine(line, byShort, city.name, living)),
      ...(draft.signature ? { signature: draft.signature.slice(0, 14) } : {}),
    };
    const profile = cityProfileSchema.safeParse({ ...fundamentals.data, film });
    if (!profile.success) {
      problems.push(
        ...profile.error.issues
          .slice(0, 12)
          .map((issue) => `${issue.path.slice(1).join('.')}: ${issue.message}`),
      );
      break;
    }
    problems.push(...chapterProblems(profile.data.film.lines, profile.data.film.signature));
    const order = sectionOrder(profile.data.film.lines).join(' → ');
    if (usedOrders.includes(order)) {
      problems.push(
        `the sections run ${order}, as another city's film does — move whole sections so the order is one no other city uses (the Overview stays first)`,
      );
    }
    const cut = buildCityFilm({ profile: profile.data, photos: filmPhotos });
    problems.push(...cut.problems, ...paceProblems(cut));
    // No check after the draft (phase905 — owner: 「不要再做post check了 just
    // give me the video」): what the rules find is kept as notes for review,
    // and the draft is the film. Only a draft that cannot be a film at all
    // (the schema above) stops the step. The identity check and the fact
    // audit — two more model calls — are gone with the refusals.
    if (problems.length > 0) console.warn(`[script] notes: ${problems.join(' | ')}`);
    const usedPhotos = profile.data.film.lines.flatMap((l) =>
      l.shots.flatMap((s) => byShort.get(s.photo) ?? []),
    );

    const summary = {
      lines: profile.data.film.lines.length,
      shots: cut.shots.length,
      seconds: Math.round(cut.seconds),
      places: new Set(usedPhotos.map((p) => p.poiId)).size,
      order,
      spine: draft.spine ?? null,
      attempts: attempts + 1,
      warnings: cut.warnings,
      // What the rules found, not acted on (phase905).
      notes: problems,
      // The lines as written, for the admin page (phase875): the city's
      // profile holds only the newest run's.
      said: profile.data.film.lines.map((l) => ({
        chapter: l.chapter ?? null,
        say: l.say,
        shots: l.shots.length,
      })),
    };
    if (opts.dry) return { ok: true, dry: true, ...summary, film: profile.data.film };
    // The film is a draft on its run (phase1308, `lib/cities/film-draft.ts`):
    // the city's row takes it when a cut is asked for, after a person's pass.
    await saveStep(sb, run, 'script', { ...summary, film: profile.data.film });
    return { ok: true, ...summary };
  }
  // The draft that did not pass, for the owner's review (phase903).
  if (!opts.dry) {
    await saveStep(sb, run, 'script', {
      error: 'script_refused',
      problems: callError ? [callError] : problems,
      attempts,
      draft: last ? JSON.parse(last) : null,
    });
  }
  return {
    error: 'script_refused',
    message: callError
      ? `the writer's call failed — no draft: ${callError}`
      : `the draft did not pass — stopped for review:\n  ${problems.join('\n  ')}`,
  };
}

/**
 * Which line a film past its length gives up (phase1022): one of a section
 * that has three — the Overview's history or growth, Life's third place —
 * never the first line or the last, the one with the fewest pictures
 * (phase1300: by its cards alone Dawsonville lost its farmers market and kept
 * one photo of a library's front), then the fewest cards, the later of two
 * alike. -1 when every section is down to two. PURE.
 */
export function lineToDrop(lines: readonly DraftLine[]): number {
  const section = (line: DraftLine) => sectionOf(line.chapter ?? '')?.key ?? line.chapter ?? '';
  const count = new Map<string, number>();
  for (const line of lines) count.set(section(line), (count.get(section(line)) ?? 0) + 1);
  const pictures = (line: DraftLine) => line.shots?.length ?? 0;
  const cards = (line: DraftLine) => (line.shots ?? []).filter((sh) => sh.callout).length;
  return (
    lines
      .map((line, i) => ({ line, i }))
      .filter(
        ({ line, i }) => i > 0 && i < lines.length - 1 && (count.get(section(line)) ?? 0) >= 3,
      )
      .sort(
        (a, b) => pictures(a.line) - pictures(b.line) || cards(a.line) - cards(b.line) || b.i - a.i,
      )[0]?.i ?? -1
  );
}

/**
 * Commute lines that say the drive from a neighbourhood (phase1022 — Hoschton:
 * "From wooded multi-acre lots in Deer Creek Farms, downtown Atlanta is about
 * sixty-two minutes"; Dacula: "from neighborhoods like Del Mar Club"). The
 * drive is the city's. A note. PURE.
 */
export function commuteFromANeighbourhood(
  lines: readonly DraftLine[],
  places: readonly ScriptPlace[],
  cityName: string,
): string[] {
  const { words } = placeNamer(places, [], cityName);
  const neighbourhoods = places.filter((p) => p.made && p.chapter === 'homes');
  return lines.flatMap((line, i) => {
    if (line.chapter !== 'commute') return [];
    const said = new Set((line.say ?? '').toLowerCase().split(/[^a-z0-9]+/));
    const named = neighbourhoods.find((p) => {
      const w = words(p.name.replace(/ Community$/, ''));
      return w.length > 0 && w.every((x) => said.has(x));
    });
    return named
      ? [`line ${i + 1} tells the commute from ${named.name} — the drive is the city's`]
      : [];
  });
}

/** Lines over the 26 words the writer aims for — notes, not refusals. PURE. */
export function longLines(lines: readonly { say?: string }[]): string[] {
  return lines.flatMap((line, i) => {
    const words = (line.say ?? '').trim().split(/\s+/).length;
    return words > 26 ? [`line ${i + 1} is ${words} words (the aim is 26)`] : [];
  });
}

/**
 * A written line as the film stores it. The place label is the photo's own
 * place — never the writer's — and left off when the place is the city.
 */
export function storedLine(
  line: DraftLine,
  byShort: ReadonlyMap<string, PoolPhoto>,
  cityName: string,
  /** The city's Facts as the writer was given them: a line's ids are read against these. */
  living: readonly OwnFact[] = [],
) {
  const rests = (line.facts ?? []).flatMap((told) => {
    if (typeof told !== 'string') return [told];
    const f = living.find((_, i) => ownId(i) === told);
    return f ? [{ fact: `${f.line}. ${f.why}`.slice(0, 400), source: f.source }] : [];
  });
  return {
    say: line.say,
    ...(rests.length ? { facts: rests.slice(0, 6) } : {}),
    // A chapter or a fifth shot the film cannot hold is left off, not the
    // film refused (owner 2026-12-11: 「永远不要退稿」).
    chapter: (CITY_FILM_CHAPTERS as readonly string[]).includes(line.chapter ?? '')
      ? line.chapter
      : undefined,
    shots: (line.shots ?? []).slice(0, 4).map((shot) => {
      // A filmed community's gallery place is stored as "<Name> Community".
      const place = (byShort.get(shot.photo ?? '')?.place ?? '').replace(/ Community$/, '');
      // A card the card cannot print ("600,000 sq ft" is 13 characters)
      // is left off, not the film refused (phase948).
      const card = shot.callout ? cityFilmCalloutSchema.safeParse(fitCallout(shot.callout)) : null;
      return {
        photo: shot.photo,
        ...(place && place !== cityName ? { label: place.slice(0, 40) } : {}),
        ...(typeof shot.weight === 'number' ? { weight: shot.weight } : {}),
        ...(shot.seedance === true ? { seedance: true } : {}),
        ...(card?.success ? { callout: card.data } : {}),
      };
    }),
  };
}

/** What `cards` asks with: the lines as they are said, the facts, and the rules of a card. */
export function cardsPrompt(
  lines: ReadonlyArray<{
    say: string;
    shots: ReadonlyArray<{ callout?: { type?: string; big?: unknown } | null }>;
  }>,
  facts: unknown,
): string {
  return `A city film's narration, line by line, with the figure cards each line already shows. A card is a figure printed over the picture while the narration says it.

LINES:
${lines
  .map(
    (l, i) =>
      `${i + 1}. "${l.say}"${l.shots.some((s) => s.callout) ? `  [cards: ${l.shots.flatMap((s) => (s.callout?.type === 'stat' ? [s.callout.big] : [])).join(', ')}]` : ''}`,
  )
  .join('\n')}

FACTS:
${JSON.stringify(facts)}

Give a card for a figure a line says aloud that tells what living there is like — a rank, a price, a share, minutes, a size — that has no card yet. Not every number: never a year, a figure once in the film; a line may carry two. The film's cards follow its sections:
${CARD_KIT}
Each card's exact figure must be in FACTS (a line says it rounded in words; the card prints the exact value from FACTS). A figure FACTS does not hold gets no card. "source" is the source FACTS names for that figure, copied; leave it out when its entry names none — never guess one.

Answer JSON only:
{ "cards": [ { "line": 1, "type": "stat", "big": "the figure, at most 12 characters (\\"$567,100\\", \\"#3\\", \\"1839\\", \\"54 acres\\")", "label": "what it is, at most 64 characters", "source": "who says so, at most 48 characters", "said": "the words of the line that say this figure, copied exactly" } ] }`;
}

/**
 * `cards` (phase936): a card for every figure the film's lines already say,
 * the lines and photos kept as they are. One call names each figure's
 * card from the facts; code keeps only a figure the facts hold, puts it on
 * the shot on screen as it is said, and stores the film again. Then `plan`,
 * `generate`, `assemble` cut it.
 */
export async function runCityCards(sb: TourDb, run: RunRow) {
  if (run.scope.kind !== 'city') {
    return { error: 'not_supported', message: "Cards are a city film's step." };
  }
  const fundamentals = cityFundamentalsSchema.safeParse(
    (run.step_results.profile as { fundamentals?: unknown } | undefined)?.fundamentals,
  );
  const script = await readScript(sb, run);
  if (!script || !fundamentals.success) {
    return { error: 'no_script', message: 'Run the profile and script steps first.' };
  }
  const city = { name: script.name };
  const pool = await readCityPhotoPool(sb, run.entity_id, city.name);
  const places = scriptPlaces(pool, highlightsOf(run.step_results), city.name, new Set());
  const facts = {
    ...withShownSchools(fundamentals.data, places, city.name),
    places: places.flatMap((p) => (p.fact ? [{ place: p.name, fact: p.fact }] : [])),
  };
  const lines = script.film.lines;
  const asked = await askJson(cardsPrompt(lines, facts), {
    label: 'cards',
    place: city.name,
    reasoning: 'low',
  });
  if (!asked.ok) return { error: 'cards_failed', message: asked.error };
  const known = new Set(figuresIn(JSON.stringify(facts)));
  const factsText = JSON.stringify(facts).toLowerCase();
  const answered = ((asked.value as { cards?: unknown[] }).cards ?? []).flatMap((c) => {
    const card = c as Record<string, unknown>;
    const parsed = cityFilmCalloutSchema.safeParse({
      type: 'stat',
      big: card.big,
      label: card.label,
      // A source the facts do not name is a guess (a drive time came back
      // "U.S. Census Bureau"): left off.
      ...(typeof card.source === 'string' && factsText.includes(card.source.toLowerCase())
        ? { source: card.source.slice(0, 48) }
        : {}),
    });
    const line = Number(card.line);
    if (!parsed.success || !Number.isInteger(line) || typeof card.said !== 'string') return [];
    const figures = figuresIn(parsed.data.type === 'stat' ? parsed.data.big : '');
    if (figures.length === 0 || figures.some((n) => !known.has(n))) return [];
    return [{ line, ...parsed.data, said: card.said }];
  });
  const before = lines.flatMap((l) => l.shots.filter((s) => s.callout)).length;
  const film = { ...script.film, lines: paceCards(addCallouts(lines, answered, city.name)) };
  const after = film.lines.flatMap((l) => l.shots.filter((s) => s.callout)).length;
  const next = filmScriptSchema.safeParse(film);
  if (!next.success) {
    return { error: 'cards_refused', message: next.error.issues[0]?.message ?? 'invalid film' };
  }
  await storeScript(sb, run, script.from, next.data);
  const summary = {
    before,
    after,
    offered: answered.length,
    cards: film.lines.flatMap((l, i) =>
      l.shots.flatMap((s) => (s.callout?.type === 'stat' ? [`${i + 1}: ${s.callout.big}`] : [])),
    ),
  };
  await saveStep(sb, run, 'cards', summary);
  return { ok: true, ...summary };
}

/** The largest blank band a photo may have and still open or close a film. */
const MAX_BLANK = 0.12;

/**
 * Which of these photos have a blank band past `MAX_BLANK`, measured by
 * `scripts/admin/blank-bands.py` with the render worker's Python. Without that
 * Python nothing is refused — the opening rules still hold. */
export async function blankBanded(sb: TourDb, ids: readonly string[]): Promise<Set<string>> {
  const py = renderPython();
  if (!py || ids.length === 0) return new Set();
  const { data } = await sb
    .from('poi_photos')
    .select('id, storage_path')
    .in('id', [...ids]);
  const input = (data ?? [])
    .filter((r) => r.storage_path)
    .map((r) =>
      JSON.stringify({
        id: r.id,
        url: sb.storage.from(POI_PHOTO_BUCKET).getPublicUrl(r.storage_path as string).data
          .publicUrl,
      }),
    )
    .join('\n');
  const out = spawnSync(py, [resolve(REPO_ROOT, 'scripts/admin/blank-bands.py')], {
    input,
    encoding: 'utf8',
    maxBuffer: 8 * 1024 * 1024,
    timeout: 5 * 60_000,
  });
  const blank = new Set<string>();
  for (const line of (out.stdout ?? '').split('\n')) {
    if (!line.trim()) continue;
    const row = JSON.parse(line) as { id: string; blank?: number };
    if ((row.blank ?? 0) > MAX_BLANK) blank.add(row.id);
  }
  return blank;
}
