/**
 * `retell` step (phase1162): the film a run holds, its photos and their order
 * untouched, given new lines written from facts. See `tour-orchestrator/retell.ts`.
 *
 *   pnpm tour <slug> --run <id> --steps retell,generate,assemble --off-air
 *
 * Changes nothing but the run's lines and how long each still is held: no
 * photo is chosen, approved or set aside, and the music stays. On the Mac.
 *
 * Since phase1373 it is told from the community's Facts as they stand today
 * (`ownFactsOf`), with where the place sits read off the map as facts among them (`whereFacts`),
 * and nothing is searched for: what was found out about a place when its film
 * was made is what is known of it (owner 2026-12-27: 「用旧的 research 结果」),
 * and for a film made before places were looked up, what its research said of
 * the place. `--regroup` puts the same pictures together by kind first
 * (`film-kind.ts`); the first picture stays the first.
 */

import { stamp } from '@/lib/content/stamps';
import { TOUR_XFADE_S } from '@/lib/feed/tour-segments';
import { filmKind, regroup } from '../tour-orchestrator/film-kind';
import {
  type NarrationResult,
  buildSections,
  voiceForCommunity,
} from '../tour-orchestrator/narration';
import { type FilmFacts, forTheBuyer, isStory } from '../tour-orchestrator/place-facts';
import {
  type RetellAsk,
  laidShots,
  readRetell,
  retellPrompt,
  retellSeconds,
} from '../tour-orchestrator/retell';
import { onScreenS } from '../tour-orchestrator/scheduler';
import {
  type Telling,
  isWhole,
  mustKnow,
  namedTelling,
  tellingForCommunity,
} from '../tour-orchestrator/telling';
import { withoutPaperwork } from '../tour-orchestrator/told-script';
import { countWords } from '../tour-orchestrator/vo-pass';
import { namedSeconds } from './film-length';
import { whereFacts } from './opening-where';
import { ownFactsOf } from './own-facts';
import { factsOn } from './place-facts';
import {
  chainsNear,
  cityTellings,
  placeKey,
  researchedWhy,
  scripted,
  stampOf,
  unseenSchoolsOf,
} from './plan';
import { type RunRow, type TourDb, saveStep } from './shared';
import { madeClips } from './shots';

interface FilmShot {
  photo_id: string;
  poi_id?: string | null;
  poi_name?: string | null;
  label?: string | null;
  label_distance?: string | null;
  bucket?: string | null;
  engine?: string | null;
  duration_s: number;
  clip_s?: number;
}

/** How a film is told over its photographs. */
interface TellOpts {
  /** `neighbor`, `guide` or `one-story`; else the one its facts ask for. */
  telling?: Telling | null;
  /** Lines written for this film before, to keep where they fit. */
  liked?: readonly string[];
  /** The film's present first sentence, to stay. */
  opening?: string;
  /** The same pictures put together by kind (`regroup`) before they are told. */
  regroup?: boolean;
  /** The voice it is spoken in already. */
  voice?: string;
}

/**
 * The lines of a community's film, written over these photographs: a film on
 * show told again (`runRetell`), one whose photographs a reviewer swapped, and
 * a new one whose photographs are just chosen (`tellFilm`, phase1419) — one
 * prompt for all three. Nothing is saved but what the map says of where the
 * community sits. Null when no script came back.
 */
export async function tellOver<S extends FilmShot>(
  sb: TourDb,
  run: RunRow,
  asCut: readonly S[],
  opts: TellOpts = {},
) {
  const photoIds = asCut.map((s) => s.photo_id);
  const outside = [
    ...new Set(asCut.filter((s) => s.bucket !== 'amenities').map((s) => s.poi_id ?? '')),
  ].filter(Boolean);
  const [{ data: photos }, { data: pois }, { data: community }, made, own, where] =
    await Promise.all([
      sb.from('poi_photos').select('id, ai_tags').in('id', photoIds),
      sb.from('pois').select('id, display_name, primary_type, types, note').in('id', outside),
      sb
        .from('communities')
        .select('name, city, state, narration_voice')
        .eq('id', run.entity_id)
        .single(),
      madeClips(sb, photoIds),
      ownFactsOf(sb, run.entity_id),
      // Kept on the run once read: the free router answers one caller at a time, so a
      // batch reads them before it tells (`where_facts`), and a send-back tells the same.
      (run.step_results.where_facts as { facts?: string[] } | undefined)?.facts ??
        whereFacts(sb, run.entity_id),
    ]);
  if (!community) throw new Error('no such community');
  if (!run.step_results.where_facts) await saveStep(sb, run, 'where_facts', { facts: where });
  const seenOf = new Map(
    (photos ?? []).map((p) => [
      p.id,
      (p.ai_tags as { description?: string } | null)?.description ?? '',
    ]),
  );
  const seen = (id: string) => seenOf.get(id) ?? '';
  const poiOf = new Map((pois ?? []).map((p) => [p.id, p]));
  const kindOf = (s: FilmShot) =>
    filmKind({
      bucket: s.bucket,
      primaryType: poiOf.get(s.poi_id ?? '')?.primary_type,
      types: poiOf.get(s.poi_id ?? '')?.types,
      name: s.label ?? s.poi_name ?? '',
    });
  const film = opts.regroup
    ? regroup(asCut, (s) => ({
        kind: kindOf(s),
        place: s.poi_id ?? s.label ?? s.poi_name ?? '',
        name: s.label ?? s.poi_name ?? '',
      }))
    : asCut;
  const shots = film.map((s) => {
    const clip = made.get(s.photo_id);
    return clip === undefined ? s : { ...s, clip_s: clip };
  });
  // What is held, and no search: a place looked up for this film, else what its research said of it.
  const kept = factsOn(run.step_results);
  const why = researchedWhy(
    (run.step_results.agent_research as { agents?: Record<string, unknown> } | undefined)?.agents,
  );
  // Its owner let it have a film with no picture of itself: its paperwork is not told over others' places.
  const unseen = !film.some((s) => s.bucket === 'amenities');
  const facts: FilmFacts = {
    neighborhood: unseen ? withoutPaperwork(kept?.neighborhood ?? []) : (kept?.neighborhood ?? []),
    places: Object.fromEntries(
      outside.flatMap((id) => {
        const said = why.get(placeKey(poiOf.get(id)?.display_name ?? ''));
        const notes = kept?.places[id] ?? { facts: said ? [{ fact: said, source: '' }] : [] };
        const shot = asCut.find((s) => s.poi_id === id);
        return shot
          ? [[id, forTheBuyer(notes, { kind: kindOf(shot), line: poiOf.get(id)?.note })]]
          : [];
      }),
    ),
  };
  const named = opts.telling ?? namedTelling(run.step_results);
  const city = await cityTellings(sb, run.entity_id);
  const picked = named
    ? null
    : tellingForCommunity({
        // Where nothing was looked up for the film, its Facts are what there is to tell.
        stories:
          facts.neighborhood.filter(isStory).length || own.filter((f) => f.side === 'good').length,
        own: new Set(
          film
            .filter((s) => s.bucket === 'amenities' && !isWhole(s.label ?? s.poi_name ?? ''))
            .map((s) => s.label ?? s.poi_name),
        ).size,
        unseen,
        used: city.used,
      });
  const telling = picked?.key ?? (named as Telling);
  const ask: RetellAsk = {
    ...community,
    telling,
    ...(city.heard.length ? { others: city.heard } : {}),
    mustKnow: mustKnow(telling),
    ...(own.length ? { own } : {}),
    ...(where.length ? { where } : {}),
    chains: (await chainsNear(sb, run.entity_id)).map((c) => c.name),
    frames: shots.map((s) => ({
      place: s.label ?? s.poi_name ?? '',
      placeId: s.bucket === 'amenities' ? null : (s.poi_id ?? null),
      seen: seen(s.photo_id),
      kind: kindOf(s),
      ...(s.bucket !== 'amenities' && s.label_distance && s.label_distance !== '0 mi'
        ? { away: s.label_distance }
        : {}),
      ...(s.clip_s === undefined ? {} : { clip_s: s.clip_s }),
    })),
    facts,
    seconds: namedSeconds(run.step_results) ?? retellSeconds(film.length),
    year: new Date().getFullYear(),
    unseenSchools: (await unseenSchoolsOf(sb, run.entity_id, outside)).map((s) => s.name),
    ...(opts.opening ? { opening: opts.opening } : {}),
    ...(opts.liked?.length ? { liked: opts.liked } : {}),
  };
  const best = await scripted(
    `retell ${run.entity_id}`,
    community.name,
    (last) => retellPrompt(ask, last),
    (text) => readRetell(text, ask),
  );
  if (!best) return null;
  await stamp(sb, stampOf(run), ['lines.retell']);

  const timed = laidShots(shots, best.lines);
  const sections = buildSections(timed, TOUR_XFADE_S, true);
  const narration: NarrationResult = {
    ok: true,
    sections,
    segments: best.lines.flatMap((line, i) => {
      const at = sections[i];
      if (!at) return [];
      const { index, startClip, endClip, startS, endS } = at;
      const words = countWords(line.text);
      const rests = line.facts?.length ? { facts: line.facts } : {};
      return [
        {
          index,
          startClip,
          endClip,
          startS,
          endS,
          text: line.text,
          words,
          trimmed: false,
          ...rests,
        },
      ];
    }),
    voice: opts.voice ?? voiceForCommunity(run.entity_id, [], community.narration_voice),
    angles: [],
    warnings: best.problems,
  };
  return {
    shots: timed,
    narration,
    picked,
    story: {
      key: telling,
      why: picked?.why ?? 'named for this film',
      ...(best.theme ? { theme: best.theme } : {}),
      // A send-back of this film swaps the marked photos and is told again (`plan.ts`).
      retold: { regroup: Boolean(opts.regroup) },
    },
  };
}

export async function runRetell(
  sb: TourDb,
  run: RunRow,
  opts: Omit<TellOpts, 'opening' | 'voice'> & {
    /** The film's present first sentence stays. */
    keepOpening?: boolean;
  } = {},
) {
  const step = run.step_results.photos as unknown as
    | { shots?: FilmShot[]; narration?: { voice?: string; segments?: Array<{ text?: string }> } }
    | undefined;
  const asCut = step?.shots ?? [];
  if (run.scope.kind !== 'community' || asCut.length === 0) {
    return { error: 'no_film', message: 'this run holds no community film to retell' };
  }
  const { keepOpening, ...how } = opts;
  const opening = keepOpening ? step?.narration?.segments?.[0]?.text : undefined;
  const voice = step?.narration?.voice;
  const told = await tellOver(sb, run, asCut, {
    ...how,
    ...(opening ? { opening } : {}),
    ...(voice ? { voice } : {}),
  });
  if (!told) return { error: 'narration_failed', message: 'no script came back — retell again' };
  const { shots, narration, picked, story } = told;
  await saveStep(sb, run, 'photos', { ...step, shots, narration, story });
  if (picked) await saveStep(sb, run, 'telling', { ...picked, chosen: true });
  return {
    ok: true,
    told: { key: story.key, why: story.why, theme: story.theme ?? null },
    shots: shots.length,
    seconds: Number(onScreenS(shots.map((s) => s.duration_s)).toFixed(1)),
    lines: narration.segments.length,
    warnings: narration.warnings,
  };
}
