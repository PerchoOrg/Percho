/**
 * POST /api/mobile/feedback — a message from the app (phase665).
 *
 *   body { installId, kind, body, email?, screen, communityId? | cityId? | areaId?,
 *          appVersion?, appBuild?, os?, screenshots: [{ mime }] }
 *   → 200 { id, uploads: [{ url, contentType }] } | 400 | 429 | 500 | 502
 *
 * The You tab's "Send feedback" and a community's, a city's or a metro area's
 * (phase1467) "Something wrong on this page?" (owner 2026-12-04). Anyone may send; a session token, when
 * sent, stamps the user and gives the reply address when none was typed.
 *
 * Screenshots are PUT by the app to the signed targets returned here, into
 * the private `agent-uploads` bucket under `feedback/<id>/` — the bytes never
 * pass through Vercel. The email to the owner goes from the database
 * (`app_feedback_notify()`, a minute later), so it counts them.
 *
 * Two caps per install against a runaway client: `PER_MINUTE` in memory (a
 * soft ceiling, as in `/api/mobile/community-request`) and `PER_DAY` read
 * from the table.
 */

import { mobileUser } from '@/lib/agent-films/server';
import { timed } from '@/lib/site-health/timed';
import { createServiceClient } from '@/lib/supabase/server';
import { rateLimiter } from '@/lib/utils/rate-limit';
import { mobileFeedbackSchema } from '@/lib/zod/mobile-feedback';
import { NextResponse } from 'next/server';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
// A write is cut off at a minute (phase1601): with no limit, one waited 300 s
// on a database that did not answer.
export const maxDuration = 60;

const PER_MINUTE = 3;
const PER_DAY = 20;

const EXT: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/heic': 'heic',
};

const rateLimited = rateLimiter(PER_MINUTE);

export const POST = timed('/api/mobile/feedback', 'POST', async function POST(req: Request) {
  let raw: unknown;
  try {
    raw = await req.json();
  } catch {
    return NextResponse.json({ error: 'invalid_json' }, { status: 400 });
  }
  const parsed = mobileFeedbackSchema.safeParse(raw);
  if (!parsed.success) {
    return NextResponse.json({ error: 'invalid_input' }, { status: 400 });
  }
  const f = parsed.data;

  if (rateLimited(f.installId)) {
    return NextResponse.json({ error: 'rate_limited' }, { status: 429 });
  }

  const db = createServiceClient();
  const since = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
  const { count: today } = await db
    .from('app_feedback')
    .select('id', { count: 'exact', head: true })
    .eq('install_id', f.installId)
    .gte('created_at', since);
  if ((today ?? 0) >= PER_DAY) {
    return NextResponse.json({ error: 'rate_limited' }, { status: 429 });
  }

  const user = await mobileUser(req);
  const id = crypto.randomUUID();
  const paths = f.screenshots.map((s, i) => `feedback/${id}/${i + 1}.${EXT[s.mime] ?? 'jpg'}`);

  const { error } = await db.from('app_feedback').insert({
    id,
    kind: f.kind,
    body: f.body,
    email: f.email ?? user?.email ?? null,
    user_id: user?.id ?? null,
    install_id: f.installId,
    community_id: f.communityId ?? null,
    city_id: f.cityId ?? null,
    // Only named for an area's page: a message from anywhere else is stored
    // without the column, as before it existed.
    ...(f.areaId ? { metro_area_id: f.areaId } : {}),
    screen: f.screen,
    app_version: f.appVersion ?? null,
    app_build: f.appBuild ?? null,
    os: f.os ?? null,
    screenshot_paths: paths,
  });
  if (error) {
    console.error('[mobile/feedback] insert failed', error.code);
    return NextResponse.json({ error: 'save_failed' }, { status: 500 });
  }

  const uploads: { url: string; contentType: string }[] = [];
  for (const [i, path] of paths.entries()) {
    const { data: signed, error: signErr } = await db.storage
      .from('agent-uploads')
      .createSignedUploadUrl(path);
    if (signErr || !signed) {
      // The message is saved; only its pictures are lost.
      console.error('[mobile/feedback] could not sign an upload', signErr?.message);
      return NextResponse.json({ id, uploads, error: 'upload_sign_failed' }, { status: 502 });
    }
    uploads.push({ url: signed.signedUrl, contentType: f.screenshots[i]?.mime ?? 'image/jpeg' });
  }

  return NextResponse.json({ id, uploads });
});
