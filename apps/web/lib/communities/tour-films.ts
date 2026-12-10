/**
 * What each place's film is made of, for the admin's Community and City lists
 * (phase871 — owner: 「你应该显示的是有多少照片被用 按照几个部分每个部分几张
 * 多少时长 以及管线进行状态」). The lists used to show POIs, Cuts and 30-day
 * watches, which most rows had none of and which said nothing about the film.
 *
 * The film described is the one on show: the newest ready cut that is not off
 * air (`isOffAir`). A place whose only cuts are off air is described by the
 * newest of those, marked off air. A ready off-air cut made after the one on
 * show is a cut waiting for review.
 */

import { isOffAir } from '@/lib/poi/tour-steps/assemble';
import type { createServiceClient } from '@/lib/supabase/server';

export type FilmSection = { name: string; photos: number; seconds: number };

export type FilmSummary = {
  /** Shots in the film — one photo each. */
  photos: number;
  /** The picture's length: the shots' durations added up. */
  seconds: number;
  /** The film's parts (each shot's `bucket`), in the order they first play. */
  sections: FilmSection[];
};

/** "daily_errands" → "Daily errands". */
function sectionName(bucket: unknown): string {
  const s = typeof bucket === 'string' && bucket.trim() ? bucket.trim() : 'other';
  const words = s.replace(/_/g, ' ');
  return words.charAt(0).toUpperCase() + words.slice(1);
}

/** Null when the cut has no shots. */
export function summarizeFilm(clips: unknown): FilmSummary | null {
  if (!Array.isArray(clips) || clips.length === 0) return null;
  const sections = new Map<string, FilmSection>();
  let seconds = 0;
  for (const c of clips) {
    const clip = (c && typeof c === 'object' ? c : {}) as {
      bucket?: unknown;
      duration_s?: unknown;
    };
    const d =
      typeof clip.duration_s === 'number' && Number.isFinite(clip.duration_s) ? clip.duration_s : 0;
    const name = sectionName(clip.bucket);
    const s = sections.get(name) ?? { name, photos: 0, seconds: 0 };
    s.photos += 1;
    s.seconds += d;
    sections.set(name, s);
    seconds += d;
  }
  return { photos: clips.length, seconds, sections: [...sections.values()] };
}

/** "1:57" */
export function formatLength(seconds: number): string {
  const s = Math.round(seconds);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

export type CutRow = {
  id: string;
  placeId: string;
  status: string;
  created_at: string;
  updated_at: string | null;
  cf_stream_uid?: string | null;
};

export type FilmPick = {
  /** The cut the list describes. */
  id: string;
  /** Its Stream video, for the row's thumbnail. */
  uid: string | null;
  /** True when no cut is on show and this one is off air. */
  offAir: boolean;
  /** A ready off-air cut made after the one on show — waiting for review. */
  review: boolean;
};

const ms = (iso: string | null) => (iso ? Date.parse(iso) : Number.NEGATIVE_INFINITY);

/** Per place, which cut to describe. Places with no ready cut are absent. */
export function pickFilms(cuts: readonly CutRow[]): Map<string, FilmPick> {
  const shown = new Map<string, CutRow>();
  const offAir = new Map<string, CutRow>();
  for (const c of cuts) {
    if (c.status !== 'ready') continue;
    // Off-air cuts all carry one `created_at`; the newer work is `updated_at`.
    if (isOffAir(c.created_at)) {
      const cur = offAir.get(c.placeId);
      if (!cur || ms(c.updated_at) > ms(cur.updated_at)) offAir.set(c.placeId, c);
    } else {
      const cur = shown.get(c.placeId);
      if (!cur || ms(c.created_at) > ms(cur.created_at)) shown.set(c.placeId, c);
    }
  }
  const out = new Map<string, FilmPick>();
  for (const [placeId, c] of shown) {
    const waiting = offAir.get(placeId);
    out.set(placeId, {
      id: c.id,
      uid: c.cf_stream_uid ?? null,
      offAir: false,
      review: !!waiting && ms(waiting.updated_at) > ms(c.created_at),
    });
  }
  for (const [placeId, c] of offAir) {
    if (!out.has(placeId))
      out.set(placeId, { id: c.id, uid: c.cf_stream_uid ?? null, offAir: true, review: true });
  }
  return out;
}

type Sb = ReturnType<typeof createServiceClient>;

/** The picked cuts' shots, summarized, by cut id. */
export async function loadFilmSummaries(
  sb: Sb,
  table: 'tour_assemblies' | 'city_tour_assemblies',
  ids: readonly string[],
): Promise<Map<string, FilmSummary>> {
  const out = new Map<string, FilmSummary>();
  for (let i = 0; i < ids.length; i += 100) {
    const { data, error } = await sb
      .from(table)
      .select('id, ordered_clips')
      .in('id', ids.slice(i, i + 100));
    if (error) throw new Error(`film shots read failed: ${error.message}`);
    for (const r of data ?? []) {
      const s = summarizeFilm(r.ordered_clips);
      if (s) out.set(r.id, s);
    }
  }
  return out;
}

/** A film step left for the Mac and not finished, by place id. */
export async function loadOpenMacSteps(
  sb: Sb,
): Promise<Map<string, { step: string; running: boolean }>> {
  const { data, error } = await sb
    .from('host_commands')
    .select('target, args, started_at')
    .eq('action', 'tour-step')
    .is('done_at', null)
    .order('id', { ascending: false })
    .limit(200);
  if (error) throw new Error(`Mac queue read failed: ${error.message}`);
  const out = new Map<string, { step: string; running: boolean }>();
  for (const r of data ?? []) {
    const a = r.args;
    const id = a && typeof a === 'object' && !Array.isArray(a) ? a.communityId : null;
    if (typeof id === 'string' && !out.has(id)) {
      out.set(id, { step: r.target, running: !!r.started_at });
    }
  }
  return out;
}
