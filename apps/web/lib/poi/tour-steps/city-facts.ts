/**
 * Whether a city's highlights say what is true (phase849) — the `profile`
 * step's check of each highlight's fact.
 *
 * Research cites a page and a quote for every fact, and the first check is
 * the one the profile's rankings get: the page is read, and the fact stands
 * when the page carries the quote and every figure (`supportedBy`). On
 * Roswell that passed 7 of 37: the searching model's URLs were mostly pages
 * that had moved (404) or refuse a script (403), though the facts themselves
 * read true.
 *
 * So a fact whose cited page cannot vouch for it gets a second chance from
 * text this step fetches ITSELF: the page of the city's own sites that names
 * the place (found by the `ingest` step), the place's Wikipedia article, and
 * the city's. A call that cannot search is handed the passages about the
 * place and asked to state one fact FROM THEM with the words it copied; the
 * fact stands only when code finds that quote, and every figure, in the text
 * that was fetched. The fact the film may say is then the rewritten one.
 */
import { askJson } from '@/lib/cities/ask';
import { pageText, supportedBy } from '@/lib/cities/auto-profile';
import type { CityHighlight } from '@/lib/cities/highlights';
import { readPage } from './city-profile';

const WIKI = 'https://en.wikipedia.org/w/api.php';
const USER_AGENT = 'PerchoCityFilms/1.0 (https://www.percho.co)';
/** What the rewriting call is shown of each source, about one place. */
const PASSAGE_CHARS = 1600;

/** "26th" reads as 26: a figure in a fact is found beside its ordinal. PURE. */
export const plainFigures = (text: string) => text.replace(/(\d)(st|nd|rd|th)\b/gi, '$1');

/** The figures a fact states, as the page must carry them. PURE. */
export const figuresOf = (fact: string) => plainFigures(fact).match(/\d[\d,.]*\d|\d/g) ?? [];

/**
 * A sentence that is true and tells a buyer nothing: opening hours, the
 * price of admission, who runs the place, or that it "is a school located
 * in" the city. Roswell's Old Mill Park — the 1839 mill the
 * town was built around — came back as "open from sunrise to sunset every
 * day of the year with free admission". PURE.
 */
export function tellsNothing(fact: string): boolean {
  return (
    /\b(sunrise|sunset|admission|opening hours|open (daily|every day|from|year[- ]round)|hours of operation)\b/i.test(
      fact,
    ) ||
    /\b(is|are) (operated|maintained|managed|run) (by|through)\b/i.test(fact) ||
    /\bis an? [A-Za-z ,-]*(school|park|library|branch|facility) (that is )?(located )?in [A-Z]/.test(
      fact,
    )
  );
}

const COMMON = new Set(
  `the of and at park school high middle elementary center centre city historic district national
  area street road trail river town square hall old museum memorial library hospital home house
  college station club`.split(/\s+/),
);

/**
 * The sentences of a text about a place — those carrying a distinctive word
 * of its name, each with the sentence after it — up to `max` characters.
 * Empty when the text never names the place. PURE.
 */
export function passagesAbout(text: string, place: string, max = PASSAGE_CHARS): string {
  const words = place
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((w) => w.length > 2);
  const distinctive = words.filter((w) => !COMMON.has(w));
  const wanted = distinctive.length > 0 ? distinctive : words;
  if (wanted.length === 0) return '';
  const sentences = text.replace(/\s+/g, ' ').split(/(?<=[.!?])\s+(?=[A-Z0-9"“])/);
  const keep = new Set<number>();
  sentences.forEach((sentence, i) => {
    const lower = sentence.toLowerCase();
    if (wanted.every((w) => lower.includes(w))) {
      keep.add(i);
      keep.add(i + 1);
    }
  });
  let out = '';
  for (const i of [...keep].sort((a, b) => a - b)) {
    const sentence = sentences[i];
    if (!sentence || out.length + sentence.length > max) continue;
    out += `${sentence} `;
  }
  return out.trim();
}

async function wikiJson(params: string): Promise<unknown> {
  try {
    const res = await fetch(`${WIKI}?${params}&format=json&origin=*`, {
      headers: { 'User-Agent': USER_AGENT },
      signal: AbortSignal.timeout(20_000),
    });
    return res.ok ? await res.json() : null;
  } catch {
    return null;
  }
}

/** A Wikipedia article's plain text and address, by its exact title. */
async function wikiArticle(title: string): Promise<{ url: string; text: string } | null> {
  const body = (await wikiJson(
    `action=query&prop=extracts&explaintext=1&redirects=1&titles=${encodeURIComponent(title)}`,
  )) as { query?: { pages?: Record<string, { title?: string; extract?: string }> } } | null;
  const page = Object.values(body?.query?.pages ?? {})[0];
  if (!page?.extract || !page.title) return null;
  return {
    url: `https://en.wikipedia.org/wiki/${encodeURIComponent(page.title.replace(/ /g, '_'))}`,
    text: page.extract,
  };
}

/** The articles a search for a place in its city finds first. */
async function wikiSearch(place: string, city: string, state: string) {
  const body = (await wikiJson(
    `action=query&list=search&srlimit=3&srsearch=${encodeURIComponent(`${place} ${city} ${state}`)}`,
  )) as { query?: { search?: Array<{ title?: string }> } } | null;
  const titles = (body?.query?.search ?? []).flatMap((hit) => hit.title ?? []);
  return (await Promise.all(titles.map(wikiArticle))).flatMap((article) => article ?? []);
}

interface Source {
  url: string;
  text: string;
}

export async function checkHighlights(
  highlights: readonly CityHighlight[],
  ctx: {
    city: string;
    /** "Georgia" */
    state: string;
    /** Pages of the city's own sites the `ingest` step found, by place. */
    sitePages: ReadonlyArray<{ page: string; place: string }>;
  },
): Promise<CityHighlight[]> {
  const pages = new Map<string, Promise<string | null>>();
  const page = (url: string) => {
    if (!pages.has(url)) {
      pages.set(
        url,
        readPage(url).then((html) => (html ? plainFigures(pageText(html)) : null)),
      );
    }
    return pages.get(url) as Promise<string | null>;
  };

  // 1 — the page research cited.
  const first = await Promise.all(
    highlights.map(async (h) => {
      if (!h.url || !h.quote || tellsNothing(h.fact)) return { ...h, verified: false };
      const text = await page(h.url);
      return {
        ...h,
        verified: text !== null && supportedBy(text, h.quote, figuresOf(h.fact)),
      };
    }),
  );
  const open = first.flatMap((h, i) => (h.verified ? [] : [i]));
  if (open.length === 0) return first;

  // 2 — text fetched here: the city's own page about the place, the place's
  // Wikipedia article, the city's.
  const cityArticle = await wikiArticle(`${ctx.city}, ${ctx.state}`);
  const sources = new Map<number, Source[]>();
  await Promise.all(
    open.map(async (i) => {
      const h = first[i] as CityHighlight;
      const found: Source[] = [];
      for (const site of ctx.sitePages.filter((p) => p.place === h.name)) {
        const text = await page(site.page);
        if (text) found.push({ url: site.page, text });
      }
      for (const article of await wikiSearch(h.name, ctx.city, ctx.state)) {
        found.push({ url: article.url, text: plainFigures(article.text) });
      }
      if (cityArticle) found.push({ url: cityArticle.url, text: plainFigures(cityArticle.text) });
      const about = found
        .filter((s, at) => found.findIndex((x) => x.url === s.url) === at)
        .map((s) => ({ url: s.url, text: passagesAbout(s.text, h.name) }))
        .filter((s) => s.text.length > 80)
        .slice(0, 3);
      if (about.length > 0) sources.set(i, about);
    }),
  );
  if (sources.size === 0) return first;

  const asked = await askJson(
    `Each PLACE below is in ${ctx.city}, ${ctx.state}, with passages copied from pages about it. For each place, state a fact a resident would tell a newcomer there, using ONLY what its passages say — concrete: a year, a size, what it was, what happens there. Give up to TWO candidate facts for a place, the more telling first, each with its own quote. At most 28 words, no praise words, nothing about who lives there. Keep to what was CLAIMED if the passages say it; otherwise say the most telling thing they do say — its history, its size, what is there, what happens there. An address, opening hours, admission, who runs it, or that it "is located in" the city is NOT worth telling: if that is all the passages say, leave the place out.

Return ONLY JSON: {"facts":[{"place": 3, "source": 1, "fact": "…", "quote": "10 to 25 consecutive words copied exactly from that source's passage that state the fact"}]}

${[...sources]
  .map(([i, about]) => {
    const h = first[i] as CityHighlight;
    return `PLACE ${i}: ${h.name}\nCLAIMED: ${h.fact}\n${about.map((s, n) => `SOURCE ${n + 1}: ${s.text}`).join('\n')}`;
  })
  .join('\n\n')}`,
    { maxOutputTokens: 6000, temperature: 0.2 },
  );
  if (!asked.ok) return first;

  const out = [...first];
  for (const item of ((asked.value as { facts?: unknown }).facts ?? []) as Array<{
    place?: number;
    source?: number;
    fact?: string;
    quote?: string;
  }>) {
    const i = item.place;
    const source = i === undefined ? undefined : sources.get(i)?.[(item.source ?? 0) - 1];
    const h = i === undefined ? undefined : out[i];
    if (!h || h.verified || !source || !item.fact || !item.quote) continue;
    if (item.fact.trim().split(/\s+/).length > 30 || tellsNothing(item.fact)) continue;
    // The quote and every figure are in the text that was fetched.
    if (!supportedBy(source.text, item.quote, figuresOf(item.fact))) continue;
    out[i as number] = {
      ...h,
      fact: item.fact.trim(),
      url: source.url,
      quote: item.quote,
      verified: true,
    };
  }
  return out;
}
