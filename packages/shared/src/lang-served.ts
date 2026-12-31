/**
 * What the server says in the buyer's language: the lines the app was not
 * built with (a city's history, an event) and a film's subtitles.
 *
 * A page's answer carries its own (`?lang=`, phase1593). Until then the app
 * asked for every page's and every film's at once, `GET /api/mobile/lang/<lang>`:
 * 8 to 10 MB at each launch by the end of 2026. An app from before still does.
 */
import type { Lang } from './lang';
import type { FilmSubtitle } from './subtitles';

/** An answer in one language, beside its English. */
export interface InLang {
  lang: Exclude<Lang, 'en'>;
  /** English line, as `plain` (`lang-tx.ts`) writes it → the same line in this language. */
  words?: Record<string, string>;
  /** Its film's subtitles. Absent while the film has none in this language: its English is shown. */
  subtitles?: FilmSubtitle[];
}

/**
 * What a card draws over one film (`GET /api/mobile/film/<uid>`, phase1593):
 * asked for as the film is about to play. All of every film's in the feed's
 * answer was 5 of its 7 MB.
 */
export interface FilmWords {
  /** One entry a place, for the bar and the label at the top left. */
  segments: { name: string; endFraction: number; distance?: string }[];
  subtitles: FilmSubtitle[];
  /** Who took each Google photo, timed as the subtitles are. */
  frameCredits: FilmSubtitle[];
  inLang?: InLang;
}

/** `GET /api/mobile/lang/<lang>`. */
export interface LangServed {
  /** As `InLang.words`, of every page. */
  words: Record<string, string>;
  /** Film id → its subtitles, each [from, to, text] in fractions of the film. */
  films: Record<string, [from: number, to: number, text: string][]>;
}

/** A film's id off its address — "…/<uid>/manifest/video.m3u8". */
export function filmUid(videoUrl: string | undefined): string | null {
  return videoUrl?.match(/\/([0-9a-f]{32})\//)?.[1] ?? null;
}
