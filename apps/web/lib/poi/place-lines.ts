/**
 * The sentence under a place (phase1344): what a buyer could do there.
 *
 * It is the place's, not a community's — `pois.note`, one for everybody who
 * lives near it. An empty note is an answer: nothing worth saying is known,
 * and the page shows none. A null one has not been asked for.
 *
 * Asked of Codex from what every run has said of the place; held to the rules
 * a program can check (`lineFault`), asked once more where it broke one; then
 * read by a second call that did not write it, which takes out what nobody
 * told it. A sentence that fails twice is empty.
 *
 * Not a school's: what it teaches is not a thing to do, and who it takes is
 * never said (`school-note.ts`).
 */
import {
  type PlaceToSay,
  buildPlaceNotesCheckPrompt,
  buildPlaceNotesPrompt,
} from '@/lib/ai/community-tour-prompt';
import { askWords } from '@/lib/ai/words';
import { extractJsonObject } from '@/lib/utils/extract-json';
import { mapLimit } from '@/lib/utils/map-limit';

const PLACES_A_CALL = 30;
const AT_ONCE = 6;
/** The ask says fourteen; two over is not worth a second call. */
const WORDS_MAX = 16;
/** As many of the things said of a place as are read for its sentence. */
const KNOWN_MAX = 6;

const NOT_SAID =
  /\b(kids?|child(?:ren)?|famil(?:y|ies)|strollers?|seniors?|students?|teens?|toddlers?|couples|best|top-rated|premier|zoned|assigned|minutes? (?:away|from)|miles? (?:away|from)|your (?:neighborhood|community|subdivision))\b/i;

/** Why a sentence cannot stand, or null. PURE. */
export function lineFault(line: string, place: Pick<PlaceToSay, 'name'>): string | null {
  if (line === '') return null;
  const words = line.split(/\s+/).length;
  if (words > WORDS_MAX) return `${words} words; 14 at most`;
  if (/^(an?|the|this|that|it|here|there)\b/i.test(line)) return 'does not start with a verb';
  if (/★|\$\s?\d|\breviews?\b|—/.test(line)) return 'a rating, a price or a dash';
  // A name may hold one of the words: "Family Dollar" is not who goes there.
  const own = line.replaceAll(place.name, '');
  const said = NOT_SAID.exec(own);
  if (said) return `says "${said[0]}"`;
  return null;
}

/** An answer's object of strings; anything else in it is dropped. PURE. */
export function parseLines(raw: string): Record<string, string> {
  const json = extractJsonObject(raw);
  if (!json) return {};
  let parsed: unknown;
  try {
    parsed = JSON.parse(json);
  } catch {
    return {};
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {};
  return Object.fromEntries(
    Object.entries(parsed as Record<string, unknown>).flatMap(([id, text]) =>
      typeof text === 'string' ? [[id, text.trim().replace(/\s+/g, ' ')]] : [],
    ),
  );
}

/** What is known, as it is read: no scores, no line twice, a few at most. PURE. */
export function knownLines(lines: readonly (string | null | undefined)[]): string[] {
  const kept = lines.flatMap((l) => {
    const t = l?.trim();
    return t && !/★|\b[\d,]+ reviews?\b/i.test(t) ? [t] : [];
  });
  return [...new Set(kept)].slice(0, KNOWN_MAX);
}

/** Short ids in a prompt: a uuid a line is a third of its tokens. */
const short = <T extends { id: string }>(items: readonly T[]) =>
  items.map((p, i) => ({ ...p, id: `p${i + 1}` }));

async function askLines(
  places: readonly PlaceToSay[],
  label: string,
  of: string,
): Promise<Map<string, string>> {
  const out = new Map<string, string>();
  const answer = await askWords(buildPlaceNotesPrompt(short(places)), { label, place: of });
  if (!answer.ok) {
    console.warn(`[place-lines] ${label} failed: ${answer.error}`);
    return out;
  }
  const said = parseLines(answer.text);
  places.forEach((p, i) => {
    const line = said[`p${i + 1}`];
    if (line !== undefined) out.set(p.id, line);
  });
  return out;
}

export interface PlaceLines {
  /** A place's sentence, or '' where there is nothing worth saying. Absent: not answered. */
  lines: Map<string, string>;
  /** What was taken out and why, for whoever ran it. */
  refused: { name: string; line: string; why: string }[];
}

/** `of`: whose places they are, for the ledger. */
export async function writePlaceLines(
  places: readonly PlaceToSay[],
  of: string,
): Promise<PlaceLines> {
  const batches: PlaceToSay[][] = [];
  for (let i = 0; i < places.length; i += PLACES_A_CALL)
    batches.push(places.slice(i, i + PLACES_A_CALL));
  const lines = new Map<string, string>();
  const refused: PlaceLines['refused'] = [];
  await mapLimit(batches, AT_ONCE, async (batch) => {
    const said = await askLines(batch, 'place notes', of);
    const again = batch.filter((p) => lineFault(said.get(p.id) ?? '', p) !== null);
    if (again.length > 0) {
      const second = await askLines(again, 'place notes, again', of);
      for (const p of again) {
        const line = second.get(p.id) ?? '';
        const why = lineFault(line, p);
        if (why) refused.push({ name: p.name, line, why });
        said.set(p.id, why ? '' : line);
      }
    }
    const written = batch.flatMap((p) => {
      const line = said.get(p.id);
      return line ? [{ ...p, line }] : [];
    });
    if (written.length > 0) {
      const check = await askWords(buildPlaceNotesCheckPrompt(short(written)), {
        label: 'place notes, checked',
        place: of,
      });
      if (!check.ok) {
        // Unread by the second call, none of them stands: asked for again next time.
        console.warn(`[place-lines] check failed: ${check.error}`);
        for (const p of written) said.delete(p.id);
      } else {
        const wrong = parseLines(check.text);
        written.forEach((p, i) => {
          const why = wrong[`p${i + 1}`];
          if (why === undefined) return;
          refused.push({ name: p.name, line: p.line, why: `made up: ${why}` });
          said.set(p.id, '');
        });
      }
    }
    for (const [id, line] of said) lines.set(id, line);
  });
  return { lines, refused };
}
