/**
 * What the server adds to the app in one language (phase1123):
 * `GET /api/mobile/lang/<lang>`. The lines the app was not built with — a
 * city's history, an event — and every film's subtitles, by the film's id.
 */
import type { FilmSubtitle } from './subtitles';

export interface LangServed {
  /** English line, as `plain` (`lang-tx.ts`) writes it → the same line in this language. */
  words: Record<string, string>;
  /** Film id → its subtitles, each [from, to, text] in fractions of the film. */
  films: Record<string, [from: number, to: number, text: string][]>;
}

const record = (x: unknown): Record<string, unknown> | null =>
  typeof x === 'object' && x !== null && !Array.isArray(x) ? (x as Record<string, unknown>) : null;

/** The answer as the app keeps it; a line or a film it cannot read is left out. */
export function parseServed(
  body: unknown,
): { words: Record<string, string>; films: Record<string, FilmSubtitle[]> } | null {
  const b = record(body);
  const words = record(b?.words);
  const films = record(b?.films);
  if (!words || !films) return null;
  const out: Record<string, FilmSubtitle[]> = {};
  for (const [uid, lines] of Object.entries(films)) {
    if (!Array.isArray(lines)) continue;
    const read = lines.flatMap((l: unknown) => {
      if (!Array.isArray(l)) return [];
      const [from, to, text] = l as unknown[];
      return typeof from === 'number' && typeof to === 'number' && typeof text === 'string'
        ? [{ from, to, text }]
        : [];
    });
    if (read.length > 0) out[uid] = read;
  }
  return {
    words: Object.fromEntries(
      Object.entries(words).filter((e): e is [string, string] => typeof e[1] === 'string'),
    ),
    films: out,
  };
}

/** A film's id off its address — "…/<uid>/manifest/video.m3u8" — the key of `films`. */
export function filmUid(videoUrl: string | undefined): string | null {
  return videoUrl?.match(/\/([0-9a-f]{32})\//)?.[1] ?? null;
}
