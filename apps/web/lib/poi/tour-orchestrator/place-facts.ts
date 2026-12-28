/**
 * What the pictures cannot show (phase1146). PURE: the two questions asked of
 * Codex, and how their answers are read. `tour-steps/place-facts.ts` asks.
 *
 * Owner 2026-12-22, on the first in-town films: 「大概就是不要只描述图片 要有
 * 关联 但是能提供更多的信息」. A writer handed picture descriptions writes
 * picture descriptions. So once the places are known, each is looked up for
 * what a neighbor would say of it, with the page it was read on, and a second
 * run that did not find the fact looks for it again. What it does not find is
 * not said.
 */

import { z } from 'zod';
import type { FilmKind } from './film-kind';

const factSchema = z.object({
  fact: z.string().min(1),
  source: z.string().url(),
  kind: z.string().optional(),
});
const answerSchema = z.object({
  neighborhood: z.array(factSchema).default([]),
  places: z
    .array(
      z.object({
        n: z.number(),
        facts: z.array(factSchema).default([]),
        warning: z.string().optional(),
      }),
    )
    .default([]),
});

export interface Fact {
  fact: string;
  source: string;
  /** What sort of thing it is, as the search called it: see `isStory`. */
  kind?: string;
}

/**
 * A fact to tell, not to look up: where the place came from, who is in it, what
 * happens there. A film's telling is chosen by how many of these its community
 * has (`tellingForCommunity`). One found before kinds were asked for counts.
 */
export const isStory = (f: Fact): boolean =>
  f.kind === undefined || ['history', 'people', 'event'].includes(f.kind);
export interface PlaceNotes {
  facts: Fact[];
  /** It moved, closed or was rebuilt: what is true now. */
  warning?: string;
}
/** What is known of a neighborhood and the places in its film, by poi id. */
export interface FilmFacts {
  neighborhood: Fact[];
  places: Record<string, PlaceNotes>;
}

/** Whose a place is, or whose idea it was: not a dog's owner, nor a home's. */
const ITS_OWNER =
  /(?<!\b(?:dog|pet|home|lot|boat|horse)[ -]?)\b(?:co-?)?owners?\b|\b(?:co-?)?founders?\b|\bchefs?\b|\bchanged hands\b|\bbought the (?:place|shop|business)\b/i;
export const tellsOfItsOwner = (said: string): boolean => ITS_OWNER.test(said);

/** Somebody's business: how it began, and what stood there before it, is its owner's story. */
const BUSINESS: ReadonlySet<FilmKind> = new Set(['eat', 'shop']);

/**
 * What a writer is given of a place around the community (phase1385): what
 * one can do there, and never whose it is. Owner 2026-12-27: 「buyer为啥想听
 * 别人的故事 除非真实的特别有意义的」; told that in the prompt alone, the writer
 * had "on the first Saturday of every month rescue dogs come to the patio" of a
 * coffee shop and said who bought it.
 *
 * By the fact's words too, not by its kind alone: Gigi's founding was filed
 * under "history", not "people". `line`: the place's own sentence
 * (`pois.note`), which says what to do there, for a place no other fact says
 * it of: given beside one, it was told in its stead, and read as an
 * advertisement. A school's says no such thing.
 */
export function forTheBuyer(
  notes: PlaceNotes,
  of: { kind: FilmKind; line?: string | null },
): PlaceNotes {
  const facts = notes.facts.filter(
    (f) =>
      f.kind !== 'people' &&
      !(f.kind === 'history' && BUSINESS.has(of.kind)) &&
      !tellsOfItsOwner(f.fact),
  );
  const told = facts.some((f) => f.kind === 'use' || f.kind === 'event');
  const line = told || of.kind === 'schools' ? null : of.line?.trim();
  return {
    facts: [...facts, ...(line ? [{ fact: `What one goes there for: ${line}`, source: '' }] : [])],
    ...(notes.warning && !tellsOfItsOwner(notes.warning) ? { warning: notes.warning } : {}),
  };
}

export interface AskedPlace {
  id: string;
  name: string;
  address: string | null;
  /** What its pictures show, in the tagger's words. */
  seen: readonly string[];
}

/** The answer's one JSON object, fenced or not; null when there is none. */
function jsonOf(text: string): unknown {
  const start = text.indexOf('{');
  const end = text.lastIndexOf('}');
  if (start < 0 || end <= start) return null;
  try {
    return JSON.parse(text.slice(start, end + 1));
  } catch {
    return null;
  }
}

export function factsPrompt(
  of: { name: string; city: string | null; state: string | null },
  places: readonly AskedPlace[],
  /** What to ask of the neighborhood itself (`aboutPlace`); null when its facts are kept from before. */
  neighborhood: string | null,
  today: string,
): string {
  const where = [of.city, of.state].filter(Boolean).join(', ');
  return `A short film shows ${of.name}, a neighborhood of ${where}, to someone who may buy a home there and has never been. The pictures are chosen. The narrator now needs something to SAY that the pictures cannot show.

For ${neighborhood ? 'the neighborhood itself and for ' : ''}each place below, find what a neighbor of ten years would tell a friend standing in front of it.

GOOD — it changes how you see the picture, or how you would live here:
- what happens there, and when in the week or the year; what it is like on that day
- how it works for a resident: who may use the pool, the day the market comes, what is free
- what it was before, only where one can still see it there (a trolley barn one can get married in)
- what connects it to another place on this list
- a number only when it surprises (two hundred bands on two hundred porches)
BAD: the story of whoever owns, founded, runs or cooks at a place; what a shop or a restaurant was before; what the picture shows; "popular", "beloved", "great for families"; ratings; menus and prices; floor plans, square feet and bedroom counts; permits, and what a plan or a zoning case proposed; anything about who lives here, safety, or what homes will be worth; anything religious; a private person's illness, need or loss.
SCHOOLS: what the building was, what happens there, the grades it holds, which school comes after it, which part of the neighborhood it serves. Those last two only from the school district's or the school's own page, as it stands this school year. Never its ranking or scores.

THE PLACES, in film order:
${places
  .map(
    (p, i) =>
      `${i + 1}. ${p.name}${p.address ? ` — ${p.address}` : ''} — in the pictures: ${p.seen.join(' / ')}`,
  )
  .join('\n')}

RULES
- Search the web and open the pages. Every fact carries the page it came from: the place's own site, the city, the school district, a local paper — not a listing site or a review site.
- It must be true NOW (today is ${today}). A place that has closed, moved, changed hands or been rebuilt: say so in "warning", with the date.
- Two or three facts a place, the most telling first; none is better than a dull one.${neighborhood ? ` ${neighborhood}` : ''}
- Each fact one plain sentence, 25 words at most, no adjectives you cannot source.
- Say what kind each is: "history" (what it was, how it began), "people" (who started it, who runs it, who uses it), "event" (what happens there and when), "use" (how it works for someone living here), "record" (a size, a count, a date on paper).

OUTPUT — JSON only:
{"neighborhood": [${neighborhood ? '{"fact": "...", "kind": "history", "source": "https://..."}' : ''}], "places": [{"n": 1, "facts": [{"fact": "...", "kind": "people", "source": "https://..."}], "warning": "omit when there is none"}]}`;
}

/** The answer by poi id; null when it was not an answer. */
export function readFacts(text: string, places: readonly AskedPlace[]): FilmFacts | null {
  const parsed = answerSchema.safeParse(jsonOf(text));
  if (!parsed.success) return null;
  const out: FilmFacts = { neighborhood: parsed.data.neighborhood, places: {} };
  for (const p of parsed.data.places) {
    const place = places[p.n - 1];
    if (place) {
      out.places[place.id] = { facts: p.facts, ...(p.warning ? { warning: p.warning } : {}) };
    }
  }
  return out;
}

/** Every fact, numbered: what the check is asked about and answers in. */
export function listFacts(facts: FilmFacts): Fact[] {
  return [...facts.neighborhood, ...Object.values(facts.places).flatMap((p) => p.facts)];
}

export function checkPrompt(
  of: { name: string; city: string | null; state: string | null },
  facts: readonly Fact[],
  /** The words of each source page, where it could be opened. */
  pages: ReadonlyMap<string, string>,
): string {
  return `Someone wrote these notes about ${of.name}, ${[of.city, of.state].filter(Boolean).join(', ')}. They will be read aloud in a film. Check each one as a newspaper's fact checker would: you did not write them, and a wrong one costs more than a missing one.

${facts
  .map((f, i) => {
    const page = pages.get(f.source);
    return `[${i + 1}] ${f.fact}\n  source: ${f.source}\n  ${page ? `the page says: "${page}"` : 'the page could not be read here: search for it'}`;
  })
  .join('\n')}

For each: find the words that say it, on its own page or on another one you can name. Open pages and search. Then:
- the words carry all of it — the date, the number, the name, who did it, and that it is still so: "found": true, and the note as it stands;
- they carry only part of it: "found": true, and the note rewritten to say that part and nothing else, one plain sentence, 25 words at most. Drop the number that is not there; keep the rest. A thing that comes round every year or week keeps its month or its day, not this year's date;
- they do not carry what makes it worth saying: "found": false.

OUTPUT — JSON only, one entry a note:
{"checked": [{"n": 1, "found": true, "note": "...", "quote": "the words, as the page has them, 30 at most", "page": "https://..."}, {"n": 2, "found": false, "why": "..."}]}`;
}

const checkedSchema = z.object({
  checked: z.array(
    z.object({
      n: z.number(),
      found: z.boolean(),
      note: z.string().optional(),
      quote: z.string().optional(),
      why: z.string().optional(),
    }),
  ),
});

/** Each fact as the words found for it carry it; null when it gave no answer. */
export function readCheck(text: string, asked: readonly Fact[]): Map<Fact, Fact> | null {
  const parsed = checkedSchema.safeParse(jsonOf(text));
  if (!parsed.success) return null;
  return new Map(
    parsed.data.checked.flatMap((c) => {
      const fact = asked[c.n - 1];
      const note = c.note?.trim() || fact?.fact;
      return fact && note && c.found && c.quote?.trim() ? [[fact, { ...fact, fact: note }]] : [];
    }),
  );
}

/** The facts as they were found again, and none that was not. */
export function asChecked(facts: FilmFacts, found: ReadonlyMap<Fact, Fact>): FilmFacts {
  const kept = (list: readonly Fact[]) => list.flatMap((f) => found.get(f) ?? []);
  return {
    neighborhood: kept(facts.neighborhood),
    places: Object.fromEntries(
      Object.entries(facts.places).map(([id, p]) => [id, { ...p, facts: kept(p.facts) }]),
    ),
  };
}

/**
 * The part of a page that speaks of a fact: the stretch sharing the most of
 * its names, numbers and longer words, or nothing when none does.
 */
export function passageFor(page: string, fact: string, length = 700): string {
  const words = [...new Set(fact.match(/[A-Z][a-z]{3,}|\d{2,4}|[a-z]{6,}/g) ?? [])].map((w) =>
    w.toLowerCase(),
  );
  const low = page.toLowerCase();
  let best = { hits: 0, at: 0 };
  for (let at = 0; at < low.length; at += length / 2) {
    const part = low.slice(at, at + length);
    const hits = words.filter((w) => part.includes(w)).length;
    if (hits > best.hits) best = { hits, at };
  }
  return best.hits >= 2 ? page.slice(best.at, best.at + length).trim() : '';
}
