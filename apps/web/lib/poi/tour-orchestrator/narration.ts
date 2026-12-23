/**
 * Timed narration — a script anchored to the cut, not laid over it.
 *
 * The previous approach wrote one continuous paragraph sized to the film's
 * total runtime and let the reader's pace decide where each sentence landed.
 * Measured on Aberdeen, the drift compounded: Halcyon was named 4.6s early,
 * Sims Lake 13.9s early, and by the closing Publix shot the narration was 28.7
 * seconds ahead of the picture — talking about groceries over a park. No
 * amount of rewriting fixes that, because the error is structural: nothing
 * connected a sentence to a shot.
 *
 * So narration is produced as SEGMENTS, each anchored to a run of clips that
 * share a subject, with a word budget derived from that run's real duration.
 * Each segment is synthesised separately and placed at its own start time, so
 * a change to any clip's length moves only that segment. Owner 2026-08-20:
 * "shouldnt we generate tts during planning phase? since it knows what to
 * tell, how long and transition stuff."
 *
 * It also has to stop sounding like a template. Same voice, same opening, same
 * order for every community was the complaint, and the material to fix it was
 * already there and unused: `narrative_angle` is written by the research step
 * and had never been read by anything.
 */

import { askClaude, isClaudeModel } from '@/lib/ai/claude';
import { geminiGenerate } from '@/lib/ai/gemini';
import { TOUR_XFADE_S } from '@/lib/feed/tour-segments';
import { RESEARCH_CODEX_MODEL, isCodexModel, runCodex } from '@/lib/insights/codex';
import {
  ANGLE_BRIEF,
  type InsightAngle,
  type PlaceFact,
  anglesForCommunity,
  filmFacts,
  renderFacts,
} from './insights';
import { NARRATION_WORDS_PER_SECOND } from './pace';
import { SHOP_KINDS } from './scheduler';
import { findSchoolAssignment, stripSchoolAssignment } from './school-language';
import { countWords } from './vo-pass';

/**
 * Codex on the owner's ChatGPT plan since phase1146 (2026-12-22: 「可以」), Neon
 * for the hours before it, Opus before that. A subprocess, so the Mac's only:
 * a plan made on Vercel is still written by Neon.
 */
const NARRATION_MODEL =
  process.env.GEMINI_VO_MODEL ?? (process.env.VERCEL ? 'gemini-4-neon' : RESEARCH_CODEX_MODEL);
const GEMINI_4 = NARRATION_MODEL.startsWith('gemini-4-');

/**
 * Narration covers this share of a section's runtime, not all of it.
 *
 * Some air is right — wall-to-wall speech is exhausting and leaves the pictures
 * nothing to say — but the first cut came back 46% silent, with a 15.9-second
 * hole after the opening line. Owner 2026-08-20: "you can leave some pause, but
 * you definitely dont want 50% pause during the video."
 *
 * Raising this alone would not have fixed it: the opening section allowed 44
 * words and the model wrote 25. The cap was never the constraint, so the prompt
 * carries a FLOOR as well, and asks long sections for more than one sentence.
 *
 * Tuned against measurement rather than feel. The film that followed came back
 * 59% spoken, at a delivered rate of 2.45 words per second — which confirms
 * WORDS_PER_SECOND_FIT, and puts the shortfall entirely in sections written to
 * 60-75% of a cap set at 85%. Owner 2026-08-21 asked for 80%; at 0.92 fill with
 * a 0.85 floor the band works out to 76-89%.
 */
const SECTION_FILL = 0.92;

/** A line must use at least this much of its section's budget. */
const SECTION_MIN_FILL = 0.85;

/** Past this, one sentence cannot carry the section and the prompt says so. */
const MULTI_SENTENCE_SECONDS = 11;

/**
 * A section too short to say anything useful in gets no line at all.
 *
 * 2.0 rather than 2.5 since 2026-08-21: at 2.5 the three two-second sections at
 * the end of the Aberdeen cut were skipped outright, and four of the film's
 * ninety seconds went quiet for no better reason than a threshold. Four words
 * fit in two seconds.
 */
export const MIN_SECTION_SECONDS = 2.0;

/*
 * `TOUR_XFADE_S` (lib/feed/tour-segments): the crossfade between two clips,
 * which the finished film is 15 seconds shorter than the sum of its parts
 * because of.
 *
 * Must match `xfade` in scripts/render-worker/worker.py — that is the timeline
 * audio is actually placed against, and this file's only job is to be right
 * about when a line is spoken.
 *
 * It was missing here, and the error was systematic rather than occasional: a
 * 31-clip cut summing to 90s plays for 75.7s, so every section was budgeted
 * ~17% more time than its footage occupies, and a short one much worse — the
 * two-second Breakfast Bar shot at the end of Bellmoore Park's film is 1.5
 * seconds of screen time. Short sections therefore over-ran by design, each
 * pushing the next later, and the last two lines of that film were spoken on
 * top of each other (owner 2026-08-23: "there is overlap of the tts for last
 * two sentences").
 */

/**
 * When each clip begins, and when the film ends, on the CROSSFADED timeline.
 *
 * Mirrors `clip_start_times` and `crossfade_total` in the render worker. A
 * crossfade overlaps the outgoing clip, so clip i takes over one transition
 * after the offset that introduced it — which makes the first step a full
 * duration and every later one a duration less the fade.
 */
function timeline(clips: NarrationClip[], xfade: number): { starts: number[]; end: number } {
  const starts: number[] = [];
  let t = 0;
  for (const [i, c] of clips.entries()) {
    starts.push(t);
    t += i === 0 ? c.duration_s : c.duration_s - xfade;
  }
  const sum = clips.reduce((a, c) => a + c.duration_s, 0);
  return { starts, end: sum - xfade * Math.max(0, clips.length - 1) };
}

export interface NarrationClip {
  poi_name?: string | null;
  poi_id?: string | null;
  /** The shot's photo — what `standingLines` matches a section by. */
  photo_id?: string | null;
  bucket?: string | null;
  duration_s: number;
  label_distance?: string | null;
  /** The neighborhood's own streets and views, one place in a telling (`tellingStops`). */
  home?: boolean;
  /** Which line of a told film it plays under (`told-script.ts`), whatever place it shows. */
  stop?: number;
}

/** One run of consecutive clips that share a subject. */
export interface NarrationSection {
  index: number;
  /**
   * First and last clip of the run, inclusive. THIS is the anchor.
   *
   * The seconds below are a plan-time estimate and nothing more. The real
   * timeline is only known at assembly, where the worker ffprobes each
   * rendered file and lays them out with 0.5s crossfades — clips come back
   * about half a second longer than planned, which happens to cancel the
   * overlap almost exactly, but "happens to cancel" is not something to place
   * audio on. The worker converts these indices to real seconds the same way
   * it already does for the on-screen place labels.
   */
  startClip: number;
  endClip: number;
  /** Estimated from planned durations. Used for the word budget, not for placement. */
  startS: number;
  endS: number;
  bucket: string;
  /** Distinct place names in this run, in order. */
  places: string[];
  /** Distinct poi ids, so facts can be attached without matching on names. */
  poiIds: string[];
  /** How many words fit, at the VO pass's established pace. */
  wordBudget: number;
}

/**
 * Split the cut into sections at every change of PLACE GROUP.
 *
 * A section is a run of clips sharing a bucket — which, since the scheduler
 * started grouping buckets into chapters, is also a run sharing a subject. The
 * boundaries are therefore the film's own transitions, which is what makes a
 * segment land on the footage it describes.
 */
export function buildSections(
  clips: NarrationClip[],
  xfade: number = TOUR_XFADE_S,
  /** A section a place, whatever its kind — an in-town film (`telling.ts`). */
  byPlace = false,
): NarrationSection[] {
  const sections: NarrationSection[] = [];
  // A section runs until the NEXT one takes the screen, not until its own last
  // clip has finished playing — those differ by exactly one crossfade, and the
  // difference is the room the following line needs.
  const { starts, end } = timeline(clips, xfade);
  for (const [i, c] of clips.entries()) {
    const bucket = c.bucket ?? 'other';
    const last = sections.at(-1);
    const endS = starts[i + 1] ?? end;
    const before = clips[i - 1];
    const together =
      c.stop !== undefined
        ? before?.stop === c.stop
        : last?.bucket === bucket &&
          (!byPlace || before?.poi_id === c.poi_id || Boolean(before?.home && c.home));
    if (last && together) {
      last.endClip = i;
      last.endS = endS;
      if (c.poi_name && !last.places.includes(c.poi_name)) last.places.push(c.poi_name);
      if (c.poi_id && !last.poiIds.includes(c.poi_id)) last.poiIds.push(c.poi_id);
    } else {
      sections.push({
        index: sections.length,
        startClip: i,
        endClip: i,
        startS: starts[i] ?? 0,
        endS,
        bucket,
        places: c.poi_name ? [c.poi_name] : [],
        poiIds: c.poi_id ? [c.poi_id] : [],
        wordBudget: 0,
      });
    }
  }
  for (const s of sections) {
    s.wordBudget = Math.max(
      0,
      Math.floor((s.endS - s.startS) * SECTION_FILL * NARRATION_WORDS_PER_SECOND),
      // One shot of one place still gets a sentence: the shot is then held for
      // it (`roomForLines`).
      byPlace ? PLACE_LINE_WORDS : 0,
    );
  }
  return sections;
}

/** Words a line about one place may take, however short its shot was planned. */
const PLACE_LINE_WORDS = 14;
const PLACE_LINE_MIN = 6;

/**
 * Below this, a section is one place for a few seconds — room for a handful of
 * words and nothing to say in them. St Marlo's cut closed on four of them
 * (Publix, H Mart, Patel Brothers, the hospital), and the script came back
 * "Patel Brothers shows glass." and "Emory Johns Creek Hospital blends brick."
 * (phase366.12).
 */
export const SHORT_SECTION_SECONDS = 6;

/**
 * Runs of short sections spoken as one: a line that can name the groceries and
 * the hospital together instead of four fragments. A short section between two
 * long ones stays as it is. PURE.
 */
export function mergeShortSections(sections: NarrationSection[]): NarrationSection[] {
  // Schools are never folded in: they carry their own rules, and merged with a
  // gym and a library they came back "Onelife Fitness and Sharon Forks Library
  // anchor brick Haw Creek Elementary and South Forsyth High" (Windermere).
  const short = (s: NarrationSection) =>
    s.endS - s.startS < SHORT_SECTION_SECONDS && s.bucket !== 'schools';
  const out: NarrationSection[] = [];
  for (const s of sections) {
    const last = out.at(-1);
    const lastRun = last && last.endClip + 1 === s.startClip ? last : undefined;
    if (lastRun && short(s) && (short(lastRun) || lastRun.bucket.includes(' + '))) {
      const merged = lastRun.bucket.split(' + ');
      if (!merged.includes(s.bucket)) merged.push(s.bucket);
      lastRun.bucket = merged.join(' + ');
      lastRun.endClip = s.endClip;
      lastRun.endS = s.endS;
      for (const p of s.places) if (!lastRun.places.includes(p)) lastRun.places.push(p);
      for (const id of s.poiIds) if (!lastRun.poiIds.includes(id)) lastRun.poiIds.push(id);
      lastRun.wordBudget = Math.max(
        0,
        Math.floor((lastRun.endS - lastRun.startS) * SECTION_FILL * NARRATION_WORDS_PER_SECOND),
      );
      continue;
    }
    out.push({ ...s, places: [...s.places], poiIds: [...s.poiIds], index: out.length });
  }
  return out;
}

export interface NarrationContext {
  communityName: string;
  /** What the film is of — a city film (phase318) is told as a city. */
  placeKind?: 'community' | 'city';
  city: string | null;
  state: string | null;
  /** The research step's one-line take. Unused before 2026-08-20. */
  narrativeAngle?: string | null;
  /**
   * The story this film tells (`story.ts`, phase673) — what the lines build
   * toward. Chosen from the community's facts, so it is not the same for every
   * community the way the prompt's structure is.
   */
  story?: string | null;
  /** Community id — seeds the angle rotation. Falls back to the name. */
  seed?: string;
  /** A line a place (`telling.ts`): `story` is then the whole of how it is told. */
  byPlace?: boolean;
  /** What we know about each place, keyed by poi id. */
  facts?: Record<string, PlaceFact>;
  /** Which kinds of insight this film leans on. */
  angles?: InsightAngle[];
  /**
   * `communities.narration_voice` — the owner's own pick for this community.
   * Beats the automatic choice, and no re-run overwrites it.
   */
  voiceOverride?: string | null;
  /**
   * Schools near the community that the film has no picture of (phase837):
   * Google has none and the school's own site gave none either. A buyer hears
   * them instead (owner 2026-12-09: 「如果实在没有照片就先在介绍里说一下 至少
   * buyer可以听到」).
   */
  unseenSchools?: Array<{ name: string; miles: number }>;
  /**
   * The chains near the community (phase1065): a film shows only the places
   * that are particular to it, and the everyday chains are said in passing
   * (owner 2026-12-18: 「可以一句带过周边的连锁便民服务 但是镜头里展示的要
   * unique」). Brand names, nearest store's distance.
   */
  unseenChains?: Array<{ name: string; miles: number }>;
  sections: NarrationSection[];
  /**
   * Sections whose line already stands (`standingLines`): section index → its
   * words, or null where it was left silent. Only the other sections are
   * written.
   */
  kept?: ReadonlyMap<number, string | null>;
}

/** Words a line needs before a clause about the chains fits inside it. */
const CHAIN_CLAUSE_ROOM = 14;

/**
 * The line that says the chains (phase1065.2). PURE.
 *
 * Left to the writer, the clause landed wherever the shops were, however short
 * the section: West Highlands' four-second close came back "Ponce City Market,
 * Grove Park Recreation Center, Publix, Ace, and USPS." So the line is chosen
 * here: the longest line over shops that has room for a sentence, else the
 * longest line over the surroundings. Never the community's own act, and never
 * the schools — their line has its own rules and its own list to carry.
 */
export function chainSection(sections: readonly NarrationSection[]): NarrationSection | undefined {
  const kinds = (s: NarrationSection) => s.bucket.split(' + ');
  const around = sections.filter(
    (s) => !kinds(s).includes('schools') && kinds(s).some((k) => k !== 'amenities'),
  );
  const longest = (list: readonly NarrationSection[]) =>
    list.reduce<NarrationSection | undefined>(
      (best, s) => (!best || s.wordBudget > best.wordBudget ? s : best),
      undefined,
    );
  return (
    longest(
      around.filter(
        (s) => s.wordBudget >= CHAIN_CLAUSE_ROOM && kinds(s).some((k) => SHOP_KINDS.has(k)),
      ),
    ) ?? longest(around)
  );
}

/**
 * The prompt. Structure is fixed; VOICE is not.
 *
 * The opening instruction deliberately refuses the "<Name> sits in <City>"
 * formula the old script defaulted to, and hands the model the community's own
 * angle to open from instead — so a lakeside community can open on water and a
 * school-heavy one on the morning run.
 */
export function buildNarrationPrompt(ctx: NarrationContext): string {
  const where = [ctx.city, ctx.state].filter(Boolean).join(', ');
  const facts = ctx.facts ?? {};
  const kept = ctx.kept ?? new Map<number, string | null>();
  const chainLine = ctx.unseenChains?.length
    ? chainSection(ctx.sections.filter((s) => !kept.has(s.index)))
    : undefined;
  const timeline = ctx.sections
    .map((s) => {
      const secs = s.endS - s.startS;
      const min = ctx.byPlace ? PLACE_LINE_MIN : Math.floor(s.wordBudget * SECTION_MIN_FILL);
      const ask =
        secs >= MULTI_SENTENCE_SECONDS
          ? ` — needs ${secs >= 20 ? 'three sentences' : 'two sentences'}`
          : '';
      const head = `  ${s.index}. ${s.startS.toFixed(1)}–${s.endS.toFixed(1)}s (${secs.toFixed(1)}s, ${min}-${s.wordBudget} words${ask}) — ${s.bucket}: ${s.places.join(', ') || '(unnamed)'}${s === chainLine ? ' — THE CHAINS NEARBY ARE SAID IN THIS LINE' : ''}`;
      // The facts, indented under the section. This is the whole difference
      // between a line that captions the picture and one that tells you
      // something: before this, the model had nothing but the name.
      if (kept.has(s.index)) {
        const line = kept.get(s.index);
        return `${head}\n     ALREADY SPOKEN — ${line ? `stays word for word: "${line}"` : 'stays silent'}`;
      }
      const known = s.poiIds.map((id) => facts[id]).filter((f): f is PlaceFact => !!f);
      return known.length > 0 ? `${head}\n${renderFacts(known)}` : head;
    })
    .join('\n');
  const recut =
    kept.size > 0
      ? `\nTHIS FILM IS BEING RE-CUT, NOT RE-WRITTEN. The sections marked ALREADY SPOKEN
are recorded and stay exactly as they are: do not return them, and do not
repeat what they say. Write lines ONLY for the other sections — they hold new
shots — so that each new line belongs with the lines around it, in the same
voice. Every rule below applies to the lines you write.\n`
      : '';

  const angles = ctx.angles ?? [];
  const noun = ctx.placeKind ?? 'community';
  const allFacts = Object.values(facts);
  const overall = allFacts.length > 0 ? filmFacts(allFacts) : [];

  return `Write the spoken narration for a ${ctx.sections.at(-1)?.endS.toFixed(0)}-second video tour of ${ctx.communityName}${where ? `, ${where}` : ''}.

${ctx.narrativeAngle ? `What defines this place, in the researcher's words: "${ctx.narrativeAngle}"\n` : ''}${ctx.unseenSchools?.length ? `SCHOOLS WITH NO PICTURE IN THE FILM: ${ctx.unseenSchools.map((s) => `${s.name} (${s.miles.toFixed(1)} mi)`).join('; ')}. Name every one of them, ${ctx.byPlace ? 'without its distance' : 'with its distance'}, in one of the lines — a buyer must hear them even though no shot shows them. Keep to that line's word budget.\n` : ''}${ctx.unseenChains?.length ? `CHAINS NEARBY, NOT IN THE FILM: ${ctx.unseenChains.map((c) => `${c.name} (${c.miles.toFixed(1)} mi)`).join('; ')}. The film shows only what is particular to this place, so no shot shows these. Say them ONCE, in ${chainLine ? `line ${chainLine.index}` : 'the last line'}: a short clause of a full sentence, after what that line says of the places on screen, telling the buyer the everyday errands are close and naming these chains — in your own words, not a stock phrase. Their names as written here, no distance for each. Never a bare list of names, never strung onto the names of the places on screen, never a line of their own, and in no other line. Keep to that line's word budget.\n` : ''}${ctx.story ? `${ctx.story}\nEvery line builds toward this. It decides what the first and last lines say.\n` : ''}
The film is already cut. Here is what is on screen, when — with what we know
about each place under it:

${timeline}
${recut}${
  overall.length > 0
    ? `\nTrue of the film as a whole:\n${overall.map((f) => `  · ${f}`).join('\n')}\n`
    : ''
}${
  angles.length > 0
    ? `\nLEAN ON THESE. Not every line, but this film is about these things as much
as it is about the pictures. Weave them in; do not list them.\n\n${angles
        .map((a) => ANGLE_BRIEF[a])
        .join('\n\n')}\n`
    : ''
}
Write ONE line per section. Each line is spoken while those exact shots are on
screen, so it must be about THOSE places — never the next ones, never the last.

This is a STORY, not a caption track. The lines are heard in order by one
person, so they have to build. Before writing, decide what this tour is
actually saying about this place — then let each line carry a piece of it.

BANNED, because they turn narration into a brochure:
  "offers", "features", "provides", "boasts", "is home to", "enjoy",
  "nestled", "conveniently located", "a variety of", "something for everyone"
If a line still works with the place name swapped out, it is not about this
place. Rewrite it.

RULES
- Every section has a word RANGE. Land inside it. Under the minimum leaves
  silence over moving pictures; over the cap runs into the next section.
- A long section is several shots of several places. Say something about more
  than one of them.
- When a line names several places, name them in the order they appear in the
  section — the viewer sees the first one first.
- Open from what makes this ${noun} specific — but do not quote the
  researcher's sentence back. Never "<Name> sits in
  <City>": it fits every ${noun}, which is why it is wrong for this one.
- WHAT THIS PLACE IS KNOWN FOR GOES IN AN EARLY LINE. The researcher read the
  place's own pages: when the sentence names what sets it apart — a film studio
  next door, a working farm, a Tudor village, a gate — say that thing, in your
  words, before any pool or court. A viewer who hears only "pool, tennis,
  playground" has heard every ${noun}. Take nothing else from it: no number,
  price, ranking, award, builder or material, and nothing about who lives here.
- Name the ${noun} once, early. After that, say "here".
- Never place the ${noun} "by", "near", "beside" or "next to" a place more than
  half a mile away — "Arbors at Richland Creek starts by The Bowl" put a 2-mile drive
  next door.
- Never say two places are near, beside or next to EACH OTHER, or that one
  "leads to" another: the distances given are from the ${noun}, not between
  places. "Johns Creek Elementary sits near Lambert High" was a guess.
- No compass directions — north, south, east, west, uphill, downstream. You
  are not given bearings; "Farther south, Lanierland Park" was east.
- When the first section is a place OUTSIDE the ${noun}, do not open as if
  it were inside it. "At Settingdown Farms, morning mist drifts over
  Charleston Park" put a park 3.7 miles away in the neighbourhood. Name the
  place and how far it is, or name the ${noun} in its own sentence.
- Concrete nouns, real detail. "The courts stay busy past dusk" beats "tennis
  courts are available".
- USE THE FACTS — what the place is, what it looks like, what it is known
  for. Don't recite them, but let at least half the lines rest on something
  real. Only the facts given above: never invent a distance, a count or an
  amenity.
- SAY ONLY WHAT IS GIVEN. Each place lists what its shots show ("on screen").
  A detail that is neither in the facts nor on screen — a creek's name, a menu
  item, a drink on tap, a lawn the picture does not show — is invented. Leave
  it out.
- A building's brick, glass or stone is not a line. Say what the place is —
  each place's kind is given after its name — and what it is for.
      NO  — "Patel Brothers fronts glass." "The hospital stands in brick."
- NO RATINGS, NO REVIEW COUNTS. How many people reviewed a place says nothing
  a buyer can see; "Nearly seven hundred reviews praise The Bowl" is a wasted
  line.
- DISTANCE EARNS ITS PLACE — how far the school is, whether you can walk out
  for coffee. But it is the easiest fact to reach for, because every place has
  one, and it crowds the others out. Ration it:
    · At most a QUARTER of the lines may carry a distance.
    · Never two lines running.
    · Never as the whole of a line — it qualifies something you have already
      said about the place.
    · Say it the way a person would, not the way a map would.
    · A distance that covers several places ("four parks within two miles")
      must be at least the FARTHEST of them, rounded up — 2.2 miles is not
      "within two miles".
    · Under about ten words there is no room for both, and a distance is what
      fits when nothing else will — which is why those sections keep coming
      back as "Life Time fitness is under a mile". Say what the place IS —
      a gym, a pond with a boardwalk, a taco counter — from the facts.
      YES — "Bell-Boles Park is a mile of shaded trail, close enough to walk."
      NO  — "Life Time sits under a mile from home."
      NO  — "Drive six miles to Newtown Dog Park."
- A line that only says a place exists is worse than no line. If you have
  nothing to say about somewhere, omit that section and let the pictures run.
- SCHOOLS: describe the PLACE, never anyone going to it. Name them, say where
  they sit, describe the campus. Nothing about attendance, zoning, enrolment,
  morning routines, the school run, or which school leads to which — a line
  that makes one of those claims is deleted rather than reworded, leaving the
  shot silent.
      YES — "Sharon Elementary, Riverwatch Middle and Lambert High sit within a
             few miles, low brick campuses behind their ball fields."
      NO  — "Morning routines flow toward Sharon Elementary."
  No ratings for schools: a quality claim needs a source that is not us.
- No claims about who lives here, or who would like it.
- Every line is made of full sentences, each with a verb that says something.
  A name on its own ("Bear Creek Middle School.") and a string of names that
  "anchor the week" or "sit close" are not lines: pick the one or two worth
  saying and say what they are.
- Vary sentence length. The last line should land, not trail off.

OUTPUT — JSON only, no fences:
{"lines": [{"index": 0, "text": "..."}, ...]}
Omit a section entirely rather than padding it.`;
}

export interface NarrationSegment {
  index: number;
  /** The clips this line is spoken over. The worker places audio from these. */
  startClip: number;
  endClip: number;
  /** Plan-time estimate, for review in the admin table. Not the placement. */
  startS: number;
  endS: number;
  text: string;
  words: number;
  /** Trimmed because it exceeded the section's budget. */
  trimmed: boolean;
}

/**
 * Validate the model's lines against the sections they claim.
 *
 * Everything here is enforced rather than trusted: the school-assignment rule
 * gets past prompts (it is enforced twice elsewhere for the same reason), and a
 * line over budget is a line that runs into the next section's footage — the
 * exact failure this module exists to prevent.
 */
export function parseNarration(
  raw: string,
  sections: NarrationSection[],
  /** The chains the script was asked to say once, and in which line (`chainSection`). */
  chains: { names: readonly string[]; line?: number } = { names: [] },
): { segments: NarrationSegment[]; warnings: string[] } {
  const warnings: string[] = [];
  const start = raw.indexOf('{');
  const end = raw.lastIndexOf('}');
  if (start < 0 || end <= start) return { segments: [], warnings: ['no JSON in response'] };

  let parsed: { lines?: Array<{ index?: number; text?: string }> };
  try {
    parsed = JSON.parse(raw.slice(start, end + 1));
  } catch {
    return { segments: [], warnings: ['unparseable JSON'] };
  }

  const byIndex = new Map(sections.map((s) => [s.index, s]));
  const segments: NarrationSegment[] = [];
  for (const line of parsed.lines ?? []) {
    const section = typeof line.index === 'number' ? byIndex.get(line.index) : undefined;
    if (!section || typeof line.text !== 'string') continue;
    if (section.endS - section.startS < MIN_SECTION_SECONDS) continue;

    const cleaned = stripSchoolAssignment(line.text.trim());
    if (cleaned.codes.length > 0) {
      warnings.push(`section ${section.index}: school-assignment (${cleaned.codes.join(', ')})`);
    }
    let text = cleaned.text.trim();
    if (!text) continue;

    // Over budget: drop whole sentences from the end, so what remains is still
    // speakable.
    //
    // And if NOTHING whole fits, drop the line rather than clipping a word.
    // The fallback used to be `slice(0, wordBudget)`, which guillotines a
    // single long sentence mid-clause and hands the result to the TTS: "Further
    // out, H Mart stands as a massive specialty", spoken exactly like that.
    // A fragment is not a shorter line, it is a broken one, and the section's
    // clips play under silence perfectly well — the prompt already tells the
    // model to omit a section rather than pad it, and this is the same
    // judgement applied to overflow.
    //
    // A HAIR over is kept whole. The budget is already 92% of the section
    // (SECTION_FILL), so a word or two past it eats deliberate air rather than
    // the next section — and losing "Walk dogs at Caney Creek." from a
    // two-second shot because it is one word long is the silence this pipeline
    // spent a fix getting rid of.
    const slack = section.wordBudget + Math.max(1, Math.round(section.wordBudget * 0.15));
    let trimmed = false;
    while (countWords(text) > slack) {
      const cut = text.replace(/(^|\s)[^.!?]*[.!?]\s*$/, '').trim();
      if (!cut || cut === text) {
        text = '';
        break;
      }
      text = cut;
      trimmed = true;
    }
    if (!text) {
      warnings.push(
        `section ${section.index}: dropped — no whole sentence fits ${section.wordBudget} words`,
      );
      continue;
    }
    if (trimmed) warnings.push(`section ${section.index}: trimmed to ${section.wordBudget} words`);

    segments.push({
      index: section.index,
      startClip: section.startClip,
      endClip: section.endClip,
      startS: section.startS,
      endS: section.endS,
      text,
      words: countWords(text),
      trimmed,
    });
  }
  segments.sort((a, b) => a.startS - b.startS);

  // A late safety net, matching the one the VO pass keeps: the strip above
  // works sentence by sentence and a rewritten line can still carry the
  // phrasing across a sentence boundary.
  for (const seg of segments) {
    const codes = findSchoolAssignment(seg.text);
    if (codes.length > 0) warnings.push(`section ${seg.index}: RESIDUAL school-assignment`);
  }

  // Measured, not hoped for. A prompt is a request; this is the only thing that
  // says whether it was honoured. Across the three films that prompted the rule
  // the figure was 19 of 30 (owner 2026-08-23: "too many miles related
  // information … narrative should not too much focus on it").
  //
  // The prompt asks for a QUARTER and this fires past a THIRD, deliberately.
  // The model tracks whatever number the prompt names — measured at 3/10 for
  // "a third" and 2/10 for "a quarter", three runs each, no variation — so a
  // warning set at the cap itself would fire on every good script. The gap is
  // the tolerance band. To make films less distance-forward, lower the number
  // in the prompt; that is the lever, not more words.
  //
  // A warning, never a rejection: a script that leans on distance is still a
  // script, and dropping it would leave a silent film over a stylistic call.
  const heavy = segments.filter((seg) => mentionsDistance(seg.text)).length;
  if (segments.length >= 3 && heavy * 3 > segments.length) {
    warnings.push(
      `distance-heavy: ${heavy} of ${segments.length} lines mention how far something is`,
    );
  }

  // The chains are asked for once, in a line chosen for them (phase1065.2) —
  // counted for the same reason.
  if (chains.names.length > 0) {
    const brands = chains.names.map((c) => c.toLowerCase().replace(/^the /, ''));
    const said = segments
      .filter((seg) => {
        const text = seg.text.toLowerCase().replace(/’/g, "'");
        return brands.some((b) => text.includes(b));
      })
      .map((seg) => seg.index);
    if (said.length !== 1) {
      warnings.push(`chains: named in ${said.length} lines, asked for one`);
    } else if (chains.line !== undefined && said[0] !== chains.line) {
      warnings.push(`chains: named in line ${said[0]}, asked for line ${chains.line}`);
    }
  }
  return { segments, warnings };
}

/**
 * Does this line tell you how far away something is? PURE.
 *
 * Deliberately broad — drive times count, and so does "just up the road". The
 * point is to measure how often the script reaches for the same move, and a
 * pattern that only caught the decimal form would report a clean sheet on
 * "Find H Mart just one mile down the road."
 */
export function mentionsDistance(text: string): boolean {
  return (
    /\b(\d+(\.\d+)?|a|one|two|three|four|five|six|seven|eight|nine|ten|half)[\s-]+(mile|miles|mi|minute|minutes|min)\b/i.test(
      text,
    ) ||
    /\b(miles?|minutes?)\s+(away|out|down|from|east|west|north|south)\b/i.test(text) ||
    /\b(walk|walking|drive|driving)\s+(to|less than|under|just)\b/i.test(text) ||
    /\b(down the road|up the road|steps away|within .{0,12}(mile|minute))\b/i.test(text)
  );
}

/**
 * Every prebuilt voice the Gemini TTS models offer, with Google's own
 * one-word descriptor. Thirty of them; the pipeline used five.
 *
 * The whole catalogue is exposed so the admin dropdown can offer it — a voice
 * we would not pick automatically is still a voice the owner may want for one
 * community. `AUTO_VOICE_POOL` below is the narrower set anything picks FROM.
 */
export const VOICE_CATALOGUE: ReadonlyArray<{ id: string; character: string }> = [
  { id: 'Achernar', character: 'Soft' },
  { id: 'Achird', character: 'Friendly' },
  { id: 'Algenib', character: 'Gravelly' },
  { id: 'Algieba', character: 'Smooth' },
  { id: 'Alnilam', character: 'Firm' },
  { id: 'Aoede', character: 'Breezy' },
  { id: 'Autonoe', character: 'Bright' },
  { id: 'Callirrhoe', character: 'Easy-going' },
  { id: 'Charon', character: 'Informative' },
  { id: 'Despina', character: 'Smooth' },
  { id: 'Enceladus', character: 'Breathy' },
  { id: 'Erinome', character: 'Clear' },
  { id: 'Fenrir', character: 'Excitable' },
  { id: 'Gacrux', character: 'Mature' },
  { id: 'Iapetus', character: 'Clear' },
  { id: 'Kore', character: 'Firm' },
  { id: 'Laomedeia', character: 'Upbeat' },
  { id: 'Leda', character: 'Youthful' },
  { id: 'Orus', character: 'Firm' },
  { id: 'Puck', character: 'Upbeat' },
  { id: 'Pulcherrima', character: 'Forward' },
  { id: 'Rasalgethi', character: 'Informative' },
  { id: 'Sadachbia', character: 'Lively' },
  { id: 'Sadaltager', character: 'Knowledgeable' },
  { id: 'Schedar', character: 'Even' },
  { id: 'Sulafat', character: 'Warm' },
  { id: 'Umbriel', character: 'Easy-going' },
  { id: 'Vindemiatrix', character: 'Gentle' },
  { id: 'Zephyr', character: 'Bright' },
  { id: 'Zubenelgenubi', character: 'Casual' },
];

export const VOICE_IDS: ReadonlySet<string> = new Set(VOICE_CATALOGUE.map((v) => v.id));

/**
 * The voices automatic selection draws from.
 *
 * Not all thirty. A property film is read by someone telling you about a
 * place, so Excitable, Gravelly, Breathy, Forward, Lively and Youthful are
 * left out of the automatic pool — they are still selectable by hand, because
 * "wrong for the format in general" is not the same as "wrong for this one".
 */
export const AUTO_VOICE_POOL: readonly string[] = [
  'Achernar',
  'Achird',
  'Algieba',
  'Alnilam',
  'Aoede',
  'Autonoe',
  'Callirrhoe',
  'Charon',
  'Despina',
  'Erinome',
  'Gacrux',
  'Iapetus',
  'Kore',
  'Laomedeia',
  'Orus',
  'Puck',
  'Rasalgethi',
  'Sadaltager',
  'Schedar',
  'Sulafat',
  'Umbriel',
  'Vindemiatrix',
  'Zephyr',
  'Zubenelgenubi',
];

export interface NarrationResult {
  segments: NarrationSegment[];
  sections: NarrationSection[];
  voice: string;
  /** The insight angles this script was asked to lean on. */
  angles: InsightAngle[];
  warnings: string[];
  ok: boolean;
  error?: string;
  /** Sections whose line stood as it was (`standingLines`); absent when none did. */
  kept?: number;
}

/** A film's script as it stands: the cut it was written for, and its lines. */
export interface StandingScript {
  /** The photos of that cut, in film order. */
  photoIds: readonly string[];
  /** In a told film, the line each of them plays under (`NarrationClip.stop`). */
  stops?: ReadonlyArray<number | undefined>;
  /** Its sections — clip ranges into `photoIds`. */
  sections: ReadonlyArray<{ index: number; startClip: number; endClip: number }>;
  /** Its lines, by section index; a section with none was left silent. */
  segments: ReadonlyArray<{ index: number; text: string }>;
  voice: string;
}

/**
 * The script a run's last plan wrote (`step_results.photos`), or undefined when
 * it has none to keep. PURE.
 */
export function standingScriptOf(photosStep: unknown): StandingScript | undefined {
  const step = photosStep as {
    shots?: Array<{ photo_id?: string | null; stop?: number }>;
    narration?: {
      sections?: Array<{ index: number; startClip: number; endClip: number }>;
      segments?: Array<{ index: number; text: string }>;
      voice?: string;
    };
  } | null;
  const n = step?.narration;
  if (!step?.shots?.length || !n?.sections?.length || !n.voice) return undefined;
  return {
    photoIds: step.shots.map((s) => s.photo_id ?? ''),
    stops: step.shots.map((s) => s.stop),
    sections: n.sections,
    segments: n.segments ?? [],
    voice: n.voice,
  };
}

/**
 * The lines that stand when a film is cut again (phase1069.4). PURE.
 *
 * Owner 2026-12-20: 「如果有变化 能只对那一个模块的视频 编排 配音变动但是不
 * 改变其它部分吗」. A section of the new cut that shows exactly the photos, in
 * the same order, of a section of the cut the script was written for keeps
 * that section's line word for word — or its silence — and so its recording
 * (the worker reads a line voiced before back by its words, phase594). Returns
 * section index → words, null for a silent one; a section not in it is new.
 *
 * A told film's line is about its place, not its picture (phase1146): it stands
 * while the place is in the film, whichever picture of it plays.
 */
export function standingLines(
  sections: readonly NarrationSection[],
  clips: readonly NarrationClip[],
  standing: StandingScript,
): Map<number, string | null> {
  const before = new Map<string, string | null>();
  for (const s of standing.sections) {
    const ids = standing.photoIds.slice(s.startClip, s.endClip + 1);
    if (ids.length === 0 || ids.some((id) => !id)) continue;
    const line = standing.segments.find((g) => g.index === s.index)?.text ?? null;
    const stop = standing.stops?.[s.startClip];
    before.set(stop === undefined ? ids.join() : `stop ${stop}`, line);
  }
  const kept = new Map<number, string | null>();
  for (const s of sections) {
    const ids = clips.slice(s.startClip, s.endClip + 1).map((c) => c.photo_id ?? '');
    if (ids.some((id) => !id)) continue;
    const stop = clips[s.startClip]?.stop;
    const key = stop === undefined ? ids.join() : `stop ${stop}`;
    if (before.has(key)) kept.set(s.index, before.get(key) ?? null);
  }
  return kept;
}

/**
 * Write the narration for a planned cut.
 *
 * Called from `runPlan`, because that is where the shot list — what is shown,
 * in what order, for how long — first exists. Everything the script needs to
 * be in sync is known at that moment and nowhere earlier (owner 2026-08-20:
 * "shouldnt we generate tts during planning phase? since it knows what to
 * tell, how long and transition stuff").
 *
 * Temperature 1.1: three takes were compared side by side against the Aberdeen
 * cut and the owner picked the loosest one. The lower settings stayed closer
 * to the shot list and read like an inventory of it.
 *
 * A failure here returns no segments rather than throwing. A tour with music
 * and no narration is the product as it shipped last week; a plan step that
 * dies on a text-generation call is a regression.
 */
export async function runNarration(
  clips: NarrationClip[],
  ctx: Omit<NarrationContext, 'sections' | 'kept'>,
  /** The script the film has now: its unchanged sections keep their lines. */
  standing?: StandingScript,
): Promise<NarrationResult> {
  const sections = ctx.byPlace
    ? buildSections(clips, TOUR_XFADE_S, true)
    : mergeShortSections(buildSections(clips));
  const kept = standing ? standingLines(sections, clips, standing) : new Map<number, string>();
  // Seeded on the community's id where we have one — a rename must not change
  // the narrator. Falls back to the name for callers that pass no seed. Lines
  // that stand keep the voice they were recorded in.
  const voice =
    standing && kept.size > 0
      ? standing.voice
      : voiceForCommunity(
          ctx.seed ?? ctx.communityName,
          sections.map((s) => s.bucket),
          ctx.voiceOverride,
        );
  // Which insight angles this film leans on, seeded so a community keeps its
  // own emphasis while two communities differ.
  // Not in a telling: the angles are distances and counts (`insights.ts`).
  const angles =
    ctx.angles ?? (ctx.byPlace ? [] : anglesForCommunity(ctx.seed ?? ctx.communityName));
  const base = { segments: [], sections, voice, angles, warnings: [] };

  if (sections.length === 0) return { ...base, ok: true };
  const keptSegments: NarrationSegment[] = sections.flatMap((s) => {
    const text = kept.get(s.index);
    return text
      ? [
          {
            index: s.index,
            startClip: s.startClip,
            endClip: s.endClip,
            startS: s.startS,
            endS: s.endS,
            text,
            words: countWords(text),
            trimmed: false,
          },
        ]
      : [];
  });
  const toWrite = sections.filter((s) => !kept.has(s.index));
  const keptNote = kept.size > 0 ? { kept: kept.size } : {};
  // Nothing new on screen: nothing to write, and no call.
  if (toWrite.length === 0) {
    return { ...base, segments: keptSegments, ok: true, ...keptNote };
  }
  // What a standing line already says is not asked for again: the chains are
  // said once in a film, and a school with no picture once.
  const said = keptSegments.map((g) => g.text.toLowerCase()).join('\n');
  const named = (name: string) => said.includes(name.toLowerCase().replace(/^the /, ''));
  const unseenChains = (ctx.unseenChains ?? []).some((c) => named(c.name)) ? [] : ctx.unseenChains;
  const unseenSchools = ctx.unseenSchools?.filter((sc) => !named(sc.name));
  const prompt = buildNarrationPrompt({
    ...ctx,
    unseenChains,
    unseenSchools,
    sections,
    angles,
    kept,
  });
  const chains = {
    names: (unseenChains ?? []).map((c) => c.name),
    line: chainSection(toWrite)?.index,
  };
  /** The new lines with the standing ones, or null when the answer was no script at all. */
  const joined = (
    parsed: ReturnType<typeof parseNarration>,
  ): Omit<NarrationResult, 'ok'> | null => {
    const failed =
      parsed.warnings[0] === 'no JSON in response' || parsed.warnings[0] === 'unparseable JSON';
    if (parsed.segments.length === 0 && (kept.size === 0 || failed)) return null;
    const segments = [...keptSegments, ...parsed.segments].sort((a, b) => a.startS - b.startS);
    return { segments, sections, voice, angles, warnings: parsed.warnings, ...keptNote };
  };
  if (isCodexModel(NARRATION_MODEL)) {
    for (let attempt = 1; attempt <= 2; attempt++) {
      try {
        const asked = await runCodex(prompt, {
          model: NARRATION_MODEL,
          label: `narration ${ctx.seed ?? ctx.communityName}`,
          place: ctx.communityName,
          search: false,
        });
        const result = joined(parseNarration(asked.text, toWrite, chains));
        if (result) return { ...result, ok: true };
      } catch (err) {
        // Spent for now, or not on this machine: said so, never on to a paid model.
        return { ...base, ok: false, error: (err as Error).message.slice(-300) };
      }
    }
    return { ...base, ok: false, error: 'no lines' };
  }
  if (isClaudeModel(NARRATION_MODEL)) {
    let error = 'unknown';
    for (let attempt = 1; attempt <= 2; attempt++) {
      const asked = await askClaude(prompt, {
        model: NARRATION_MODEL,
        label: `narration ${ctx.seed ?? ctx.communityName}`,
        maxTokens: 16_384,
      });
      if (!asked.ok) {
        error = asked.error;
        continue;
      }
      const parsed = parseNarration(asked.text, toWrite, chains);
      const result = joined(parsed);
      if (result) return { ...result, ok: true };
      const { warnings } = parsed;
      error = warnings[0] ?? 'no lines';
    }
    return { ...base, ok: false, error };
  }
  if (!process.env.GEMINI_API_KEY) return { ...base, ok: false, error: 'GEMINI_API_KEY not set' };

  // Retried, because the failure mode is transient and the cost of accepting it
  // is a silent film. One live call came back with unparseable JSON — a
  // thinking model that ran out of room mid-object — and the empty result then
  // overwrote a perfectly good script.
  let lastError = 'unknown';
  for (let attempt = 1; attempt <= 3; attempt++) {
    const res = await geminiGenerate(
      NARRATION_MODEL,
      {
        contents: [{ role: 'user', parts: [{ text: prompt }] }],
        generationConfig: {
          // Room for the reasoning AND the answer. 8192 was enough while the
          // sections carried only names; with facts under each one, and a
          // denser script asked for, a reply ran out of room mid-object.
          maxOutputTokens: ctx.byPlace ? 32768 : 16384,
          temperature: 1.1,
          responseMimeType: 'application/json',
          // Left to itself Neon thought until it had spent the whole limit and
          // wrote nothing, three times over ($0.76, Legacy Park, phase1139).
          // At `low` it writes the same script in 26 s for $0.06; a
          // `thinkingBudget` it does not keep to.
          // A telling is written, not counted out: a level more, about $0.13.
          ...(GEMINI_4
            ? { thinkingConfig: { thinkingLevel: ctx.byPlace ? 'medium' : 'low' } }
            : {}),
        },
      },
      { label: `narration ${ctx.seed ?? ctx.communityName}`, timeoutMs: 300_000 },
    );
    if (!res.ok) {
      lastError = res.status ? `narration ${res.status}: ${res.body.slice(0, 200)}` : res.body;
      continue;
    }
    // Skip the thinking block: it is parts[0] often enough that reading
    // parts[0].text returned prose instead of JSON on every call.
    const raw = (res.data.candidates?.[0]?.content?.parts ?? [])
      .filter((p) => !p.thought)
      .map((p) => p.text ?? '')
      .join('');
    const parsed = parseNarration(raw, toWrite, chains);
    const result = joined(parsed);
    if (result) return { ...result, ok: true };
    lastError = parsed.warnings[0] ?? 'no lines';
  }
  return { ...base, ok: false, error: lastError };
}

/**
 * The voice this community is read in. PURE.
 *
 * Owner 2026-08-20: "i dont want to hear the same voice, same format, same
 * opening, same order for every single community."
 *
 * IT DID EXACTLY THAT for three months. The old version picked on character,
 * and its first rule was "has an outdoor place → the calm voice". Every
 * community tour visits a park, so that rule won every single time: Aberdeen,
 * Bellmoore Park and Apremont - Highcroft were all read by Aoede, and the four
 * other voices plus the hash fallback beneath them were unreachable code
 * (owner 2026-08-23: "voice is same for all videos").
 *
 * The bucket rules are gone rather than reordered, because the premise was
 * wrong. Those three communities' bucket sets are nearly identical — outdoor,
 * dining, schools, fitness, shopping, kids all appear in all three — so
 * buckets cannot tell communities apart, whatever order they are tested in.
 * Something that does not discriminate cannot be the basis of a choice.
 *
 * So: a stable hash over the pool. Same community, same voice for ever, which
 * is what makes a re-run sound like the same product; different communities,
 * different voices, which is what was asked for. `override` is the owner's own
 * pick from the admin panel and beats all of it.
 */
export function voiceForCommunity(
  seed: string,
  _buckets: string[] = [],
  override?: string | null,
): string {
  if (override && VOICE_IDS.has(override)) return override;
  let h = 0;
  for (const ch of seed) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return AUTO_VOICE_POOL[h % AUTO_VOICE_POOL.length] as string;
}
