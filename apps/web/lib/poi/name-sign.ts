/**
 * Which frame of an agent's video shows the community's own name — the sign
 * by the gate (phase655).
 *
 * A video stands in the pipeline as one still, and the still was the middle
 * frame. The owner's 8.7 s walk at The View at Shiloh Ridge opens on the
 * "Shiloh Ridge" monument and pans to a stop sign; the middle frame was the
 * stop sign, so the tagger called it a street, the plan filed it as the
 * neighbourhood and it played fourth (owner 2026-12-03: 「上传的照片和视频也要
 * tag 统一规划 我刚才上传的视频有gate的社区名字 应该是第一个 如果识别到大门旁边
 * 的名字可以取下来 如果自动识别不到就可以用」).
 *
 * So the ingest looks at the whole video, a frame a second, and asks once
 * which frame reads the community's name. That frame becomes the still —
 * tagger, curator and narration then see the gate — and the video opens the
 * film (`names_community` in the scheduler). Not found: the middle frame, as
 * before, and the video takes its usual place.
 */

const VISION_MODEL = process.env.GEMINI_VISION_MODEL ?? 'gemini-3.1-flash-lite';

/** At most this many frames are sent, spread evenly over a longer video. */
export const NAME_SIGN_MAX_FRAMES = 12;

/** The times (s) to sample: one a second from 0.5 s, evenly spread past 12. PURE. */
export function nameSignFrameTimes(durationS: number): number[] {
  if (!(durationS > 0)) return [];
  const last = Math.max(0, durationS - 0.3);
  const count = Math.min(NAME_SIGN_MAX_FRAMES, Math.max(1, Math.floor(last - 0.5) + 1));
  if (count === 1) return [Math.min(0.5, last)];
  const step = Math.max(1, (last - 0.5) / (count - 1));
  return Array.from({ length: count }, (_, i) => Math.round((0.5 + i * step) * 10) / 10);
}

/** The frame index in the model's answer, or null. PURE. */
export function parseNameSignAnswer(raw: string, count: number): number | null {
  const m = raw.match(/\{[\s\S]*\}/);
  if (!m) return null;
  let parsed: unknown;
  try {
    parsed = JSON.parse(m[0]);
  } catch {
    return null;
  }
  const frame = (parsed as { frame?: unknown }).frame;
  return typeof frame === 'number' && Number.isInteger(frame) && frame >= 0 && frame < count
    ? frame
    : null;
}

const PROMPT = (name: string, count: number) =>
  `These ${count} images are frames of ONE video, in order, numbered 0 to ${count - 1}.
Does any frame show the residential community's own name, "${name}" (or a plain shortening of it), readable on a sign, wall, monument or gate?
Street-name signs, stop signs, house numbers and shop signs do not count.
Answer JSON only: {"frame": <the number of the frame where the name reads most clearly>} or {"frame": null}.`;

/**
 * The index of the frame that reads the community's name, or null — also when
 * there is no key or the call fails, since the middle frame is a safe answer.
 */
export async function findNameSignFrame(
  frames: Buffer[],
  communityName: string,
): Promise<number | null> {
  const key = process.env.GEMINI_API_KEY;
  if (!key || frames.length === 0) return null;
  try {
    const res = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${VISION_MODEL}:generateContent`,
      {
        method: 'POST',
        headers: { 'x-goog-api-key': key, 'content-type': 'application/json' },
        body: JSON.stringify({
          contents: [
            {
              role: 'user',
              parts: [
                ...frames.map((f) => ({
                  inlineData: { mimeType: 'image/jpeg', data: f.toString('base64') },
                })),
                { text: PROMPT(communityName, frames.length) },
              ],
            },
          ],
          generationConfig: { maxOutputTokens: 64 },
        }),
        signal: AbortSignal.timeout(60_000),
      },
    );
    if (!res.ok) {
      console.warn(`[name-sign] Gemini ${res.status}: ${(await res.text()).slice(0, 200)}`);
      return null;
    }
    const data = (await res.json()) as {
      candidates?: { content?: { parts?: { text?: string }[] } }[];
    };
    const text = data.candidates?.[0]?.content?.parts?.find((p) => p.text)?.text ?? '';
    return parseNameSignAnswer(text, frames.length);
  } catch (err) {
    console.warn('[name-sign] call failed:', err);
    return null;
  }
}
