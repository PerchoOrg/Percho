/**
 * /messages/with/<agent> — an agent's own link, and what their code opens
 * (phase1636; owner, 2026-12-31: 「按照你说的这个计划来做」 on
 * `/demos/picks-who-opened-v2`, part 5). On a phone with Percho it opens the
 * conversation with them in the app; here, in a browser, it says whose it is
 * and how to get there. At a computer it is the code itself.
 *
 * Nothing of the agent's but what their Spotlight's card shows: no phone, no
 * email. English, as the site is.
 */
import { agentToConnect } from '@/lib/messages/server';
import { sharedPageMetadata, siteOrigin } from '@/lib/share/app-links';
import { agentSlugSchema } from '@/lib/zod/messages';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import QRCode from 'qrcode';
import { cache } from 'react';
import { ConnectWays } from './ConnectWays';

export const dynamic = 'force-dynamic';

type PageParams = { params: Promise<{ slug: string }> };

const agentOf = cache(async (slug: string) => {
  const read = agentSlugSchema.safeParse(slug);
  return read.success ? agentToConnect(read.data) : null;
});

const pathOf = (slug: string) => `/messages/with/${slug}`;

export async function generateMetadata({ params }: PageParams): Promise<Metadata> {
  const { slug } = await params;
  const agent = await agentOf(slug);
  if (!agent) return { title: 'Not found', robots: { index: false, follow: false } };
  return {
    ...sharedPageMetadata({
      title: `Connect with ${agent.name} on Percho`,
      description: `Messages and Community Picks from ${agent.name}, in one place.`,
      path: pathOf(slug),
      image: agent.photoUrl,
      origin: siteOrigin(),
    }),
    robots: { index: false, follow: false },
  };
}

export default async function ConnectPage({ params }: PageParams) {
  const { slug } = await params;
  const agent = await agentOf(slug);
  if (!agent) notFound();
  const first = agent.name.split(' ')[0] ?? agent.name;
  const code = await QRCode.toString(`${siteOrigin()}${pathOf(slug)}`, {
    type: 'svg',
    margin: 0,
    color: { dark: '#0E4534', light: '#ffffff' },
  });
  const initials = agent.name
    .split(/\s+/)
    .slice(0, 2)
    .map((w) => w.charAt(0).toUpperCase())
    .join('');
  return (
    <main className="flex min-h-[100dvh] flex-col items-center justify-center bg-white px-6 py-12 text-center text-[#111]">
      {agent.photoUrl ? (
        <img
          src={agent.photoUrl}
          alt=""
          className="h-24 w-24 rounded-full bg-[#F2F2F2] object-cover"
        />
      ) : (
        <span className="flex h-24 w-24 items-center justify-center rounded-full bg-[#E2EDE7] text-[32px] font-bold text-[#0E4534]">
          {initials}
        </span>
      )}
      <h1 className="mt-5 max-w-[420px] text-[26px] font-bold leading-tight [text-wrap:balance]">
        Connect with {agent.name} on Percho
      </h1>
      {agent.brokerage ? (
        <p className="mt-1.5 text-[15px] text-[#5E5E5E]">{agent.brokerage}</p>
      ) : null}
      <p className="mt-4 max-w-[380px] text-[17px] leading-[1.45] text-[#333]">
        Percho is where {first} sends you communities to look at, and where you two talk about them.
      </p>
      <ConnectWays first={first} code={code} />
    </main>
  );
}
