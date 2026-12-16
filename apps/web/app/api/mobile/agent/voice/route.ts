/**
 * The agent's own voice for their Spotlights' narration (phase440).
 *
 *   POST   /api/mobile/agent/voice  { samplePath, consentPath } | { sample, consent }
 *                                                         → 200 { agent } | 400 | 422 { error } | 502
 *   DELETE /api/mobile/agent/voice                        → 200 { agent }
 *
 * Owner 2026-11-29: 「一句一句自己念不好 agent提供声音 我们帮他自动生成」. The
 * agent records a short sample and reads Google's consent statement aloud;
 * this hands both to Gemini voice replication (`POST /v1beta/voices`,
 * stored in Percho's project) and keeps the returned voice id on the agent.
 * The render worker then voices that agent's Spotlights in it when the
 * Spotlight's narration is set to theirs. Google verifies that the consent is
 * spoken by the voice in the sample; a refusal comes back as 422 with
 * Google's reason. A new recording replaces the old voice, and DELETE removes
 * it from Google and from the agent.
 *
 * The recordings themselves are not kept by Percho. Since phase458 the phone
 * uploads them first (`voice/slots`) and names their paths, which must be
 * under the caller's own `voice/<agentId>/`; they are read here and deleted
 * whatever Google answers. The inline base64 body of phase440 still works.
 */
import { agentCard, agentOf, requireAgent, useVoiceCut } from '@/lib/agent-films/server';
import { timed } from '@/lib/site-health/timed';
import { createServiceClient } from '@/lib/supabase/server';
import { VoiceCreate } from '@/lib/zod/agent-films';
import { NextResponse } from 'next/server';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

const GEMINI = 'https://generativelanguage.googleapis.com/v1beta';
const MODEL = 'gemini-3.8-flash-tts';

function geminiKey(): string {
  const key = process.env.GEMINI_API_KEY;
  if (!key) throw new Error('GEMINI_API_KEY not set');
  return key;
}

/** A WAV is RIFF....WAVE in its first twelve bytes. */
function isWav(b64: string): boolean {
  const head = Buffer.from(b64.slice(0, 16), 'base64');
  return (
    head.subarray(0, 4).toString('ascii') === 'RIFF' &&
    head.subarray(8, 12).toString('ascii') === 'WAVE'
  );
}

async function deleteVoice(id: string): Promise<void> {
  await fetch(`${GEMINI}/voices/${encodeURIComponent(id)}`, {
    method: 'DELETE',
    headers: { 'x-goog-api-key': geminiKey() },
  }).catch(() => {});
}

/** The id in Gemini's answer, wherever this version of the API puts it. */
function voiceIdOf(json: Record<string, unknown>): string | null {
  const nested = json.replicated_voice as { id?: unknown } | undefined;
  const candidates = [json.id, nested?.id, json.name];
  for (const c of candidates) {
    if (typeof c === 'string' && c.length > 0) return c.replace(/^voices\//, '');
  }
  return null;
}

/**
 * Both recordings as base64: inline, or read from the caller's own uploads —
 * which are then deleted, Percho keeps no recording. Null when a path is not
 * the caller's or a file is missing.
 */
async function recordingsOf(
  body: VoiceCreate,
  agentId: string,
): Promise<{ sample: string; consent: string } | null> {
  if ('sample' in body) return body;
  const own = `voice/${agentId}/`;
  const paths = [body.samplePath, body.consentPath];
  if (!paths.every((p) => p.startsWith(own) && !p.includes('..'))) return null;
  const bucket = createServiceClient().storage.from('agent-uploads');
  try {
    const files = await Promise.all(paths.map((p) => bucket.download(p)));
    if (files.some((f) => !f.data)) return null;
    const [sample, consent] = await Promise.all(
      files.map(async (f) => Buffer.from(await (f.data as Blob).arrayBuffer()).toString('base64')),
    );
    return sample && consent ? { sample, consent } : null;
  } finally {
    await bucket.remove(paths).catch(() => {});
  }
}

export const POST = timed('/api/mobile/agent/voice', 'POST', async function POST(req: Request) {
  const auth = await requireAgent(req);
  if ('response' in auth) return auth.response;

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'invalid_json' }, { status: 400 });
  }
  const parsed = VoiceCreate.safeParse(body);
  if (!parsed.success) return NextResponse.json({ error: 'invalid_input' }, { status: 400 });
  const audio = await recordingsOf(parsed.data, auth.agent.id);
  if (!audio || !isWav(audio.sample) || !isWav(audio.consent)) {
    return NextResponse.json({ error: 'invalid_input' }, { status: 400 });
  }

  const res = await fetch(`${GEMINI}/voices`, {
    method: 'POST',
    headers: { 'x-goog-api-key': geminiKey(), 'content-type': 'application/json' },
    body: JSON.stringify({
      store: true,
      voice: {
        model: MODEL,
        type: 'replicated',
        display_name: `percho-agent-${auth.agent.id}`,
        replicated: {
          source_audio: { mime_type: 'audio/wav', data: audio.sample },
          consent_audio: { mime_type: 'audio/wav', data: audio.consent },
        },
      },
    }),
  });
  const json = (await res.json().catch(() => ({}))) as Record<string, unknown>;
  if (!res.ok) {
    const message =
      (json.error as { message?: string } | undefined)?.message ?? `HTTP ${res.status}`;
    console.warn('[mobile/agent/voice] gemini refused', res.status, message.slice(0, 200));
    // 4xx is Google refusing the recordings (consent not matched, too short,
    // not a person); 5xx is theirs.
    return NextResponse.json(
      { error: 'voice_refused', message },
      { status: res.status >= 500 ? 502 : 422 },
    );
  }
  const voiceId = voiceIdOf(json);
  if (!voiceId) {
    console.error('[mobile/agent/voice] no voice id in', Object.keys(json).join(','));
    return NextResponse.json(
      { error: 'voice_refused', message: 'No voice came back.' },
      { status: 502 },
    );
  }

  const previous = auth.agent.voice_id;
  const { error } = await createServiceClient()
    .from('agents')
    .update({ voice_id: voiceId, voice_created_at: new Date().toISOString() })
    .eq('id', auth.agent.id);
  if (error) {
    await deleteVoice(voiceId);
    return NextResponse.json({ error: 'save_failed' }, { status: 500 });
  }
  if (previous && previous !== voiceId) await deleteVoice(previous);
  // Recorded once; no Spotlight changes voice by itself — each is the agent's
  // choice, a paid one (phase472). A NEW recording remakes only the cuts the
  // agent already has in their voice, which would otherwise speak in the old.
  if (previous) {
    const db = createServiceClient();
    const { data: own } = await db.from('agent_films').select('id').eq('agent_id', auth.agent.id);
    const ids = (own ?? []).map((f) => f.id);
    const { data: voiced } = ids.length
      ? await db
          .from('tour_assemblies')
          .select('agent_film_id')
          .eq('narration_voice', 'agent')
          .in('agent_film_id', ids)
      : { data: [] };
    const films = new Set(
      (voiced ?? []).flatMap((r) => (r.agent_film_id ? [r.agent_film_id] : [])),
    );
    for (const f of films) await useVoiceCut(f, 'agent', true).catch(() => 'none');
  }

  const agent = await agentOf(auth.user.id);
  return agent
    ? NextResponse.json({ agent: agentCard(agent) })
    : NextResponse.json({ error: 'save_failed' }, { status: 500 });
});

export const DELETE = timed(
  '/api/mobile/agent/voice',
  'DELETE',
  async function DELETE(req: Request) {
    const auth = await requireAgent(req);
    if ('response' in auth) return auth.response;
    const previous = auth.agent.voice_id;
    const db = createServiceClient();
    await db
      .from('agents')
      .update({ voice_id: null, voice_created_at: null })
      .eq('id', auth.agent.id);
    // A Spotlight set to the agent's voice goes back to Percho's.
    await db.from('agent_films').update({ narration: 'percho' }).eq('agent_id', auth.agent.id);
    if (previous) await deleteVoice(previous);
    const agent = await agentOf(auth.user.id);
    return agent
      ? NextResponse.json({ agent: agentCard(agent) })
      : NextResponse.json({ error: 'save_failed' }, { status: 500 });
  },
);
