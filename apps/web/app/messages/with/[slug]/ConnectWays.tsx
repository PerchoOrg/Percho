'use client';

/**
 * The ways from an agent's link into the app (phase1636), by the browser it
 * was opened in, as a Community Picks page has them (`app/p/[code]/AppDoor.tsx`).
 */
import { DotsGuide, useDoor } from '@/app/p/[code]/AppDoor';
import { WORDS } from '@/app/p/[code]/words';
import { type PhoneBrowser, phoneBrowser } from '@/lib/share/phone';
import { useEffect, useState } from 'react';

const WIDE = 'flex min-h-[52px] w-full items-center justify-center rounded-2xl px-4 text-[17px]';
const FULL = `${WIDE} bg-[#0E4534] font-semibold text-white`;
const LINE = `${WIDE} mt-2 border-[1.5px] border-[#0E4534] font-semibold text-[#0E4534]`;

const nobody = () => undefined;

export function ConnectWays({
  first,
  code,
}: {
  /** "Grace" */
  first: string;
  /** This page's address as a code, an SVG of ours. */
  code: string;
}) {
  const [phone, setPhone] = useState<PhoneBrowser | null>(null);
  const door = useDoor(phone ?? 'none', nobody, 'agent-code');
  useEffect(() => setPhone(phoneBrowser(navigator.userAgent, navigator.maxTouchPoints)), []);
  if (phone === null) return <div className="h-[200px]" />;
  if (phone === 'none')
    return (
      <div className="mt-8">
        <div
          className="mx-auto h-[180px] w-[180px] [&>svg]:h-full [&>svg]:w-full"
          // biome-ignore lint/security/noDangerouslySetInnerHtml: drawn on our server from this page's own address
          dangerouslySetInnerHTML={{ __html: code }}
        />
        <p className="mt-4 text-[15px] text-[#5E5E5E]">
          Point your iPhone’s camera here to connect with {first}.
        </p>
      </div>
    );
  const inapp = phone === 'inapp';
  return (
    <div className="mt-8 w-full max-w-[380px]">
      <button type="button" className={FULL} onClick={inapp ? door.open : door.get}>
        {inapp ? 'Open in the Percho app' : 'Get the app, free'}
      </button>
      <button type="button" className={LINE} onClick={inapp ? door.get : door.open}>
        {inapp ? 'Get the app' : 'I already have the app'}
      </button>
      <p className="mt-4 text-[15px] leading-[1.45] text-[#5E5E5E]">
        Just installed it? Come back to this page and tap “
        {inapp ? 'Open in the Percho app' : 'I already have the app'}”.
      </p>
      {door.guide ? (
        <DotsGuide
          w={{
            ...WORDS.en,
            opensHere: `Percho opens, and you’re connected with ${first}.`,
            onWeb: 'Close',
          }}
          onSkip={door.closeGuide}
        />
      ) : null}
    </div>
  );
}
