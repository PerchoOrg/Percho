/**
 * The agent's photo — on their card, and on their Spotlights' videos (phase439).
 *
 *   POST  /api/mobile/agent/photo              → 200 { url, path }  (a signed upload URL)
 *   PATCH /api/mobile/agent/photo  { path }    → 200 { agent }      (the upload finished)
 *
 * The phone PUTs a JPEG to the signed URL in the public `avatars` bucket
 * (5 MB, the bucket's own limit) under `agents/<agentId>/`, then says so; the
 * path must be one under the caller's own folder. The public URL becomes
 * `agents.headshot_url`.
 */
import { agentCard, agentOf, requireAgent } from '@/lib/agent-films/server';
import { timed } from '@/lib/site-health/timed';
import { createServiceClient } from '@/lib/supabase/server';
import { PhotoDone } from '@/lib/zod/agent-films';
import { NextResponse } from 'next/server';

export const dynamic = 'force-dynamic';
// A write is cut off at a minute (phase1601): with no limit, one waited 300 s
// on a database that did not answer.
export const maxDuration = 60;

export const POST = timed('/api/mobile/agent/photo', 'POST', async function POST(req: Request) {
  const auth = await requireAgent(req);
  if ('response' in auth) return auth.response;
  const path = `agents/${auth.agent.id}/${crypto.randomUUID()}.jpg`;
  const { data, error } = await createServiceClient()
    .storage.from('avatars')
    .createSignedUploadUrl(path);
  if (error || !data)
    return NextResponse.json({ error: 'upload_provider_failed' }, { status: 502 });
  return NextResponse.json({ url: data.signedUrl, path });
});

export const PATCH = timed('/api/mobile/agent/photo', 'PATCH', async function PATCH(req: Request) {
  const auth = await requireAgent(req);
  if ('response' in auth) return auth.response;
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'invalid_json' }, { status: 400 });
  }
  const parsed = PhotoDone.safeParse(body);
  if (!parsed.success || !parsed.data.path.startsWith(`agents/${auth.agent.id}/`)) {
    return NextResponse.json({ error: 'invalid_input' }, { status: 400 });
  }
  const db = createServiceClient();
  const url = db.storage.from('avatars').getPublicUrl(parsed.data.path).data.publicUrl;
  const { error } = await db.from('agents').update({ headshot_url: url }).eq('id', auth.agent.id);
  if (error) return NextResponse.json({ error: 'save_failed' }, { status: 500 });
  const agent = await agentOf(auth.user.id);
  return agent
    ? NextResponse.json({ agent: agentCard(agent) })
    : NextResponse.json({ error: 'save_failed' }, { status: 500 });
});
