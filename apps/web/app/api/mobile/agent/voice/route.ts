/**
 * The agent's own voice for their Spotlights' narration (phase440).
 *
 *   POST   /api/mobile/agent/voice  { sample, consent }  → 200 { agent } | 400 | 422 { error } | 502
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
 * The recordings themselves are not kept by Percho.
 */
import { agentCard, agentOf, requireAgent } from '@/lib/agent-films/server';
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

export async function POST(req: Request) {
  const auth = await requireAgent(req);
  if ('response' in auth) return auth.response;

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'invalid_json' }, { status: 400 });
  }
  const parsed = VoiceCreate.safeParse(body);
  if (!parsed.success || !isWav(parsed.data.sample) || !isWav(parsed.data.consent)) {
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
          source_audio: { mime_type: 'audio/wav', data: parsed.data.sample },
          consent_audio: { mime_type: 'audio/wav', data: parsed.data.consent },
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

  const agent = await agentOf(auth.user.id);
  return agent
    ? NextResponse.json({ agent: agentCard(agent) })
    : NextResponse.json({ error: 'save_failed' }, { status: 500 });
}

export async function DELETE(req: Request) {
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
}
