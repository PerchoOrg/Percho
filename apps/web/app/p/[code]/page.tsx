/**
 * /p/[code] — an agent's Community Picks, as the client opens the link
 * (phase888; owner on `/demos/client-picks-v2`: 「可以」).
 *
 * The agent's card at the top, the title and their note, then one card per
 * community: its tour (played in the page, never over it), its figures, the
 * Active homes there in budget, and a heart / a pass / a note that the agent
 * sees in the app. At the foot the client may follow the list by email. Nothing
 * on the page sends the client to the app (phase1063.7).
 *
 * No account and no app: the link is the right to see and answer it, so it is
 * kept out of search engines. A closed list says so and shows nothing else.
 * `?preview=1` is the agent's own look at it (phase911): nothing is recorded.
 *
 * In the reader's language (phase1133): the link's `?lang=`, else the one they
 * chose on the page before, else their browser's.
 */
import { LANG_COOKIE, readerLang, sayPage } from '@/lib/picks/say';
import { pickPage } from '@/lib/picks/server';
import { placeSubtitles } from '@/lib/picks/subtitles';
import { sharedPageMetadata, siteOrigin } from '@/lib/share/app-links';
import { pickCodeSchema } from '@/lib/zod/community-picks';
import type { Metadata } from 'next';
import { cookies, headers } from 'next/headers';
import { notFound } from 'next/navigation';
import { cache } from 'react';
import { PicksView } from './PicksView';
import { WORDS } from './words';

export const dynamic = 'force-dynamic';

type PageParams = { code: string };

const getPage = cache(async (code: string) => {
  const parsed = pickCodeSchema.safeParse(code);
  return parsed.success ? pickPage(parsed.data) : null;
});

export async function generateMetadata({
  params,
}: {
  params: Promise<PageParams>;
}): Promise<Metadata> {
  const { code } = await params;
  const page = await getPage(code);
  if (!page) return { title: 'Not found', robots: { index: false, follow: false } };
  if (page.closed) return { title: 'Percho', robots: { index: false, follow: false } };
  const tours = page.places.length;
  return {
    ...sharedPageMetadata({
      title: page.title,
      description: `${tours} community video ${tours === 1 ? 'tour' : 'tours'} from ${page.agent.name}`,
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
  searchParams: Promise<{ preview?: string; lang?: string }>;
}) {
  const { code } = await params;
  const page = await getPage(code);
  if (!page) notFound();
  const { preview, lang: asked } = await searchParams;
  const lang = readerLang({
    asked,
    kept: (await cookies()).get(LANG_COOKIE)?.value,
    accepts: (await headers()).get('accept-language'),
  });
  if (page.closed) {
    return (
      <main className="min-h-[100dvh] bg-white px-6 py-16 text-[#111]">
        <p className="mx-auto max-w-[420px] text-[17px] leading-[1.5]">
          {WORDS[lang].closed(page.agentName)}
        </p>
      </main>
    );
  }
  const said = sayPage(page, lang, await placeSubtitles(page.places, lang));
  return <PicksView page={said} lang={lang} preview={preview === '1'} />;
}
