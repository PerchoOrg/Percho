/**
 * Background music, generated.
 *
 * Owner 2026-08-20: "we need to have a way to use ai generated background
 * music… good background music with different types for different vibe,
 * license is fine, ai generation, review and approve/reject process."
 *
 * WHY LYRIA and not Suno/Udio, which sound better: Suno and Udio have no public
 * API, and their pre-2026 training catalogues were the subject of the label
 * suits. This music goes into commercial real-estate marketing, so provenance
 * matters more than the last increment of quality. Lyria trained on licensed
 * data, and — decisively for us — it is the same `generativelanguage` host and
 * the same GEMINI_API_KEY already used for research, tagging, TTS and photo
 * outpainting. No new vendor, no new billing relationship, so CLAUDE.md §8
 * ("ask before adding a new third-party service") is not even engaged.
 *
 * Two things measured on the first live call, both of which shape the code
 * below: generation takes ~30s, and the safety filter rejects prompts for
 * "unspecified policy reason" without being reproducible — the same prompt
 * minus its timestamp block was blocked, the original passed. So this retries,
 * and the caller must tolerate partial success.
 *
 * Output is 48kHz stereo 192 kbps MP3 carrying an inaudible SynthID watermark.
 * `lyria-4` since phase1277: Google lists the model used before it as legacy.
 */

import type { BgmEnergy, BgmVibe } from './storage';

const LYRIA_MODEL = process.env.GEMINI_MUSIC_MODEL ?? 'lyria-4';
const INTERACTIONS_URL = 'https://generativelanguage.googleapis.com/v1beta/interactions';

/** Per request at the published rate, whatever the length — shown in the admin before generating. */
export const LYRIA_COST_USD = 0.1;

/**
 * The half of the prompt that never changes.
 *
 * Every clause here is a failure this library has actually had. "No vocals"
 * because one imported track had a singer in it. The whole no-swells paragraph
 * because `13-take-a-chance` — the loudest track in the bucket and among the
 * most dynamic — was picked at random for the first narrated Aberdeen cut and
 * the owner heard music that was "too big". A bed that surges fights the voice,
 * and the ducking compressor rides the voice, not the swell.
 */
const BED_RULES = `Instrumental only, no vocals, no singing, no spoken word, no choir, no vocal samples.
This is BACKGROUND music for a short property video. A voice speaks over it for most of its length.
Keep the energy constant from beginning to end: no dramatic swells, no build-ups, no drops,
no key changes, no big finish. Nothing should ever pull attention away from a speaker.
Leave the mid-range uncluttered so a voice sits above it.
It is heard on a phone speaker: keep the bass light and short, and the tune clear above it.`;

interface VibePreset {
  /** The instruments. What the folder is named after. */
  brief: string;
  /** Filename stem for generated tracks. */
  slug: string;
}

export const LYRIA_PRESETS: Record<BgmVibe, VibePreset> = {
  acoustic: {
    slug: 'acoustic',
    brief: `Acoustic. Fingerpicked acoustic guitar, soft ukulele, light hand percussion,
gentle upright bass. Major key. Warm and human — the feeling of a familiar street with
trees on it. Never sentimental.`,
  },
  piano: {
    slug: 'piano',
    brief: `Piano. Felt or lightly damped piano, soft sustained strings, air and space,
very little percussion. Considered and unhurried. Melody matters less than the room
around it.`,
  },
  electronic: {
    slug: 'electronic',
    brief: `Electronic. Mellow analog-sounding synths, soft filtered beat, warm sub bass,
light textural noise. Contemporary and relaxed. Not lo-fi jazz, no vinyl crackle,
no trap hats, no EDM.`,
  },
};

/**
 * How much the music moves, as a phrase for the prompt.
 *
 * The axis that separates a restrained high-end film from a warm entry-level
 * one built out of the same instruments. It used to be smuggled into the
 * folder name — "luxury-ambient" and "modern-corporate" were both piano, and
 * only the energy differed.
 */
const ENERGY_BRIEF: Record<BgmEnergy, string> = {
  still: `Very restrained. Slow, around 70 BPM. Long notes, plenty of silence between
phrases, minimal rhythm. Calm and spacious. Not sad, not somber.`,
  gentle: `Unhurried but present. Around 90 BPM. A steady gentle pulse, friendly and
settled, never triumphant.`,
  moving: `Light forward motion. Around 105 BPM. A clear steady rhythm, bright and
optimistic — moving, but still even from beginning to end.`,
};

/** Seconds to `m:ss`. Anything past 0:59 is a different minute, not "0:82". */
function mmss(total: number): string {
  return `${Math.floor(total / 60)}:${String(Math.round(total % 60)).padStart(2, '0')}`;
}

/** The prompt for one track of a style (`styles.ts`): the same rules, its own brief. */
export function buildStylePrompt(brief: string, seconds: number): string {
  return `Create a ${mmss(seconds)} long instrumental track.
${BED_RULES}

${brief}

${structure(seconds)}`;
}

function structure(seconds: number): string {
  const outroAt = Math.max(16, seconds - 8);
  return `[0:00 - 0:08] Intro: sparse, one or two instruments
[0:08 - ${mmss(outroAt)}] Body: full but restrained, constant energy
[${mmss(outroAt)} - ${mmss(seconds)}] Outro: settle and resolve gently`;
}

export function buildLyriaPrompt(
  vibe: BgmVibe,
  seconds: number,
  energy: BgmEnergy = 'gentle',
  extra?: string,
): string {
  const preset = LYRIA_PRESETS[vibe];
  // A timestamped structure block was present on the call that succeeded and
  // absent on the one the filter blocked. That is one observation, not a
  // finding — but it also genuinely helps, because it is what makes the track
  // open and resolve rather than fade mid-phrase.
  return `${BED_RULES}

${preset.brief}

${ENERGY_BRIEF[energy]}

Total length about ${seconds} seconds.
${structure(seconds)}${extra?.trim() ? `\n\n${extra.trim()}` : ''}`;
}

export interface LyriaTrack {
  bytes: Buffer;
  mimeType: string;
}

/**
 * One track. Retries the blocked-by-policy case, which is not reproducible.
 *
 * Throws on give-up; the route reports per-track outcomes so a batch of four
 * that yields three is still three tracks the owner can review.
 */
export async function generateLyriaTrack(
  prompt: string,
  { attempts = 3, signal }: { attempts?: number; signal?: AbortSignal } = {},
): Promise<LyriaTrack> {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) throw new Error('GEMINI_API_KEY not set');

  let lastError = 'unknown';
  for (let attempt = 1; attempt <= attempts; attempt++) {
    const res = await fetch(INTERACTIONS_URL, {
      method: 'POST',
      headers: {
        'x-goog-api-key': apiKey,
        'content-type': 'application/json',
        'Api-Revision': '2026-05-20',
      },
      body: JSON.stringify({
        model: LYRIA_MODEL,
        input: prompt,
      }),
      signal,
    });

    const json = (await res.json().catch(() => null)) as {
      error?: { code?: string; message?: string };
      steps?: Array<{ content?: Array<{ type?: string; data?: string; mime_type?: string }> }>;
    } | null;

    if (!res.ok || json?.error) {
      lastError = json?.error?.message ?? `HTTP ${res.status}`;
      // Anything other than the flaky content filter is not worth retrying.
      if (json?.error?.code !== 'content_blocked' && res.status < 500) break;
      continue;
    }

    const audio = (json?.steps ?? [])
      .flatMap((s) => s.content ?? [])
      .find((c) => c.type === 'audio' && c.data);
    if (audio?.data) {
      return {
        bytes: Buffer.from(audio.data, 'base64'),
        mimeType: audio.mime_type ?? 'audio/mpeg',
      };
    }
    lastError = 'response carried no audio';
  }
  throw new Error(lastError);
}

/** `ai-warm-20260820-4f2a.mp3` — sorts by date, says where it came from. */
export function lyriaFilename(vibe: BgmVibe, now = new Date()): string {
  const stamp = now.toISOString().slice(0, 10).replace(/-/g, '');
  const id = Math.random().toString(16).slice(2, 6);
  return `ai-${LYRIA_PRESETS[vibe].slug}-${stamp}-${id}.mp3`;
}

/** `porch-light` from "Porch Light", for the filename. */
function titleSlug(title: string): string {
  return (
    title
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 28) || 'untitled'
  );
}

/** `ai-warm-porch-light-4f2a.mp3` — the name says how it sounds. */
export function namedLyriaFilename(vibe: BgmVibe, title: string): string {
  const id = Math.random().toString(16).slice(2, 6);
  return `ai-${LYRIA_PRESETS[vibe].slug}-${titleSlug(title)}-${id}.mp3`;
}

export interface TrackDescription {
  title: string;
  tags: string[];
}

const TAG_MODEL = process.env.GEMINI_VO_MODEL ?? 'gemini-3.5-flash';

/**
 * Name and tag a track, so a person and the planner can both tell them apart.
 *
 * Owner 2026-08-20: "each generated music should have a name to reflect its
 * vibe, and better to have some tags as well so easy for assembly to choose."
 *
 * Derived from the PROMPT rather than from the audio: we asked for exactly
 * these qualities and Lyria delivered against them, so the brief is a fair
 * description — and it costs one cheap text call instead of decoding an mp3
 * server-side, which Vercel cannot do anyway. A failure here is not fatal; the
 * caller falls back to a name built from the vibe.
 */
export async function describeTrack(
  vibe: BgmVibe,
  energy: BgmEnergy = 'gentle',
  extra?: string,
): Promise<TrackDescription | null> {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) return null;
  const prompt = `A short instrumental background music track was just generated to this brief:

${LYRIA_PRESETS[vibe].brief}
${ENERGY_BRIEF[energy]}${extra?.trim() ? `\nAlso: ${extra.trim()}` : ''}

Give it a name and tags.

TITLE: two words, evocative and concrete, the kind of name a production music
library uses — "Porch Light", "Slow Sunday", "Open Water". Not a description,
not a sentence, no colon, no "Track".

TAGS: 4 to 6 single lowercase words a person would search by — the mood, the
main instrument, the pace. No punctuation, no multi-word phrases.

JSON only: {"title": "...", "tags": ["...", "..."]}`;

  try {
    const res = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${TAG_MODEL}:generateContent`,
      {
        method: 'POST',
        headers: { 'x-goog-api-key': apiKey, 'content-type': 'application/json' },
        body: JSON.stringify({
          contents: [{ role: 'user', parts: [{ text: prompt }] }],
          generationConfig: {
            maxOutputTokens: 2048,
            temperature: 1.0,
            responseMimeType: 'application/json',
          },
        }),
      },
    );
    if (!res.ok) return null;
    const data = (await res.json()) as {
      candidates?: { content?: { parts?: { text?: string; thought?: boolean }[] } }[];
    };
    // Thinking models put their reasoning in parts[0]; only non-thought parts
    // are the answer.
    const raw = (data.candidates?.[0]?.content?.parts ?? [])
      .filter((p) => !p.thought)
      .map((p) => p.text ?? '')
      .join('');
    const start = raw.indexOf('{');
    if (start < 0) return null;
    const parsed = JSON.parse(raw.slice(start, raw.lastIndexOf('}') + 1)) as TrackDescription;
    const title = typeof parsed.title === 'string' ? parsed.title.trim().slice(0, 40) : '';
    const tags = Array.isArray(parsed.tags)
      ? parsed.tags
          .filter((t): t is string => typeof t === 'string')
          .map((t) => t.toLowerCase().replace(/[^a-z0-9]/g, ''))
          .filter(Boolean)
          .slice(0, 6)
      : [];
    if (!title) return null;
    return { title, tags };
  } catch {
    return null;
  }
}
