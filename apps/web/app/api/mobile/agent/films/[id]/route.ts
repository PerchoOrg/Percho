/**
 * One of the agent's films, with its material (phase426).
 *
 *   GET /api/mobile/agent/films/<id> → 200 { film } | 401 | 403 | 404
 *     (`film.canPublish`: the caller is the super admin and may publish it — phase555)
 *
 *   PATCH /api/mobile/agent/films/<id> body { showName?, narration?, active? } → 200 { film } | 400 | 404 | 409
 *
 *   DELETE /api/mobile/agent/films/<id> → 200 { deleted: true } | 401 | 403 | 404
 *
 * Another agent's film reads as 404, not 403: the id says nothing about
 * whether it exists. PATCH sets the Spotlight's two options (phase439):
 * whether the agent's name and photo ride on the video, and whose voice
 * narrates it — the agent's needs a recorded voice first (409 `no_voice`).
 * A change is picked up the next time Percho cuts the Spotlight. `active`
 * switches a live Spotlight off and on at once (phase451; owner: 「状态管理
 * 可以activate deactivate delete」): off, its cuts play nowhere — not in the
 * feed, not on its share link. Only a live one can be switched (409
 * `not_live`).
 *
 * DELETE removes the Spotlight for good: its row (its material's rows and its
 * cuts go with it — `on delete cascade`), the uploaded files, the Stream
 * videos of its material and of its cuts, and the copies Percho took into the community's photo pool are
 * set rejected so no film of Percho's picks them up again.
 */
import { canPublish } from '@/lib/agent-films/rules';
import {
  actingAgentId,
  filmDetail,
  portraitAllowed,
  requireAgent,
  useVoiceCut,
} from '@/lib/agent-films/server';
import { deleteVideo } from '@/lib/cloudflare/stream';
import { timed } from '@/lib/site-health/timed';
import { createServiceClient } from '@/lib/supabase/server';
import { FilmOptions } from '@/lib/zod/agent-films';
import { NextResponse } from 'next/server';

export const dynamic = 'force-dynamic';
// A write is cut off at a minute (phase1601): with no limit, one waited 300 s
// on a database that did not answer.
export const maxDuration = 60;

export const GET = timed(
  '/api/mobile/agent/films/[id]',
  'GET',
  async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
    const auth = await requireAgent(req);
    if ('response' in auth) return auth.response;
    const { id } = await params;
    const film = await filmDetail(await actingAgentId(auth.agent, id), id);
    if (!film) return NextResponse.json({ error: 'not_found' }, { status: 404 });
    // The super admin's Publish button (phase555).
    const publishable = auth.agent.super_admin && canPublish(film.status, film.film !== null);
    return NextResponse.json({ film: { ...film, canPublish: publishable } });
  },
);

export const PATCH = timed(
  '/api/mobile/agent/films/[id]',
  'PATCH',
  async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
    const auth = await requireAgent(req);
    if ('response' in auth) return auth.response;
    const { id } = await params;

    let body: unknown;
    try {
      body = await req.json();
    } catch {
      return NextResponse.json({ error: 'invalid_json' }, { status: 400 });
    }
    const parsed = FilmOptions.safeParse(body);
    if (!parsed.success) return NextResponse.json({ error: 'invalid_input' }, { status: 400 });
    const owner = await actingAgentId(auth.agent, id);
    if (parsed.data.narration === 'agent') {
      // The Spotlight's agent's voice — the caller's unless the super admin acts for them.
      const { data: who } = await createServiceClient()
        .from('agents')
        .select('voice_id')
        .eq('id', owner)
        .maybeSingle();
      if (!who?.voice_id) return NextResponse.json({ error: 'no_voice' }, { status: 409 });
    }
    // The talking portrait is a paid cut: only for agents it is switched on for
    // (phase505). Switching it off is always allowed.
    if (parsed.data.portrait === true && !(await portraitAllowed(owner))) {
      return NextResponse.json({ error: 'portrait_not_enabled' }, { status: 403 });
    }
    if (parsed.data.active !== undefined) {
      const film = await filmDetail(owner, id);
      if (!film) return NextResponse.json({ error: 'not_found' }, { status: 404 });
      if (film.status !== 'live') return NextResponse.json({ error: 'not_live' }, { status: 409 });
    }

    const patch = {
      ...(parsed.data.showName !== undefined ? { show_name: parsed.data.showName } : {}),
      ...(parsed.data.narration !== undefined ? { narration: parsed.data.narration } : {}),
      ...(parsed.data.active !== undefined ? { active: parsed.data.active } : {}),
      ...(parsed.data.portrait !== undefined ? { portrait: parsed.data.portrait } : {}),
    };
    const { data, error } = await createServiceClient()
      .from('agent_films')
      .update(patch)
      .eq('id', id)
      .eq('agent_id', owner)
      .select('id');
    if (error) return NextResponse.json({ error: 'save_failed' }, { status: 500 });
    if (!data?.length) return NextResponse.json({ error: 'not_found' }, { status: 404 });
    // The voice switches the cut that plays, at once when it exists (phase471).
    // ...and so does the talking portrait (phase475).
    if (parsed.data.narration || parsed.data.portrait !== undefined) await useVoiceCut(id);
    return NextResponse.json({ film: await filmDetail(owner, id) });
  },
);

export const DELETE = timed(
  '/api/mobile/agent/films/[id]',
  'DELETE',
  async function DELETE(req: Request, { params }: { params: Promise<{ id: string }> }) {
    const auth = await requireAgent(req);
    if ('response' in auth) return auth.response;
    const { id } = await params;
    const owner = await actingAgentId(auth.agent, id);
    const db = createServiceClient();

    const { data: film } = await db
      .from('agent_films')
      .select('id')
      .eq('id', id)
      .eq('agent_id', owner)
      .maybeSingle();
    if (!film) return NextResponse.json({ error: 'not_found' }, { status: 404 });

    const { data: media } = await db
      .from('agent_film_media')
      .select('storage_path, cf_video_id, poi_photo_id')
      .eq('film_id', id);
    const rows = media ?? [];
    const { data: cuts } = await db
      .from('tour_assemblies')
      .select('cf_stream_uid')
      .eq('agent_film_id', id);
    const copies = rows.flatMap((m) => (m.poi_photo_id ? [m.poi_photo_id] : []));
    if (copies.length > 0)
      await db.from('poi_photos').update({ status: 'rejected' }).in('id', copies);

    const { error } = await db.from('agent_films').delete().eq('id', id);
    if (error) return NextResponse.json({ error: 'delete_failed' }, { status: 500 });

    // The files go after the rows: a file left behind is storage, a row left
    // pointing at a missing file is a broken grid.
    const paths = rows.flatMap((m) => (m.storage_path ? [m.storage_path] : []));
    if (paths.length > 0) await db.storage.from('agent-uploads').remove(paths);
    await Promise.all(
      [
        ...rows.flatMap((m) => (m.cf_video_id ? [m.cf_video_id] : [])),
        ...(cuts ?? []).flatMap((c) => (c.cf_stream_uid ? [c.cf_stream_uid] : [])),
      ].map((uid) => deleteVideo(uid)),
    );
    return NextResponse.json({ deleted: true });
  },
);
