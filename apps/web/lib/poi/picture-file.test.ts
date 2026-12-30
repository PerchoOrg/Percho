import { describe, expect, it } from 'vitest';
import { fileNames, isMadeUp, isMadeUpPhoto, pictureFile } from './picture-file';

const from = (source_image: string) => ({ source_page: 'https://example.com/', source_image });

describe('fileNames', () => {
  it('reads a file through an image proxy, and before the size a site builder puts after it', () => {
    expect(
      fileNames(
        'https://www.unionmainhomes.com/_next/image?url=https%3A%2F%2Fx.supabase.co%2Fcommunity%2Fa4ec%2Farea-2.webp&w=3840',
      ),
    ).toEqual(['image', 'area-2.webp']);
    expect(
      fileNames('https://img1.wsimg.com/isteam/ip/f1/Swim%20Club.jpg/:/cr=t:0%25,l:0%25/rs=w:1110'),
    ).toEqual(['Swim Club.jpg']);
    expect(fileNames('not an address')).toEqual([]);
  });
});

describe('pictureFile', () => {
  it('is the name of a file named in words', () => {
    expect(
      pictureFile(from('https://westlandatl.com/wp-content/uploads/2024/04/park-place-smyrna.png')),
    ).toBe('park-place-smyrna.png');
    expect(pictureFile(from('https://a.com/22_ga_dallas_lostcreek_poi_lake.jpg?w=1920'))).toBe(
      '22_ga_dallas_lostcreek_poi_lake.jpg',
    );
  });

  it('is nothing for a number, a hash or a listing’s photograph', () => {
    for (const file of [
      'IMG_5975.jpg',
      'DJI_0215-700x700.jpg',
      '7856849-45.jpg',
      'ba49f988d389467797de427102330f63.jpg',
      '211fcf79-9ff3-2700-8308-e80727ebaa30',
      '426651_4146baa256854130b620dc1c72fcf08e~mv2.webp',
    ])
      expect(pictureFile(from(`https://a.com/media/${file}`))).toBeNull();
    expect(pictureFile({ source_note: 'FMLS listing', fmls: {} })).toBeNull();
    expect(pictureFile(null)).toBeNull();
  });
});

describe('isMadeUp', () => {
  it('knows a picture made by a machine, a rendering and a stock library’s by the file', () => {
    for (const url of [
      'https://a.com/uploads/ChatGPT-Image-May-15-2026-10_02_50-AM.jpg',
      'https://a.com/uploads/liberty_crossing_tennis_courts_ai.jpg?w=1280',
      'https://a.com/uploads/FP-rendering.jpg',
      'https://images.squarespace-cdn.com/content/v1/5b/unsplash-image-A7ltweXxvGQ.jpg?format=2500w',
      'https://images.unsplash.com/photo-1501785888041-af3ef285b470?w=1200',
      'https://a.com/_next/image?url=https%3A%2F%2Fb.com%2FAdobeStock_123456.jpeg&w=3840',
      'https://a.com/uploads/iStock-1131812426.jpeg',
      'https://a.com/uploads/alfred-quartey-exAIGxml9wM-unsplash.jpg',
      'https://a.com/uploads/Gemini_Generated_Image_p6cj20p6cj20p6cj.jpg',
    ])
      expect(isMadeUp(url)).toBe(true);
  });

  it('keeps a photograph whose name only looks like one', () => {
    for (const url of [
      'https://a.com/uploads/SL_Firefly_Kitchen_A-2-.jpg',
      'https://homes.ai/uploads/pool.jpg',
      'https://a.com/stock/woodstock-img-2.jpg',
      'https://a.com/renderings/clubhouse.jpg',
      'https://a.com/uploads/main-entrance.jpg',
      'https://a.com/uploads/Wellington-I-Stockbridge-GA.jpg',
      'https://a.com/uploads/Bellevue_Stock_photos_David_Johanson_003.jpg',
    ])
      expect(isMadeUp(url)).toBe(false);
  });

  it('says nothing of a photograph that names no file', () => {
    expect(isMadeUpPhoto(from('https://a.com/ChatGPT-Image.png'))).toBe(true);
    expect(isMadeUpPhoto({ fmls: {} })).toBe(false);
    expect(isMadeUpPhoto(null)).toBe(false);
  });
});
