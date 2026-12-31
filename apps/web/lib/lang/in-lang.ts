/**
 * An answer to the app with its words in the buyer's language beside its
 * English (phase1593): `?lang=<zh|ko|es|vi>` on the pages the app draws lines
 * of that it was not built with.
 *
 * Asked without it, or in English, the answer is as it was. When the
 * translations cannot be read the page is still sent: it is in English.
 */
import type { Lang } from '@percho/shared/lang';
import type { InLang } from '@percho/shared/lang-served';
import type { FilmSubtitle } from '@percho/shared/subtitles';
import { z } from 'zod';
import { fetchInLang } from './served';

const langSchema = z.enum(['zh', 'ko', 'es', 'vi']);

/** The language asked for; null for English and for what is not one of the app's. */
export function langAsked(request: Request): Exclude<Lang, 'en'> | null {
  return langSchema.safeParse(new URL(request.url).searchParams.get('lang')).data ?? null;
}

export async function withInLang<T extends object>(
  request: Request,
  /** Its `subtitles`, where it has them, are its film's. */
  body: T,
  /** The body's lines the app does not know (`lines.ts`), read only when a language is asked for. */
  linesOf: (body: T) => readonly string[],
): Promise<T & { inLang?: InLang }> {
  const lang = langAsked(request);
  if (!lang) return body;
  const { subtitles = [] } = body as { subtitles?: readonly FilmSubtitle[] };
  try {
    const inLang = await fetchInLang(lang, { lines: linesOf(body), subtitles });
    return { ...body, inLang };
  } catch (err) {
    console.error('[lang] a page is sent in English', err);
    return body;
  }
}
