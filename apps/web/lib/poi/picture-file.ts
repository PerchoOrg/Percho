/**
 * What the name of a site's picture file says (phase1519). PURE.
 *
 * A site often says in the file's name what its page and the picture do not:
 * an agency's home page gave Vinings Overlook a row of brick townhomes named
 * `park-place-smyrna.png`, another community, and it played as its own. Of the
 * 678 pictures of sites that films on show played as the community itself on
 * 2026-12-30, some sixty were another place's by their own names: a university,
 * a county park, model homes, the next community of the same builder.
 */

const PICTURE = /\.(jpe?g|png|webp|gif|avif)$/i;

/**
 * The names of the files an address serves: its own, and that of the file
 * behind an image proxy (`/_next/image?url=…`). A site builder may put the
 * size after the file (`…/Pool.jpg/:/rs=w:1110`).
 */
export function fileNames(address: string): string[] {
  const names: string[] = [];
  for (let url: string | null = address; url && names.length < 2; ) {
    try {
      const parsed: URL = new URL(url, address);
      const parts = parsed.pathname.split('/').map(decodeURIComponent).reverse();
      names.push(parts.find((part) => PICTURE.test(part)) ?? parts[0] ?? '');
      url = parsed.searchParams.get('url');
    } catch {
      // Not an address, or not encoded as one: there is no more to read.
      break;
    }
  }
  return names;
}

const addressOf = (attribution: unknown): string | null => {
  const from = (attribution as { source_image?: unknown } | null)?.source_image;
  return typeof from === 'string' ? from : null;
};

/** Letters and figures no person typed: an id, a hash. */
const NO_WORD = /[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}|(?=[a-z]*\d)[a-z0-9]{16,}/gi;

/** The name of the file a photograph came from, where it has a word in it; null for a number, a hash, a listing's photograph. */
export function pictureFile(attribution: unknown): string | null {
  const address = addressOf(attribution);
  const name = address ? fileNames(address).at(-1) : null;
  if (!name) return null;
  const words = name.replace(PICTURE, '').replace(NO_WORD, ' ');
  return /[a-z]{4}/i.test(words) ? name.slice(0, 120) : null;
}

/** Drawn by a machine or an architect. */
const DRAWN =
  /\b(ai|chat ?gpt|copilot|dall ?e|midjourney|gemini generated|render(ed|ing|ings|s)?)\b/i;
/**
 * Out of a stock library: most are of nowhere (`shutterstock_311551748.jpg` on
 * a builder's page), and the few of the place itself are that site's to show
 * and not ours. No "i stock": Wellington I, Stockbridge.
 */
const STOCK = /\b(unsplash|shutterstock|istock|adobe ?stock|getty ?images|pexels|pixabay)/i;

/**
 * A picture whose own file says it is no photograph of the place: made by a
 * machine, an architect's rendering, or a stock library's. The same picture
 * named `ChatGPT-Image-May-15-2026…` stood for three communities, and opened
 * one's film. Of the 23,035 pictures of sites in the library on 2026-12-30
 * some sixty not yet refused are such.
 */
export function isMadeUp(address: string): boolean {
  const said = fileNames(address).map((name) => name.replace(/[^a-z0-9]+/gi, ' '));
  return (
    said.some((name) => DRAWN.test(name) || STOCK.test(name)) ||
    STOCK.test(address.replace(/^\w+:\/\/([^/]*).*$/s, '$1').replace(/\W+/g, ' '))
  );
}

/** The same, of a photograph in the library. */
export const isMadeUpPhoto = (attribution: unknown): boolean => {
  const address = addressOf(attribution);
  return address !== null && isMadeUp(address);
};
