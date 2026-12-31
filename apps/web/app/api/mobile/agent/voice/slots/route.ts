/**
 * Where the phone uploads the agent's two voice recordings (phase458).
 *
 *   POST /api/mobile/agent/voice/slots → 200 { sample: { url, path }, consent: { url, path } }
 *
 * Two signed upload URLs in the private `agent-uploads` bucket, under the
 * caller's own `voice/<agentId>/`. The phone PUTs each WAV there, then names
 * the paths to `POST /api/mobile/agent/voice`, which reads and deletes them.
 */
import { requireAgent } from '@/lib/agent-films/server';
import { timed } from '@/lib/site-health/timed';
import { createServiceClient } from '@/lib/supabase/server';
import { NextResponse } from 'next/server';

export const dynamic = 'force-dynamic';
// A write is cut off at a minute (phase1601): with no limit, one waited 300 s
// on a database that did not answer.
export const maxDuration = 60;

export const POST = timed(
  '/api/mobile/agent/voice/slots',
  'POST',
  async function POST(req: Request) {
    const auth = await requireAgent(req);
    if ('response' in auth) return auth.response;
    const bucket = createServiceClient().storage.from('agent-uploads');
    const stem = `voice/${auth.agent.id}/${crypto.randomUUID()}`;
    const [sample, consent] = await Promise.all(
      ['sample', 'consent'].map((k) => bucket.createSignedUploadUrl(`${stem}-${k}.wav`)),
    );
    if (!sample?.data || !consent?.data) {
      return NextResponse.json({ error: 'upload_unavailable' }, { status: 500 });
    }
    return NextResponse.json({
      sample: { url: sample.data.signedUrl, path: sample.data.path },
      consent: { url: consent.data.signedUrl, path: consent.data.path },
    });
  },
);
