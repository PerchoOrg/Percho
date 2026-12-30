import { describe, expect, it } from 'vitest';
import {
  extractImageUrls,
  headingOf,
  isAreaPage,
  isFurniture,
  isOfTheArea,
  redirectedAway,
  withoutTiles,
} from './ingest-page-photos';
import { filenameWidth, sameImage, variantKey } from './same-image';

const PAGE = 'https://www.aberdeencommunity.org/photo-album/';

describe('extractImageUrls', () => {
  it('resolves relative, root-relative and absolute sources against the page', () => {
    const urls = extractImageUrls(
      `<img src="/grfx/header1a.jpg">
       <img src="photos/pool.jpg">
       <img src="https://cdn.example.com/clubhouse.jpg">`,
      PAGE,
    );
    expect(urls).toContain('https://www.aberdeencommunity.org/grfx/header1a.jpg');
    expect(urls).toContain('https://www.aberdeencommunity.org/photo-album/photos/pool.jpg');
    expect(urls).toContain('https://cdn.example.com/clubhouse.jpg');
  });

  it('follows a link to the full-size file, not just the thumbnail', () => {
    // The Aberdeen album's shape: the <img> is a thumbnail and the real photo
    // is only reachable through the <a href> wrapping it.
    const urls = extractImageUrls(
      `<a href="/editor_upload/docs/photo2/o_1e8t.jpg"><img src="/thumb/o_1e8t_small.jpg"></a>`,
      PAGE,
    );
    expect(urls).toContain(
      'https://www.aberdeencommunity.org/editor_upload/docs/photo2/o_1e8t.jpg',
    );
    expect(urls).toContain('https://www.aberdeencommunity.org/thumb/o_1e8t_small.jpg');
  });

  it('takes every candidate in a srcset, not only the first', () => {
    const urls = extractImageUrls(
      `<img srcset="/a-480.jpg 480w, /a-960.jpg 960w, /a-1920.jpg 1920w" src="/a-480.jpg">`,
      PAGE,
    );
    expect(urls).toContain('https://www.aberdeencommunity.org/a-960.jpg');
    expect(urls).toContain('https://www.aberdeencommunity.org/a-1920.jpg');
  });

  it('collapses one photo served at four widths down to the widest', () => {
    // The Providence Group's shape, and what buried Bellmoore Park's gallery:
    // four variants of one photograph, the 300px one first in document order.
    // Counted as four images they exhausted MAX_IMAGES ten photos in; picked
    // by document order the thumbnail then failed the size floor.
    const urls = extractImageUrls(
      `<img srcset="/p/HbtM3.jpeg?width=300&amp;ois=aaa 300w,
                    /p/HbtM3.jpeg?width=400&amp;ois=bbb 400w,
                    /p/HbtM3.jpeg?width=1920&amp;ois=ccc 1920w"
            src="/p/HbtM3.jpeg?width=300&amp;ois=aaa">`,
      PAGE,
    );
    expect(urls).toEqual(['https://www.aberdeencommunity.org/p/HbtM3.jpeg?width=1920&ois=ccc']);
  });

  it('decodes the entities in an attribute, so the CDN gets its real query', () => {
    // `&amp;` left in place asks for a parameter named `amp;ois` — the resize
    // signature goes missing and a strict CDN answers 403.
    const urls = extractImageUrls(
      `<img src="/p/pool.jpg?width=1600&amp;fit=bounds&amp;ois=7796e8e">`,
      PAGE,
    );
    expect(urls).toEqual([
      'https://www.aberdeencommunity.org/p/pool.jpg?width=1600&fit=bounds&ois=7796e8e',
    ]);
  });

  it('keeps variants that declare no width apart, rather than guessing', () => {
    // `?size=thumb` and `?size=full` are not knowably the same picture, and
    // collapsing them on the path alone would cost whichever one it dropped.
    const urls = extractImageUrls(
      `<img src="/p/pool.jpg?size=thumb"><img src="/p/pool.jpg?size=full">`,
      PAGE,
    );
    expect(urls).toHaveLength(2);
  });

  it('keeps a width-bearing variant from swallowing a different photo', () => {
    const urls = extractImageUrls(
      `<img srcset="/p/pool.jpg?width=1920 1920w"><img srcset="/p/tennis.jpg?width=1920 1920w">`,
      PAGE,
    );
    expect(urls).toHaveLength(2);
  });

  it('keeps pictures served from one address apart by what the address asks for', () => {
    const urls = extractImageUrls(
      `<img srcset="/_next/image?url=%2Fa.jpg&amp;w=640 640w, /_next/image?url=%2Fa.jpg&amp;w=1920 1920w">
       <img srcset="/_next/image?url=%2Fb.jpg&amp;w=640 640w">`,
      PAGE,
    );
    expect(urls).toEqual([
      'https://www.aberdeencommunity.org/_next/image?url=%2Fa.jpg&w=1920',
      'https://www.aberdeencommunity.org/_next/image?url=%2Fb.jpg&w=640',
    ]);
  });

  it('ignores inline data URIs and non-image links', () => {
    const urls = extractImageUrls(
      `<img src="data:image/gif;base64,R0lGOD">
       <a href="/about/">About</a>
       <a href="/brochure.pdf">Brochure</a>`,
      PAGE,
    );
    expect(urls).toEqual([]);
  });

  it('returns each URL once however many times the page repeats it', () => {
    const urls = extractImageUrls(
      `<img src="/logo.png"><img src="/logo.png"><a href="/logo.png"></a>`,
      PAGE,
    );
    expect(urls).toEqual(['https://www.aberdeencommunity.org/logo.png']);
  });

  it('still lists site-furniture paths — the ingest, not the parser, drops them', () => {
    // Kept separate on purpose: extraction stays dumb and complete, so the
    // skip shows up in the panel's "why photos were skipped" list rather than
    // vanishing silently.
    const urls = extractImageUrls(
      `<img src="/app/themes/forsyth-county/assets/img/graphics/graphic-boat-launch.png">`,
      PAGE,
    );
    expect(urls).toHaveLength(1);
  });

  it('survives a malformed src rather than throwing the page away', () => {
    const urls = extractImageUrls(`<img src="http://"><img src="/real.jpg">`, PAGE);
    expect(urls).toContain('https://www.aberdeencommunity.org/real.jpg');
  });
});

describe('withoutTiles (phase1518)', () => {
  const page = 'https://visitmacon.org/things-to-do/ocmulgee-mounds/';
  const left = (html: string) =>
    extractImageUrls(withoutTiles(html, page), page).map((u) => u.split('/').pop());

  it("leaves out a picture that leads to another page of the site, and keeps the page's own", () => {
    expect(
      left(
        `<img src="/i/mound.jpg">
         <a class="tile" href="/directory/amerson-river-park/"><h3>Amerson</h3><img src="/i/bridge.jpg"></a>
         <a href="https://www.visitmacon.org/farms"><picture><img src="/i/peaches.jpg"></picture></a>`,
      ),
    ).toEqual(['mound.jpg']);
  });

  it('keeps a picture that leads out of the site, to itself, to its own file or nowhere', () => {
    expect(
      left(
        `<a href="https://www.nps.gov/ocmu/"><img src="/i/lodge.jpg"></a>
         <a href="#gallery"><img src="/i/a.jpg"></a>
         <a href="/things-to-do/ocmulgee-mounds"><img src="/i/b.jpg"></a>
         <a href="/i/full/c.jpg"><img src="/i/c.jpg"></a>
         <a href="/ImageRepository/Document?documentID=7"><img src="/ImageRepository/Document?documentID=7"></a>
         <a name="top"><img src="/i/d.jpg"></a>`,
      ),
    ).toEqual(['lodge.jpg', 'a.jpg', 'b.jpg', 'c.jpg', 'Document?documentID=7', 'd.jpg', 'c.jpg']);
  });
});

describe('headingOf', () => {
  it('reads the title and the headings as plain words', () => {
    expect(
      headingOf('<title>Hay House &amp; Garden</title><h1 class="x"><span>Hay</span> House</h1>'),
    ).toBe('Hay House & Garden | Hay  House');
  });
});

describe('isOfTheArea', () => {
  it('knows a picture the site files as the area, through an image proxy too', () => {
    expect(
      isOfTheArea(
        'https://www.unionmainhomes.com/_next/image?url=https%3A%2F%2Fx.supabase.co%2Fstorage%2Fv1%2Fobject%2Fpublic%2Fcontent-media%2Fcommunity%2Fa4ec%2Farea-2-1784050734494-j6som8.webp&w=3840&q=62',
      ),
    ).toBe(true);
    expect(isOfTheArea('https://builder.example.com/media/echo-park/nearby_3.jpg')).toBe(true);
    expect(isOfTheArea('https://builder.example.com/media/Surroundings-1.JPG')).toBe(true);
  });

  it('keeps the community’s own pictures, a play area among them', () => {
    expect(isOfTheArea('https://builder.example.com/media/echo-park/play-area-1.jpg')).toBe(false);
    expect(isOfTheArea('https://builder.example.com/media/echo-park/exterior-2.webp')).toBe(false);
    expect(
      isOfTheArea(
        'https://www.unionmainhomes.com/_next/image?url=https%3A%2F%2Fx.supabase.co%2Fcommunity%2Fa4ec%2Fhero-1.webp&w=3840',
      ),
    ).toBe(false);
    expect(isOfTheArea('https://builder.example.com/area/echo-park/pool.jpg')).toBe(false);
  });
});

describe('isAreaPage', () => {
  it("knows the site's page about its surroundings from the community's own", () => {
    expect(isAreaPage('https://www.fairfieldplantation.com/Local_Area')).toBe(true);
    expect(isAreaPage('https://example.com/the-surrounding-area/')).toBe(true);
    expect(isAreaPage('https://example.com/nearby-attractions')).toBe(true);
    expect(isAreaPage('https://example.com/amenities/play-area')).toBe(false);
    expect(isAreaPage('https://example.com/')).toBe(false);
  });
});

describe('isFurniture', () => {
  it('rejects a brand mark wherever the site files it', () => {
    expect(isFurniture('https://www.jwhomes.com/-/media/images/footer-logos/jwhn-sig-1.png')).toBe(
      true,
    );
    expect(isFurniture('https://example.com/media/logo/wordmark.png')).toBe(true);
    expect(isFurniture('https://example.com/favicons/apple-touch-icon.png')).toBe(true);
  });

  it("rejects a parked domain's stock background", () => {
    expect(
      isFurniture(
        'https://assets.squarespace.com/universal/images-v6/parking-page/backgrounds/img101-portrait.jpg',
      ),
    ).toBe(true);
  });

  it('does not reject a photo whose path merely ends in those letters', () => {
    expect(isFurniture('https://example.com/photos/bungalows/front.jpg')).toBe(false);
  });

  it('rejects an SVG, which could never have become a photo', () => {
    // imageSizeOf reads JPEG and PNG headers only. Thirteen of Bellmoore
    // Park's first forty slots went to icon SVGs that were always going to be
    // thrown away — which is why this is decided before MAX_IMAGES, not inside
    // the capped loop.
    expect(isFurniture('https://static.example.com/providence/images/icon-bed.svg?v=1')).toBe(true);
  });

  it('rejects a themed asset path', () => {
    expect(isFurniture('https://example.org/app/themes/forsyth/assets/img/graphics/boat.png')).toBe(
      true,
    );
  });

  it('keeps a photograph served from a plain media path', () => {
    expect(isFurniture('https://media.example.com/259/2020/9/10/HbtM3.jpeg?width=1920')).toBe(
      false,
    );
  });
});

describe('filenameWidth', () => {
  it('reads a width a CMS baked into the filename (Toll Brothers)', () => {
    expect(filenameWidth('/communities/14538/images-resized/GA_Pool_7_1920.jpg')).toEqual({
      width: 1920,
      key: '/communities/14538/images-resized/GA_Pool_7.jpg',
    });
  });

  it('leaves a counter alone — only known widths count', () => {
    expect(filenameWidth('/media/Clubhouse_1234.jpg')).toBeNull();
    expect(filenameWidth('/media/Pool_7.jpg')).toBeNull();
  });

  it('leaves a camera file name alone even when the counter looks like a width', () => {
    expect(filenameWidth('/uploads/IMG_1080.jpg')).toBeNull();
    expect(filenameWidth('/uploads/DSC_1920.JPG')).toBeNull();
  });
});

describe('extractImageUrls, filename widths', () => {
  it('collapses _920 / _1920 copies of one picture to the widest', () => {
    const urls = extractImageUrls(
      `<img src="https://cdn.tollbrothers.com/c/GA_Pool_7_920.jpg">
       <img src="https://cdn.tollbrothers.com/c/GA_Pool_7_1920.jpg">
       <img src="https://cdn.tollbrothers.com/c/GA_Clubhouse_2_920.jpg">`,
      PAGE,
    );
    expect(urls).toEqual([
      'https://cdn.tollbrothers.com/c/GA_Pool_7_1920.jpg',
      'https://cdn.tollbrothers.com/c/GA_Clubhouse_2_920.jpg',
    ]);
  });
});

describe('redirectedAway', () => {
  it("catches a retired community page sent to the builder's home page", () => {
    // Harvest Park: 26 photos of other subdivisions were filed as its own.
    expect(
      redirectedAway(
        'https://theprovidencegroup.com/harvest-park',
        'https://theprovidencegroup.com/',
      ),
    ).toBe(true);
  });

  it('accepts the same page at another scheme, host, slash or longer path', () => {
    const asked = 'http://example.com/communities/harvest-park';
    expect(redirectedAway(asked, 'https://www.example.com/communities/harvest-park/')).toBe(false);
    expect(redirectedAway(asked, 'https://example.com/ga/suwanee/Harvest-Park/overview')).toBe(
      false,
    );
    expect(redirectedAway(asked, '')).toBe(false);
  });

  it('never calls a request for the site root redirected away', () => {
    // An HOA domain that forwards to its portal is still the HOA's site.
    expect(
      redirectedAway(
        'http://www.edinburghhoa.org',
        'https://community.dwellinglive.com/edinburghhoa.aspx',
      ),
    ).toBe(false);
  });
});

describe('variantKey / sameImage', () => {
  const WP = 'https://twinlakesgeorgia.com/wp-content/uploads/2020/09';

  it("collapses WordPress's sizes of one upload, whatever the format", () => {
    // Twin Lakes' sales house (phase525).
    const key = variantKey(`${WP}/twinlakes-001.png`);
    expect(key).toBe('twinlakesgeorgia.com/wp-content/uploads/2020/09/twinlakes-001');
    expect(variantKey(`${WP}/twinlakes-001-900x600.png`)).toBe(key);
    expect(variantKey(`${WP}/twinlakes-001-sm.jpg`)).toBe(key);
    expect(variantKey(`${WP}/TwinLakes-001-768x512.png?ver=2`)).toBe(key);
    expect(variantKey('https://x.com/Pool_7_1920.jpg')).toBe(
      variantKey('https://x.com/Pool_7_920.jpg'),
    );
  });

  it('keeps different pictures apart, including one name in different folders', () => {
    expect(variantKey(`${WP}/twinlakes-001.png`)).not.toBe(variantKey(`${WP}/twinlakes-002.png`));
    expect(variantKey('https://x.com/IMG_1080.jpg')).not.toBe(
      variantKey('https://x.com/IMG_1024.jpg'),
    );
    // The Providence Group and Toll Brothers reuse one file name (phase529).
    const pg = 'https://media.theprovidencegroup.com/259/2026';
    expect(variantKey(`${pg}/11/23/83dcefb7.jpeg?width=1024`)).not.toBe(
      variantKey(`${pg}/6/18/83dcefb7.jpeg?width=1024`),
    );
    expect(variantKey('https://t.com/model/XTpqcZH7jhM/image')).not.toBe(
      variantKey('https://t.com/model/vhVzqXzxPFv/image'),
    );
  });
  it('tells pictures served by an id apart, whatever their size (phase1518)', () => {
    const doc = 'https://www.lawrencevillega.org/ImageRepository/Document';
    expect(variantKey(`${doc}?documentID=5946`)).not.toBe(variantKey(`${doc}?documentID=5598`));
    expect(variantKey(`${doc}?documentID=5946`)).toBe(variantKey(`${doc}?documentId=5946&t=2`));
    expect(variantKey('https://x.com/media/pool.ashx?h=300&hash=A1')).toBe(
      variantKey('https://x.com/media/pool.ashx?h=900&hash=B2'),
    );
  });

  it('asks for the same shape as well as the same name', () => {
    const big = { url: `${WP}/twinlakes-001.png`, width: 1400, height: 933 };
    expect(sameImage(big, { url: `${WP}/twinlakes-001-sm.jpg`, width: 700, height: 467 })).toBe(
      true,
    );
    // A square crop of the same upload is a different frame.
    expect(
      sameImage(big, { url: `${WP}/twinlakes-001-150x150.png`, width: 150, height: 150 }),
    ).toBe(false);
  });
});
