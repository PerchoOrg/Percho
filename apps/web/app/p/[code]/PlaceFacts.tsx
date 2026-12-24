'use client';

/**
 * A community's facts in its card (phase1214; owner on
 * `/demos/picks-facts-v1`: 「只加facts」, and 「可以」 to the trade-offs being
 * always there): the comparison's Facts, under the four figures — what is good
 * to know at the left, the trade-off at the right, two lines a side. "All 5 ›"
 * opens every line with its reason and where it is from in the card itself, as
 * all else on this page opens. The app draws the same (`FactsInCard`).
 */
import { type CommunityFacts, factHost } from '@percho/shared/community-profile';
import { useState } from 'react';
import type { Words } from './words';

/** Lines a side before "All 5 ›". */
const SHOWN = 2;

const TONE = {
  good: { ground: '#E2EDE7', ink: '#0E4534', sign: '+' },
  watch: { ground: '#F6E7D6', ink: '#96551A', sign: '−' },
} as const;
type Side = keyof typeof TONE;

export function PlaceFacts({ facts, w }: { facts: CommunityFacts; w: Words }) {
  const [open, setOpen] = useState(false);
  const sides: { side: Side; title: string; none: string }[] = [
    { side: 'good', title: w.goodToKnow, none: w.noGood },
    { side: 'watch', title: w.tradeOff, none: w.noTradeOff },
  ];
  return (
    // Edge to edge in the card, over its padding.
    <section className="-mx-3.5 mt-3.5 border-y border-[#E9E9E5]">
      <div className="flex items-center gap-3 px-3.5 py-2.5">
        <h3 className="flex-1 text-[15px] font-bold">{w.facts}</h3>
        <button
          type="button"
          onClick={() => setOpen((o) => !o)}
          aria-expanded={open}
          className="min-h-[32px] rounded-full px-3 text-[13px] font-bold"
          style={{ background: TONE.good.ground, color: TONE.good.ink }}
        >
          {open ? w.less : w.allFacts(facts.good.length + facts.watch.length)}
        </button>
      </div>
      {open ? (
        <div className="border-t border-[#E9E9E5] px-3.5 pb-1 pt-3">
          {sides.map(({ side, title }) =>
            facts[side].length > 0 ? (
              <div key={side} className="mb-2">
                <h4 className="text-[12px] font-bold" style={{ color: TONE[side].ink }}>
                  {title}
                </h4>
                {facts[side].map((f) => (
                  <div
                    key={f.line}
                    className="flex gap-2.5 border-b border-[#EFEFEB] py-2.5 last:border-0"
                  >
                    <Mark side={side} size={20} />
                    <div className="min-w-0 flex-1">
                      <p className="text-[15px] font-bold leading-[1.3]">{f.line}</p>
                      <p className="mt-0.5 text-[14px] leading-[1.42] text-[#444]">{f.why}</p>
                      <p className="mt-0.5 break-words text-[12px] text-[#737373]">
                        {factHost(f.source) ?? w.ourResearch}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            ) : null,
          )}
        </div>
      ) : (
        <div className="grid grid-cols-2 border-t border-[#E9E9E5]">
          {sides.map(({ side, title, none }) => (
            <div
              key={side}
              className={
                side === 'good'
                  ? 'min-w-0 py-2.5 pl-3.5 pr-3'
                  : 'min-w-0 border-l border-[#E9E9E5] bg-[#FFFAF4] py-2.5 pl-3 pr-3.5'
              }
            >
              <h4 className="mb-1.5 text-[12px] font-bold" style={{ color: TONE[side].ink }}>
                {title}
              </h4>
              {facts[side].length > 0 ? (
                <ul className="space-y-1.5">
                  {facts[side].slice(0, SHOWN).map((f) => (
                    <li key={f.line} className="flex gap-1.5 text-[14px] leading-[1.28]">
                      <Mark side={side} size={16} />
                      <span className="min-w-0 flex-1">{f.line}</span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-[13px] text-[#737373]">{none}</p>
              )}
            </div>
          ))}
        </div>
      )}
    </section>
  );
}

function Mark({ side, size }: { side: Side; size: number }) {
  const { ground, ink, sign } = TONE[side];
  return (
    <span
      aria-hidden="true"
      className="mt-px flex shrink-0 items-center justify-center rounded-full font-bold leading-none"
      style={{ width: size, height: size, background: ground, color: ink, fontSize: size * 0.8 }}
    >
      {sign}
    </span>
  );
}
