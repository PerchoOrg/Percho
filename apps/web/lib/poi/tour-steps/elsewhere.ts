/**
 * Asks of a community's own photographs whether they show another place
 * (phase1419, `lib/poi/elsewhere.ts`): the ones that came with homes for sale
 * and that a film could show, once each.
 */
import { geminiGenerate } from '@/lib/ai/gemini';
import { mapLimit } from '@/lib/utils/map-limit';
import sharp from 'sharp';
import { buildElsewherePrompt, keptElsewhere, readElsewhere } from '../elsewhere';
import { POI_PHOTO_BUCKET } from '../entity-scope';
import { pictureFile } from '../picture-file';
import { STRONG_PICTURE_SCORE } from '../picture-rule';
import { type TourDb, asJson } from './shared';

/**
 * One size up from the tagger's, thinking little: a third of a cent for two
 * photographs, some six cents a community. With the same words the tagger's
 * found half of what this one finds (`lib/poi/elsewhere.ts`).
 */
const MODEL = 'gemini-3.7-flash';
/** As wide as the photographs it was tried on. */
const READ_PX = 768;

/** The photographs of these places a film could show as the community's own, each asked once. */
export async function readElsewhereOf(
  sb: TourDb,
  poiIds: readonly string[],
  of: { id: string; name: string; city: string | null; state: string | null },
): Promise<{ read: number; elsewhere: number; failed: number }> {
  const rows: Array<{ id: string; storage_path: string; ai_tags: unknown; attribution: unknown }> =
    [];
  for (let i = 0; i < poiIds.length; i += 100) {
    const { data, error } = await sb
      .from('poi_photos')
      .select('id, storage_path, ai_tags, attribution')
      .in('poi_id', poiIds.slice(i, i + 100))
      .eq('source', 'community_site')
      .is('reviewed_by', null)
      .neq('status', 'rejected')
      .gte('ai_score', STRONG_PICTURE_SCORE);
    if (error) throw new Error(`poi_photos: ${error.message}`);
    rows.push(...(data ?? []).filter((r) => !keptElsewhere(r.ai_tags)));
  }
  const { data: sold, error: noFacts } = await sb
    .from('community_home_facts')
    .select('sales, amenity_share')
    .eq('community_id', of.id)
    .maybeSingle();
  if (noFacts) throw new Error(`community_home_facts: ${noFacts.message}`);
  const community = {
    ...of,
    sold: sold && { sales: sold.sales, share: sold.amenity_share as Record<string, number> },
  };
  let elsewhere = 0;
  let failed = 0;
  await mapLimit(rows, 8, async (row) => {
    try {
      const { data: blob } = await sb.storage.from(POI_PHOTO_BUCKET).download(row.storage_path);
      if (!blob) throw new Error('no file');
      const small = await sharp(Buffer.from(await blob.arrayBuffer()))
        .resize({ width: READ_PX, withoutEnlargement: true })
        .jpeg({ quality: 82 })
        .toBuffer();
      const res = await geminiGenerate(
        MODEL,
        {
          contents: [
            {
              role: 'user',
              parts: [
                { inlineData: { mimeType: 'image/jpeg', data: small.toString('base64') } },
                {
                  text: buildElsewherePrompt({ ...community, file: pictureFile(row.attribution) }),
                },
              ],
            },
          ],
          // The cap holds its thinking too.
          generationConfig: {
            maxOutputTokens: 1500,
            temperature: 0,
            thinkingConfig: { thinkingLevel: 'low' },
          },
        },
        { label: 'tag.elsewhere', retries: 3 },
      );
      const said = res.ok ? readElsewhere(res.text ?? '') : null;
      if (!said) throw new Error(res.ok ? 'no answer' : `${res.status}`);
      if (said.kind) elsewhere += 1;
      const { error } = await sb
        .from('poi_photos')
        .update({ ai_tags: asJson({ ...((row.ai_tags as object | null) ?? {}), elsewhere: said }) })
        .eq('id', row.id);
      if (error) throw new Error(error.message);
    } catch (err) {
      failed += 1;
      console.warn(`[elsewhere] ${row.id} not read: ${err instanceof Error ? err.message : err}`);
    }
  });
  return { read: rows.length - failed, elsewhere, failed };
}
