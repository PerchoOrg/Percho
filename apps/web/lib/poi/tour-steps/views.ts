/**
 * The read of a photograph's view (phase1403, `lib/poi/photo-view.ts`): each
 * photograph alone, by the photo model that tags it, in a short prompt of its
 * own. Kept on the photograph (`poi_photos.ai_tags.view`), so it is read once
 * whatever films show it.
 *
 * Asked of the photographs a city's writer is offered — thirty to sixty a
 * city, about $0.0005 each as tried — not of every photograph fetched: most
 * are never offered. A photograph that cannot be read is left without a view,
 * and the code that chooses falls back on what it did before.
 */
import { geminiGenerate } from '@/lib/ai/gemini';
import { extractJsonObject } from '@/lib/utils/extract-json';
import { mapLimit } from '@/lib/utils/map-limit';
import sharp from 'sharp';
import { POI_PHOTO_BUCKET } from '../entity-scope';
import { type PhotoView, buildViewPrompt, parseView } from '../photo-view';
import { VISION_MODEL } from '../vision-tagger';
import { type TourDb, asJson } from './shared';

/** As wide as the photographs the answers were tried on. */
const READ_PX = 768;
/** Six short answers. */
const MAX_OUTPUT_TOKENS = 300;

/**
 * The views of these photographs: the ones kept on them, and the rest read
 * now. `keep: false` reads without writing (a dry run).
 */
export async function readViews(
  sb: TourDb,
  photos: ReadonlyArray<{ id: string; place: string }>,
  opts: { town: string; keep?: boolean },
): Promise<{ views: Map<string, PhotoView>; read: number; failed: number }> {
  const views = new Map<string, PhotoView>();
  const rows: Array<{
    id: string;
    storage_path: string;
    enhanced_path: string | null;
    ai_tags: unknown;
  }> = [];
  const ids = photos.map((p) => p.id);
  for (let i = 0; i < ids.length; i += 60) {
    const { data, error } = await sb
      .from('poi_photos')
      .select('id, storage_path, enhanced_path, ai_tags')
      .in('id', ids.slice(i, i + 60));
    if (error) throw new Error(`poi_photos: ${error.message}`);
    rows.push(...(data ?? []));
  }
  const placeOf = new Map(photos.map((p) => [p.id, p.place]));
  const unread = rows.filter((r) => {
    const kept = parseView((r.ai_tags as { view?: unknown } | null)?.view);
    if (kept) views.set(r.id, kept);
    return !kept;
  });
  let failed = 0;
  await mapLimit(unread, 8, async (row) => {
    try {
      const { data: blob } = await sb.storage
        .from(POI_PHOTO_BUCKET)
        .download(row.enhanced_path ?? row.storage_path);
      if (!blob) throw new Error('no file');
      const small = await sharp(Buffer.from(await blob.arrayBuffer()))
        .resize({ width: READ_PX, withoutEnlargement: true })
        .jpeg({ quality: 82 })
        .toBuffer();
      const res = await geminiGenerate(
        VISION_MODEL,
        {
          contents: [
            {
              role: 'user',
              parts: [
                { inlineData: { mimeType: 'image/jpeg', data: small.toString('base64') } },
                {
                  text: buildViewPrompt({
                    place: placeOf.get(row.id) ?? opts.town,
                    town: opts.town,
                  }),
                },
              ],
            },
          ],
          generationConfig: { maxOutputTokens: MAX_OUTPUT_TOKENS, temperature: 0 },
        },
        { label: 'tag.view', retries: 3 },
      );
      if (!res.ok) throw new Error(`${res.status}`);
      const view = parseView(JSON.parse(extractJsonObject(res.text ?? '') ?? 'null'));
      if (!view) throw new Error('not six answers');
      views.set(row.id, view);
      if (opts.keep !== false) {
        const { error } = await sb
          .from('poi_photos')
          .update({ ai_tags: asJson({ ...((row.ai_tags as object | null) ?? {}), view }) })
          .eq('id', row.id);
        if (error) throw new Error(error.message);
      }
    } catch (err) {
      failed += 1;
      console.warn(`[views] ${row.id} not read: ${err instanceof Error ? err.message : err}`);
    }
  });
  return { views, read: unread.length - failed, failed };
}
