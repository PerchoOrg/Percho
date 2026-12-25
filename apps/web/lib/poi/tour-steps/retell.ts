/**
 * `retell` step (phase1162): the film a run holds, its photos and their order
 * untouched, given new lines written from facts. See `tour-orchestrator/retell.ts`.
 *
 *   pnpm tour <slug> --run <id> --steps retell,generate,assemble --off-air
 *
 * Changes nothing but the run's lines and how long each still is held: no
 * photo is chosen, approved or set aside, and the music stays. On the Mac.
 */

import { stamp } from '@/lib/content/stamps';
import { TOUR_XFADE_S } from '@/lib/feed/tour-segments';
import { buildSections, voiceForCommunity } from '../tour-orchestrator/narration';
import { isStory } from '../tour-orchestrator/place-facts';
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
  aboutPlace,
  isInTown,
  isWhole,
  mustKnow,
  namedTelling,
  tellingForCommunity,
} from '../tour-orchestrator/telling';
import { countWords } from '../tour-orchestrator/vo-pass';
import { namedSeconds } from './film-length';
import { factsFor } from './place-facts';
import { chainsNear, cityTellings, scripted, stampOf, unseenSchoolsOf } from './plan';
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

export async function runRetell(
  sb: TourDb,
  run: RunRow,
  opts: {
    /** `neighbor`, `guide` or `one-story`; else the one its facts ask for. */
    telling?: Telling | null;
    /** Lines written for this film before, to keep where they fit. */
    liked?: readonly string[];
    /** The film's present first sentence stays. */
    keepOpening?: boolean;
  } = {},
) {
  const step = run.step_results.photos as unknown as
    | { shots?: FilmShot[]; narration?: { voice?: string; segments?: Array<{ text?: string }> } }
    | undefined;
  const film = step?.shots ?? [];
  if (run.scope.kind !== 'community' || film.length === 0) {
    return { error: 'no_film', message: 'this run holds no community film to retell' };
  }
  const photoIds = film.map((s) => s.photo_id);
  const outside = [
    ...new Set(film.filter((s) => s.bucket !== 'amenities').map((s) => s.poi_id ?? '')),
  ].filter(Boolean);
  const [{ data: photos }, { data: pois }, { data: community }, made] = await Promise.all([
    sb.from('poi_photos').select('id, ai_tags').in('id', photoIds),
    sb.from('pois').select('id, display_name, formatted_address').in('id', outside),
    sb
      .from('communities')
      .select('name, city, state, narration_voice')
      .eq('id', run.entity_id)
      .single(),
    madeClips(sb, photoIds),
  ]);
  if (!community) throw new Error('no such community');
  const seenOf = new Map(
    (photos ?? []).map((p) => [
      p.id,
      (p.ai_tags as { description?: string } | null)?.description ?? '',
    ]),
  );
  const seen = (id: string) => seenOf.get(id) ?? '';
  const poiOf = new Map((pois ?? []).map((p) => [p.id, p]));
  const shots = film.map((s) => {
    const clip = made.get(s.photo_id);
    return clip === undefined ? s : { ...s, clip_s: clip };
  });
  const facts = await factsFor(
    sb,
    run,
    community,
    outside.map((id) => ({
      id,
      name: poiOf.get(id)?.display_name ?? '',
      address: poiOf.get(id)?.formatted_address ?? null,
      seen: film.filter((s) => s.poi_id === id).map((s) => seen(s.photo_id)),
    })),
    aboutPlace('neighbor'),
  );
  // Its photos keep their order, so an in-town telling, which is an order, cannot be given it.
  const named = opts.telling ?? namedTelling(run.step_results);
  const city = await cityTellings(sb, run.entity_id);
  const picked =
    named && !isInTown(named)
      ? null
      : tellingForCommunity({
          stories: facts.neighborhood.filter(isStory).length,
          own: new Set(
            film
              .filter((s) => s.bucket === 'amenities' && !isWhole(s.label ?? s.poi_name ?? ''))
              .map((s) => s.label ?? s.poi_name),
          ).size,
          used: city.used,
        });
  const telling = picked?.key ?? (named as Telling);
  const ask: RetellAsk = {
    ...community,
    telling,
    ...(city.heard.length ? { others: city.heard } : {}),
    mustKnow: mustKnow(telling),
    chains: (await chainsNear(sb, run.entity_id)).map((c) => c.name),
    frames: shots.map((s) => ({
      place: s.label ?? s.poi_name ?? '',
      placeId: s.bucket === 'amenities' ? null : (s.poi_id ?? null),
      seen: seen(s.photo_id),
      ...(s.bucket !== 'amenities' && s.label_distance && s.label_distance !== '0 mi'
        ? { away: s.label_distance }
        : {}),
      ...(s.clip_s === undefined ? {} : { clip_s: s.clip_s }),
    })),
    facts,
    seconds: namedSeconds(run.step_results) ?? retellSeconds(film.length),
    year: new Date().getFullYear(),
    unseenSchools: (await unseenSchoolsOf(sb, run.entity_id, outside)).map((s) => s.name),
    ...(opts.keepOpening ? { opening: step?.narration?.segments?.[0]?.text } : {}),
    ...(opts.liked?.length ? { liked: opts.liked } : {}),
  };
  const best = await scripted(
    `retell ${run.entity_id}`,
    community.name,
    (last) => retellPrompt(ask, last),
    (text) => readRetell(text, ask),
  );
  if (!best) return { error: 'narration_failed', message: 'no script came back — retell again' };
  await stamp(sb, stampOf(run), ['lines.retell']);

  const timed = laidShots(shots, best.lines);
  const sections = buildSections(timed, TOUR_XFADE_S, true);
  const narration = {
    ok: true,
    sections,
    segments: best.lines.flatMap((line, i) => {
      const at = sections[i];
      if (!at) return [];
      const { index, startClip, endClip, startS, endS } = at;
      const words = countWords(line.text);
      return [{ index, startClip, endClip, startS, endS, text: line.text, words, trimmed: false }];
    }),
    voice:
      step?.narration?.voice ?? voiceForCommunity(run.entity_id, [], community.narration_voice),
    angles: [],
    warnings: best.problems,
  };
  const why = picked?.why ?? 'named for this film';
  await saveStep(sb, run, 'photos', {
    ...step,
    shots: timed,
    narration,
    story: { key: telling, why, ...(best.theme ? { theme: best.theme } : {}) },
  });
  if (picked) await saveStep(sb, run, 'telling', { ...picked, chosen: true });
  return {
    ok: true,
    told: { key: telling, why, theme: best.theme ?? null },
    shots: timed.length,
    seconds: Number(onScreenS(timed.map((s) => s.duration_s)).toFixed(1)),
    lines: narration.segments.length,
    warnings: best.problems,
  };
}
