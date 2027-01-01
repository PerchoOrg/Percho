/**
 * /p/[code] — an agent's Community Picks, as the client opens the link
 * (phase888; owner on `/demos/client-picks-v2`: 「可以」).
 *
 * The agent's card at the top, the title and their note, then one card per
 * community: its tour (played in the page, never over it), its figures, the
 * Active homes there in budget, and a heart / a pass / a note that the agent
 * sees in the app. At the foot they send the agent their shortlist, and may
 * follow the list by email. The ways into the app are `./AppDoor.tsx`
 * (phase1636), and a band at the top when the agent has written to them there
 * (phase1173).
 *
 * The page is its reader's (phase1636): one link may be read by several, and
 * each answers for themselves (`lib/picks/who.ts`) and sees under each place
 * what the others said, by name (owner, 2026-12-31: 「互相也可以看到」).
 * They are known by the cookie their first visit left, or by `?me=` where the
 * link was handed on from another browser of theirs.
 *
 * No account and no app: the link is the right to see and answer it, so it is
 * kept out of search engines. A closed list says so and shows nothing else.
 * `?preview=1` is the agent's own look at it (phase911): nothing is recorded.
 *
 * In the language the agent chose for this client when they sent it (phase1135)
 * — the page itself has no choice of language, and its card in a chat is in it.
 */
import { placeFacts } from '@/lib/picks/facts';
import { sayPage } from '@/lib/picks/say';
import { pickPage } from '@/lib/picks/server';
import { placeSubtitles } from '@/lib/picks/subtitles';
import { BROWSER_COOKIE, FIRST_VISIT, browserIdOf } from '@/lib/picks/visitor';
import { sharedPageMetadata, siteOrigin } from '@/lib/share/app-links';
import { pickCodeSchema } from '@/lib/zod/community-picks';
import { tx } from '@percho/shared/lang-tx';
import type { Metadata } from 'next';
import { cookies } from 'next/headers';
import { notFound } from 'next/navigation';
import { cache } from 'react';
import { PicksView } from './PicksView';
import { WORDS } from './words';

export const dynamic = 'force-dynamic';

type PageParams = { code: string };

/** Kept for the one request, so the same words go in for the page and its card: no object. */
const getPage = cache(async (code: string, browser: string | undefined, me: string | undefined) => {
  const parsed = pickCodeSchema.safeParse(code);
  return parsed.success ? pickPage(parsed.data, { browser, me }) : null;
});
/** A browser with no cookie is somebody, and not whoever answered here before. */
const pageFor = (code: string, { browser, me, preview }: Awaited<ReturnType<typeof readerOf>>) =>
  getPage(code, browser ?? (preview ? undefined : FIRST_VISIT), me);

type PageSearch = { preview?: string; me?: string };

/** The reader's ids. The agent looking at it as their client is nobody. */
async function readerOf(search: Promise<PageSearch>) {
  const [{ preview, me }, jar] = await Promise.all([search, cookies()]);
  if (preview === '1') return { browser: undefined, me: undefined, preview: true };
  return {
    browser: browserIdOf(jar.get(BROWSER_COOKIE)?.value),
    me: browserIdOf(me),
    preview: false,
  };
}

export async function generateMetadata({
  params,
  searchParams,
}: {
  params: Promise<PageParams>;
  searchParams: Promise<PageSearch>;
}): Promise<Metadata> {
  const { code } = await params;
  const page = await pageFor(code, await readerOf(searchParams));
  if (!page) return { title: 'Not found', robots: { index: false, follow: false } };
  if (page.closed) return { title: 'Percho', robots: { index: false, follow: false } };
  const tours = page.places.length;
  const say = (line: string) => tx(line, page.lang);
  return {
    ...sharedPageMetadata({
      title: say(page.title),
      description: say(
        `${tours} community video ${tours === 1 ? 'tour' : 'tours'} from ${page.agent.name}`,
      ),
      path: `/p/${page.code}`,
      image: page.places[0]?.cover ?? null,
      origin: siteOrigin(),
    }),
    robots: { index: false, follow: false },
  };
}

export default async function PicksPage({
  params,
  searchParams,
}: {
  params: Promise<PageParams>;
  searchParams: Promise<PageSearch>;
}) {
  const { code } = await params;
  const reader = await readerOf(searchParams);
  const page = await pageFor(code, reader);
  if (!page) notFound();
  if (page.closed) {
    return (
      <main className="min-h-[100dvh] bg-white px-6 py-16 text-[#111]">
        <p className="mx-auto max-w-[420px] text-[17px] leading-[1.5]">
          {WORDS[page.lang].closed(page.agentName)}
        </p>
      </main>
    );
  }
  const said = sayPage(
    page,
    ...(await Promise.all([
      placeSubtitles(page.places, page.lang),
      placeFacts(page.places, page.lang),
    ])),
  );
  return (
    <PicksView
      page={said}
      preview={reader.preview}
      browser={reader.browser ?? null}
      me={reader.me ?? null}
    />
  );
}
