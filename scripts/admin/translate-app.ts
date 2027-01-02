/**
 * Put the films' subtitles and the pages' free text into the app's other four
 * languages (phase1123) — the rows of `translations`.
 *
 * New text is translated by whatever made it (phase1218; owner, 2026-12-23:
 * 「这不应该是对旧的一次性的 + 对新的管线要支持」 — an hourly look over everything
 * until then). A film, with its place's page, when the render worker finishes
 * the cut (`--film`, `worker.py`); a page's text when a script writes it again
 * (`--lines <slug…>`, `translate-new.ts`). With neither, everything on show:
 * the one run after a rule here changes.
 *
 * Leaves out what the app can already say (its dictionary,
 * `packages/shared/src/lang-words/`) and what is translated, and asks for the
 * rest. A line is found by its English, so nothing is asked for twice.
 *
 *   films   every community's, city's and metro area's film with subtitles, one
 *           film in one language a call
 *   lines   a city's history, plans, rankings; a community's events and dues;
 *           an area's parts; the facts of all three; the note under each place
 *           on the page after a community's or a city's film. Thousands of
 *           short lines, in batches.
 *
 * Every word of it by Codex, on the owner's subscription (phase1220; owner,
 * 2026-12-24: 「所有都走codex 包括所有旧的」 — Opus, Gemini Carbon and Flash until
 * then). Nothing here is paid for by the call, and nothing paid stands in when
 * the plan's allowance is spent: what was not answered stays in English and is
 * owed (`OWED`), and the next run that is answered looks over everything.
 *
 * What comes back is checked before it is written: a film's lines must cover
 * its English ones in order and fit the card, and a Chinese or Korean line has
 * no Latin word the English lacks. A line that is too long is asked
 * for shorter; a film that still fails is asked for once more, then left in
 * English and named here.
 *
 * Never a listing: no home's page is read (FMLS licence §3.7).
 *
 * Usage (from apps/web; reads the reference worktree's .env.local):
 *   pnpm app:translate                       # what is missing; asks for nothing
 *   pnpm app:translate --apply               # translate and write
 *   pnpm app:translate --apply --films --limit 5
 *   pnpm app:translate --apply --again       # and what another model wrote, in its place
 *   pnpm app:translate --apply --film <assembly id>        # one cut, on show or not, and its place's page
 *   pnpm app:translate --apply --lines <slug…> [--city | --area]    # these places' pages; one with neither a film nor a basic card is passed over
 *
 * Runs as service role from scripts/admin/ (CLAUDE.md §3).
 */
import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import type { CityDetailDTO } from '@percho/shared/city';
import { LANG_NAMES } from '@percho/shared/lang';
import type { FilmSubtitle } from '@percho/shared/subtitles';
import { z } from 'zod';
import type { Level } from '../../apps/web/lib/content/parts.js';
import { stamp } from '../../apps/web/lib/content/stamps.js';
import {
  type Other,
  filmPrompt,
  linePrompt,
  shorterPrompt,
} from '../../apps/web/lib/lang/translate-prompts.js';
import type { TypedClient } from '../../apps/web/lib/supabase/server.js';

const file = join(homedir(), 'Workspace', 'Percho', '.env.local');
if (existsSync(file)) {
  for (const m of readFileSync(file, 'utf8').matchAll(/^([A-Z0-9_]+)=(.*)$/gm)) {
    const [, name, value] = m;
    if (name && value !== undefined && !process.env[name]) {
      process.env[name] = value.trim().replace(/^"|"$/g, '');
    }
  }
}

const OTHERS: readonly Other[] = ['zh', 'ko', 'es', 'vi'];
const MODEL = 'gpt-6.3-astra';
/** What a program wrote; a line a person has corrected carries no such name and is never replaced. */
const BY_A_MODEL = /^(claude|gemini|gpt)-/;
const AT_ONCE = 12;
const LINES_A_CALL = 30;
/** More questions than this in one run, and their chats are not kept in the Codex app. */
const LISTED = 40;
/** There while something was left unanswered, by any run. */
const OWED = join(homedir(), '.config', 'percho', 'translate-owed');

const flag = (name: string) => process.argv.includes(name);
const APPLY = flag('--apply');
const limitAt = process.argv.indexOf('--limit');
const LIMIT = limitAt > 0 ? Number(process.argv[limitAt + 1]) : Number.POSITIVE_INFINITY;
const BOTH = !flag('--films') && !flag('--lines');
const filmAt = process.argv.indexOf('--film');
/** One cut's assembly. */
const FILM = filmAt > 0 ? process.argv[filmAt + 1] : undefined;
/** The slugs are cities'. */
const CITY = flag('--city');
/** They are metro areas'. */
const AREA = flag('--area');
const SLUGS = process.argv
  .slice(2)
  .filter((a, i, all) => !a.startsWith('--') && !['--limit', '--film'].includes(all[i - 1] ?? ''));
/** What another model wrote is asked for again, and replaced. */
const AGAIN = flag('--again');
/** Everything on show, and not one film or some places. */
const ALL = !FILM && SLUGS.length === 0;
/** Hashes asked for at once: 64 characters each, under PostgREST's 8 KB header. */
const HASHES_A_READ = 60;

const segmentsSchema = z.array(z.object({ text: z.string() }));

/**
 * The answer's table: `number | Chinese | Korean | Spanish | Vietnamese`, a row
 * for each English line. A table and not JSON: nothing in it has to be
 * counted or closed.
 */
function table(text: string): Map<number, Record<Other, string>> {
  const rows = new Map<number, Record<Other, string>>();
  for (const line of text.split('\n')) {
    // As asked, or as a Markdown table: "| 1. | … |".
    const cells = line
      .replace(/^\s*\|/, '')
      .split('|')
      .map((c) => c.trim());
    const [n, zh, ko, es, vi] = cells;
    if (cells.length < 5 || !/^\d+\.?$/.test(n ?? '')) continue;
    rows.set(Number.parseInt(n ?? '', 10), {
      zh: zh ?? '',
      ko: ko ?? '',
      es: es ?? '',
      vi: vi ?? '',
    });
  }
  return rows;
}

/** "12 | the line", and "12 the line": Codex leaves the bar out now and then. */
function numbered(row: string): { n: number; text: string } | null {
  const [, n, text] = /^\s*(\d+)(?:\s*[|｜]|\s)\s*(.+?)\s*$/.exec(row) ?? [];
  return n !== undefined && text ? { n: Number(n), text } : null;
}

/**
 * The answer's rows as lines of the film, each kept until the next one starts.
 * Two rows given the same start are set one English line apart, later where
 * there is room and earlier at the film's end.
 */
function filmLines(text: string, count: number): [number, number, string][] {
  const rows = text.split('\n').flatMap((row) => {
    const { n, text: words } = numbered(row) ?? {};
    return n !== undefined && words ? [{ from: n, words }] : [];
  });
  let next = 0;
  for (const row of rows) {
    row.from = Math.max(row.from, next);
    next = row.from + 1;
  }
  next = count;
  for (const row of [...rows].reverse()) {
    row.from = Math.min(row.from, next - 1);
    next = row.from;
  }
  if (rows[0]) rows[0].from = 0;
  return rows.map((row, i) => [row.from, (rows[i + 1]?.from ?? count) - 1, row.words]);
}

/** `work` over `jobs`, `AT_ONCE` at a time. */
async function each<T>(jobs: readonly T[], work: (job: T) => Promise<void>): Promise<void> {
  let next = 0;
  await Promise.all(
    Array.from({ length: Math.min(AT_ONCE, jobs.length) }, async () => {
      while (next < jobs.length) {
        const job = jobs[next++];
        if (job !== undefined) await work(job);
      }
    }),
  );
}

/** What the narrator of each film says, in whole sentences, by the film's Stream ids. */
async function scriptsByFilm(sb: TypedClient): Promise<Map<string, string>> {
  const scripts = new Map<string, string>();
  for (const table of [
    'tour_assemblies',
    'city_tour_assemblies',
    'metro_area_tour_assemblies',
  ] as const) {
    for (let from = 0; ; from += 500) {
      const { data, error } = await sb
        .from(table)
        .select('id, cf_stream_uid, body_stream_uid, segments:narration->segments')
        .eq('status', 'ready')
        .not('cf_stream_uid', 'is', null)
        .order('id')
        .range(from, from + 499);
      if (error) throw new Error(error.message);
      for (const row of data ?? []) {
        const said = segmentsSchema.safeParse(row.segments);
        if (!said.success) continue;
        const script = said.data.map((s) => s.text).join('\n');
        for (const uid of [row.cf_stream_uid, row.body_stream_uid])
          if (uid) scripts.set(uid, script);
      }
      if ((data ?? []).length < 500) break;
    }
  }
  return scripts;
}

/** The place a cut is of, and what is said in it. */
async function cutOf(sb: TypedClient, id: string) {
  const { filmSubtitles } = await import('../../apps/web/lib/feed/film-subtitles.js');
  const columns =
    'ordered_clips, body_stream_uid, cues:narration->cues, segments:narration->segments';
  const said = (row: {
    ordered_clips: unknown;
    body_stream_uid: string | null;
    cues: unknown;
    segments: unknown;
  }) => {
    const script = segmentsSchema.safeParse(row.segments);
    return {
      subtitles: filmSubtitles(row.cues, row.ordered_clips, row.body_stream_uid !== null),
      script: script.success ? script.data.map((s) => s.text).join('\n') : null,
    };
  };
  const community = await sb
    .from('tour_assemblies')
    .select(`community_id, community:communities(name), ${columns}`)
    .eq('id', id)
    .maybeSingle();
  if (community.error) throw new Error(community.error.message);
  if (community.data) {
    const { community_id, community: of } = community.data;
    return { community: community_id, name: of?.name, ...said(community.data) };
  }
  const city = await sb
    .from('city_tour_assemblies')
    .select(`city:cities(id, slug, name), ${columns}`)
    .eq('id', id)
    .maybeSingle();
  if (city.error) throw new Error(city.error.message);
  if (city.data?.city) {
    return {
      city: city.data.city.slug,
      cityId: city.data.city.id,
      name: city.data.city.name,
      ...said(city.data),
    };
  }
  // A metro area's cut (phase1303).
  const area = await sb
    .from('metro_area_tour_assemblies')
    .select(`area:metro_areas(id, slug, name), ${columns}`)
    .eq('id', id)
    .maybeSingle();
  if (area.error) throw new Error(area.error.message);
  if (!area.data?.area) throw new Error(`no cut ${id}`);
  return {
    area: area.data.area.slug,
    areaId: area.data.area.id,
    name: area.data.area.name,
    ...said(area.data),
  };
}

const LEVEL: Level = CITY ? 'city' : AREA ? 'area' : 'community';

/**
 * Of these places, the ones with a basic card: no film, and a page Search opens
 * (phase1698). Passed over until then, so the facts of 3,100 communities were
 * read in English in every language.
 */
async function basicOf(sb: TypedClient, slugs: readonly string[]) {
  const out: { id: string; slug: string }[] = [];
  for (let i = 0; i < slugs.length; i += 100) {
    const { data, error } = await sb
      .from('basic_card_places')
      .select('place_id, slug')
      .eq('level', LEVEL)
      .in('slug', slugs.slice(i, i + 100));
    if (error) throw new Error(error.message);
    for (const p of data ?? [])
      if (p.place_id && p.slug) out.push({ id: p.place_id, slug: p.slug });
  }
  return out;
}

/** Of these places, the ones that have a film. A page nobody can open yet is not translated. */
async function filmedOf(sb: TypedClient, slugs: readonly string[]) {
  const out: { id: string; slug: string }[] = [];
  for (let i = 0; i < slugs.length; i += 100) {
    const some = slugs.slice(i, i + 100);
    const { data, error } = CITY
      ? await sb
          .from('cities')
          .select('id, slug, films:city_tour_assemblies!inner(id)')
          .in('slug', some)
          .eq('films.status', 'ready')
      : AREA
        ? await sb
            .from('metro_areas')
            .select('id, slug, films:metro_area_tour_assemblies!inner(id)')
            .in('slug', some)
            .eq('films.status', 'ready')
        : await sb
            .from('communities')
            .select('id, slug, films:tour_assemblies!inner(id)')
            .in('slug', some)
            .eq('films.status', 'ready');
    if (error) throw new Error(error.message);
    out.push(...(data ?? []).map((p) => ({ id: p.id, slug: p.slug })));
  }
  return out;
}

async function main() {
  if (SLUGS.length > 0 && !flag('--lines')) throw new Error('slugs go with --lines');
  // Read after the environment above: these build their clients from it.
  const { runCodex } = await import('../../apps/web/lib/insights/codex.js');
  const { fetchCityDetail } = await import('../../apps/web/lib/cities/detail.js');
  const { fetchAreaDetail } = await import('../../apps/web/lib/cities/area-detail.js');
  const { fetchCityAround, fetchCommunityAround } = await import(
    '../../apps/web/lib/communities/around.js'
  );
  const { filmLinesProblem, filmSource, sha, spaced, strangeWord, tooWide } = await import(
    '../../apps/web/lib/lang/film.js'
  );
  const { appSays, areaLines, aroundLines, cityLines, communityLines } = await import(
    '../../apps/web/lib/lang/lines.js'
  );
  const { filmsWithWords } = await import('../../apps/web/lib/lang/served.js');
  const { readAllPages } = await import('../../apps/web/lib/supabase/paginate.js');
  const { createUncachedServiceClient } = await import('../../apps/web/lib/supabase/server.js');
  const { fetchVerticalVideos } = await import('../../apps/web/lib/feed/vertical-videos.js');
  const { parseCommunityProfile } = await import('../../apps/web/lib/zod/community-profile.js');
  const sb = createUncachedServiceClient();

  const have = new Set<string>();
  const keep = (rows: readonly { lang: string; source_sha: string; model: string }[]) => {
    for (const r of rows) {
      if (AGAIN && BY_A_MODEL.test(r.model) && r.model !== MODEL) continue;
      have.add(`${r.lang} ${r.source_sha}`);
    }
  };
  if (ALL) {
    keep(
      await readAllPages((from, to) =>
        sb
          .from('translations')
          .select('lang, source_sha, model')
          .order('lang')
          .order('source_sha')
          .range(from, to),
      ),
    );
  }
  /** Learn which of these are translated; everything is known already when all is looked over. */
  const look = async (sources: readonly string[]) => {
    if (ALL) return;
    for (let i = 0; i < sources.length; i += HASHES_A_READ) {
      const { data, error } = await sb
        .from('translations')
        .select('lang, source_sha, model')
        .in('source_sha', sources.slice(i, i + HASHES_A_READ).map(sha));
      if (error) throw new Error(error.message);
      keep(data ?? []);
    }
  };
  const missing = (source: string) => OTHERS.filter((l) => !have.has(`${l} ${sha(source)}`));
  let runs = 0;
  let tokens = 0;
  let unanswered = 0;
  /** The plan has no more to give: the rest of the run asks for nothing. */
  let spent = false;
  /** One prompt; null, with why on the console, when it is not answered. */
  const ask = async (label: string, prompt: string, listed: boolean): Promise<string | null> => {
    if (!spent) {
      try {
        const a = await runCodex(prompt, {
          model: MODEL,
          reasoning: 'medium',
          search: false,
          timeoutMs: 5 * 60_000,
          label,
          listed,
          ...(place ? { place } : {}),
        });
        runs += 1;
        tokens += a.tokens ?? 0;
        return a.text;
      } catch (err) {
        const why = err instanceof Error ? err.message : String(err);
        console.warn(`${label}: ${why}`);
        spent = /usage limit/i.test(why);
      }
    }
    unanswered += 1;
    return null;
  };
  /** The English of everything this run wrote a translation of. */
  const wrote = new Set<string>();
  /** The lines each place's pages draw, by its level and id: whose words were written. */
  const wordsOf = new Map<string, Set<string>>();
  const its = (level: Level, id: string, lines: readonly string[]) => {
    const key = `${level} ${id}`;
    const had = wordsOf.get(key) ?? new Set<string>();
    wordsOf.set(key, had);
    for (const l of lines) had.add(l);
  };
  const write = async (
    rows: { lang: Other; kind: 'film' | 'line'; source: string; value: unknown }[],
  ) => {
    if (rows.length === 0) return;
    const { error } = await sb.from('translations').upsert(
      rows.map((r) => ({
        ...r,
        model: MODEL,
        value: r.value as never,
        source_sha: sha(r.source),
      })),
      // `keep` has left out a line a person corrected, so --again never asks for one.
      { onConflict: 'lang,source_sha', ignoreDuplicates: !AGAIN },
    );
    if (error) throw new Error(`write failed: ${error.message}`);
    for (const r of rows) wrote.add(r.source);
  };

  const cut = FILM ? await cutOf(sb, FILM) : null;
  const place = cut?.name ?? (SLUGS.length === 1 ? SLUGS[0] : undefined);

  if (BOTH || flag('--films')) {
    const scripts = cut
      ? new Map(cut.script ? [[FILM ?? '', cut.script]] : [])
      : await scriptsByFilm(sb);
    const jobs = new Map<
      string,
      { lang: Other; source: string; script: string; subtitles: FilmSubtitle[] }
    >();
    const films = cut
      ? new Map(cut.subtitles.length > 0 ? [[FILM ?? '', cut.subtitles]] : [])
      : await filmsWithWords();
    await look([...films.values()].map(filmSource));
    for (const [uid, subtitles] of films) {
      const source = filmSource(subtitles);
      if (cut) {
        if ('community' in cut) its('community', cut.community, [source]);
        else if ('cityId' in cut) its('city', cut.cityId, [source]);
        else its('area', cut.areaId, [source]);
      }
      for (const lang of missing(source)) {
        jobs.set(`${lang} ${source}`, {
          lang,
          source,
          subtitles,
          script: scripts.get(uid) ?? source,
        });
      }
    }
    const todo = [...jobs.values()].slice(0, LIMIT);
    console.log(`films: ${films.size} with subtitles, ${todo.length} translations to make`);
    if (APPLY) {
      let done = 0;
      await each(todo, async ({ lang, source, script, subtitles }) => {
        let wrong: string | null = null;
        for (let turn = 0; turn < 2; turn++) {
          const answer = await ask(
            `translate film ${lang}`,
            filmPrompt(lang, script, subtitles, wrong),
            todo.length <= LISTED,
          );
          if (answer === null) return;
          const lines = filmLines(lang === 'zh' ? spaced(answer) : answer, subtitles.length);
          const wide = tooWide(lines);
          if (wide.length > 0) {
            const shorter = await ask(
              `translate film ${lang}, shorter`,
              shorterPrompt(
                lang,
                wide.map((l) => l[2]),
              ),
              todo.length <= LISTED,
            );
            for (const row of (shorter ?? '').split('\n')) {
              const { n, text } = numbered(row) ?? {};
              const line = wide[Number(n) - 1];
              if (line && text) line[2] = lang === 'zh' ? spaced(text) : text;
            }
          }
          const slip =
            lang === 'zh' || lang === 'ko'
              ? strangeWord(`${source}\n${script}`, lines.map((l) => l[2]).join(' '))
              : null;
          wrong = slip
            ? `"${slip}" is not a word of the English`
            : lines.length > subtitles.length
              ? `${lines.length} rows, where ${subtitles.length} is the most there can be; put two short lines in one`
              : filmLinesProblem(subtitles.length, lines);
          if (wrong === null) {
            await write([{ lang, kind: 'film', source, value: lines }]);
            break;
          }
        }
        if (wrong !== null) {
          console.warn(
            `film "${subtitles[0]?.text}" left in English for ${LANG_NAMES[lang]}: ${wrong}`,
          );
        }
        done += 1;
        if (done % 40 === 0) {
          console.log(`  ${done}/${todo.length}, ${tokens} tokens`);
        }
      });
    }
  }

  if (BOTH || flag('--lines')) {
    const pages = new Set<string>();
    const notes = new Set<string>();
    const add = (into: Set<string>, lines: readonly string[]) => {
      for (const l of lines) if (!appSays(l)) into.add(l);
    };
    let cities: string[];
    let areas: string[];
    let filmed: string[];
    /** With a basic card: read by their own door, and with nothing said of the places around them. */
    const basic = new Map<string, string>();
    if (cut) {
      cities = 'city' in cut ? [cut.city] : [];
      areas = 'area' in cut ? [cut.area] : [];
      filmed = 'community' in cut ? [cut.community] : [];
    } else if (SLUGS.length > 0) {
      const places = await filmedOf(sb, SLUGS);
      for (const p of await basicOf(sb, SLUGS)) basic.set(p.slug, p.id);
      console.log(
        `${SLUGS.length} place(s): ${places.length} with a film, ${basic.size} with a basic card`,
      );
      for (const p of places) basic.delete(p.slug);
      const slugs = [...places.map((p) => p.slug), ...basic.keys()];
      cities = CITY ? slugs : [];
      areas = AREA ? slugs : [];
      filmed = CITY || AREA ? [] : places.map((p) => p.id);
    } else {
      const [city, area] = await Promise.all([
        sb.from('cities').select('slug').eq('status', 'active'),
        sb.from('metro_areas').select('slug').eq('status', 'active'),
      ]);
      const error = city.error ?? area.error;
      if (error) throw new Error(error.message);
      cities = (city.data ?? []).map((c) => c.slug);
      areas = (area.data ?? []).map((a) => a.slug);
      filmed = [...(await fetchVerticalVideos(sb)).byCommunity.keys()];
    }
    await each(cities, async (slug) => {
      // A new city is not `active` until its first film is put on show.
      const city: CityDetailDTO | null = await fetchCityDetail(
        slug,
        basic.has(slug) ? { basic: true } : { offShow: cut !== null },
      );
      if (!city || !(city.videoUrl || basic.has(slug))) return;
      add(pages, cityLines(city));
      its('city', city.id, cityLines(city));
      // Its places, as a community's below; none until the city is on show,
      // and then `film:review live` asks for them (phase1520).
      const around = basic.has(slug) ? null : await fetchCityAround(slug).catch(() => null);
      if (around) {
        add(notes, aroundLines(around));
        its('city', city.id, aroundLines(around));
      }
    });
    await each(areas, async (slug) => {
      const area = await fetchAreaDetail(
        slug,
        basic.has(slug) ? { basic: true } : { offShow: cut !== null },
      );
      if (!area?.id) return;
      add(pages, areaLines(area));
      its('area', area.id, areaLines(area));
    });
    const communities = [...filmed, ...(CITY || AREA ? [] : basic.values())];
    for (let i = 0; i < communities.length; i += 100) {
      const { data, error: failed } = await sb
        .from('communities')
        .select('id, profile')
        .in('id', communities.slice(i, i + 100));
      if (failed) throw new Error(failed.message);
      for (const row of data ?? []) {
        const profile = parseCommunityProfile(row.profile);
        if (profile) {
          add(pages, communityLines(profile));
          its('community', row.id, communityLines(profile));
        }
      }
    }
    await each(filmed, async (id) => {
      const around = await fetchCommunityAround(id, {
        withFilm: true,
        ...(FILM ? { cut: FILM } : {}),
      }).catch(() => null);
      if (around) {
        add(notes, aroundLines(around));
        its('community', id, aroundLines(around));
      }
    });
    for (const l of pages) notes.delete(l);
    await look([...pages, ...notes]);
    for (const [name, all] of [
      ['page lines', pages],
      ['notes on places', notes],
    ] as const) {
      const todo = [...all].filter((l) => missing(l).length > 0).slice(0, LIMIT);
      const chars = todo.reduce((n, l) => n + l.length, 0);
      console.log(`${name}: ${all.size}, ${todo.length} to translate (${chars} characters)`);
      if (!APPLY) continue;
      const batches = Array.from({ length: Math.ceil(todo.length / LINES_A_CALL) }, (_, i) =>
        todo.slice(i * LINES_A_CALL, (i + 1) * LINES_A_CALL),
      );
      let refused = 0;
      let unasked = 0;
      await each(batches, async (batch) => {
        const text = await ask('translate lines', linePrompt(batch), batches.length <= LISTED);
        if (text === null) {
          unasked += batch.length;
          return;
        }
        const said = table(text);
        refused += batch.filter((_, i) => !said.has(i + 1)).length;
        await write(
          batch.flatMap((source, i) =>
            missing(source).flatMap((lang) => {
              const answered = said.get(i + 1)?.[lang];
              const words = answered && lang === 'zh' ? spaced(answered) : answered;
              const slip = lang === 'zh' || lang === 'ko' ? strangeWord(source, words ?? '') : null;
              if (slip)
                console.warn(
                  `"${source}" left in English for ${LANG_NAMES[lang]}: "${slip}" is not a word of the English`,
                );
              return words && !slip
                ? [
                    {
                      lang,
                      kind: 'line' as const,
                      source,
                      value: { text: words },
                    },
                  ]
                : [];
            }),
          ),
        );
      });
      if (refused > 0)
        console.warn(`${name}: ${refused} left in English, the answer did not match`);
      if (unasked > 0) console.warn(`${name}: ${unasked} left in English, no answer was had`);
    }
  }
  console.log(`${runs} answers, ${tokens} tokens`);
  if (!APPLY) return;
  // Which wording put a place's words into the other languages (`content_stamps`,
  // phase1310): a place some of whose words this run wrote, and no other. A
  // look over every film knows no film's place, and stamps none for it.
  for (const [key, lines] of wordsOf) {
    if (![...lines].some((l) => wrote.has(l))) continue;
    const [level, placeId] = key.split(' ') as [Level, string];
    await stamp(sb, { level, placeId, model: MODEL }, ['translation']);
  }
  if (unanswered > 0) {
    writeFileSync(OWED, `${new Date().toISOString()} ${process.argv.slice(2).join(' ')}\n`);
    console.warn(
      `${unanswered} not answered: owed, and asked for by the next run that is answered`,
    );
  } else if (ALL) {
    if (BOTH && LIMIT === Number.POSITIVE_INFINITY) rmSync(OWED, { force: true });
  } else if (runs > 0 && existsSync(OWED)) {
    console.log('something is owed from before: everything is looked over once');
    spawnSync(process.execPath, [...process.execArgv, process.argv[1] ?? '', '--apply'], {
      stdio: 'inherit',
    });
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
