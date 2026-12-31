import { goTargetSchema } from '@/lib/zod/go-target';
/**
 * /go — a stop on the way from a Community Picks email to the page it links
 * (phase954; owner: 「除了最底下的button 点击上面的一些按钮应给给一个下载注册的机会
 * 如果还没有 他们可以选择skip看网页though」). The Percho mark and vision, the app
 * button (counted through `/app?s=`), and "Continue on the web" to where the
 * link was going.
 *
 * `?to=` is checked (`goTargetSchema`) — a bad one goes home. A reader with
 * the app installed still sees this page: `/go` is not in the association
 * file until the app can open it.
 */
import { linkSourceSchema } from '@/lib/zod/link-source';
import type { Metadata } from 'next';
import { redirect } from 'next/navigation';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Percho',
  robots: { index: false, follow: false },
};

const GREEN = '#0E4534';
const VISION = 'Live there before you move there.';

export default async function GoPage({
  searchParams,
}: {
  searchParams: Promise<{ to?: string; s?: string }>;
}) {
  const { to, s } = await searchParams;
  const target = goTargetSchema.safeParse(to);
  if (!target.success) redirect('/');
  const source = linkSourceSchema.safeParse(s);
  const app = source.success ? `/app?s=${source.data}` : '/app';

  return (
    <main className="flex min-h-dvh flex-col items-center justify-center bg-white px-6 py-12 text-center text-[#111]">
      <p className="absolute top-5 left-5 flex items-center gap-2 text-[19px] font-bold">
        <img src="/site/icon.png" alt="" width={32} height={32} className="rounded-lg" />
        Percho
      </p>
      <h1 className="max-w-[340px] font-serif text-[30px] leading-[1.15] font-bold">{VISION}</h1>
      <p className="mt-3 max-w-[340px] text-[16px] leading-[1.5] text-[#5E5E5E]">
        Every neighborhood’s tour, the homes for sale there, and your agent’s picks, in the Percho
        app. Sign up with the email this came to and your picks are already there.
      </p>
      <a
        href={app}
        className="mt-8 flex min-h-[52px] w-full max-w-[340px] items-center justify-center rounded-2xl text-[17px] font-semibold text-white"
        style={{ background: GREEN }}
      >
        Get the Percho app
      </a>
      <a
        href={target.data}
        className="mt-4 flex min-h-[48px] w-full max-w-[340px] items-center justify-center text-[16px] font-semibold"
        style={{ color: GREEN }}
      >
        Continue on the web ›
      </a>
    </main>
  );
}
