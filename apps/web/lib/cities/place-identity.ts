/**
 * Whether a photo shows the place it is filed under (phase862).
 *
 * Google's photos of a place are whatever people uploaded to it. Under
 * "Roswell City Hall" in Roswell, Georgia sat a photo of the Chaves County
 * Courthouse in Roswell, New Mexico — a red-brick building under a green
 * dome — and it played in Roswell's third film over a line about City Hall.
 * The tagger described it as "the historic Roswell City Hall … its iconic
 * green dome": a description takes the place's name on trust.
 *
 * So the photos a city film is about to use are shown to a vision model with
 * the place, the city and the state, and asked whether they could be of it.
 * Only a clear "no" takes a photo out; the model is cheap, and a doubt is not
 * a verdict.
 *
 * "Could it be" let Milton's first cut open on a Commons boardwalk trail filed
 * under Milton City Hall ("Milton has boardwalk trails", phase867): a picture
 * of a different kind of thing than its place is now a "no".
 */
import { parseIdentityAnswer } from './place-identity-answer';

const VISION_MODEL = process.env.GEMINI_VISION_MODEL ?? 'gemini-3.1-flash-lite';

export { parseIdentityAnswer };

export async function showsPlace(
  photoUrl: string,
  place: string,
  city: string,
  state: string,
): Promise<ReturnType<typeof parseIdentityAnswer>> {
  const key = process.env.GEMINI_API_KEY;
  if (!key) return { verdict: 'unsure', why: 'no key' };
  try {
    const img = await fetch(photoUrl, { signal: AbortSignal.timeout(30_000) });
    if (!img.ok) return { verdict: 'unsure', why: `photo ${img.status}` };
    const bytes = Buffer.from(await img.arrayBuffer());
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
                {
                  inlineData: {
                    mimeType: img.headers.get('content-type') ?? 'image/jpeg',
                    data: bytes.toString('base64'),
                  },
                },
                {
                  text: `This photo is filed on Google Maps under "${place}" in ${city}, ${state}. People sometimes upload a photo of a same-named place in another state, or of something else entirely. Could this photo show "${place}" in ${city}, ${state}? Judge by what you can see — the architecture, the landscape, the climate, any sign — against what you know of the place. Answer "no" only when it clearly shows somewhere else or something unrelated. A different kind of thing is unrelated: woods, a trail or a creek filed under a building (a city hall, a school, a library), or a building filed under a trail or a creek. Its grounds, its lawn, its fields or a view of it from the air are the place.

Then say what the photo's SUBJECT is: "place" (a building, park, street, river or view a visitor would come to see), "shopping_centre" (a mall, a shopping centre, a strip of shops), "business" (one shop, restaurant, office or its sign), "interior" (inside a building), "sign" (a sign, a board, a map, a plaque as the subject), or "other".

Return ONLY JSON: {"verdict":"yes"|"no"|"unsure","subject":"place"|"shopping_centre"|"business"|"interior"|"sign"|"other","why":"one short sentence"}`,
                },
              ],
            },
          ],
          generationConfig: { maxOutputTokens: 200, temperature: 0 },
        }),
        signal: AbortSignal.timeout(60_000),
      },
    );
    if (!res.ok) return { verdict: 'unsure', why: `vision ${res.status}` };
    const data = (await res.json()) as {
      candidates?: { content?: { parts?: { text?: string; thought?: boolean }[] } }[];
    };
    const text =
      data.candidates?.[0]?.content?.parts?.find((p) => p.text && !p.thought)?.text ?? '';
    return parseIdentityAnswer(text);
  } catch (err) {
    return { verdict: 'unsure', why: (err as Error).message.slice(0, 120) };
  }
}
