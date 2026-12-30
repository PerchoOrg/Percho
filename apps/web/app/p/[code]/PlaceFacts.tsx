'use client';

/**
 * A community's facts in its card (phase1214; owner on
 * `/demos/picks-facts-v1`: 「只加facts」, and 「可以」 to what is not good news
 * being always there), under the four figures: Perks at the left, Good to know
 * at the right, two lines each, and Heads up across under them where the place
 * has any (phase1561). "All 5 ›" opens every line with its reason and where it
 * is from in the card itself, as all else on this page opens. The app draws
 * the same (`FactsInCard`).
 */
import {
  type CommunityFacts,
  type FactTier,
  factHost,
  factTiers,
} from '@percho/shared/community-profile';
import { useState } from 'react';
import type { Words } from './words';

/** Lines a head before "All 5 ›". */
const SHOWN = 2;

const TONE = {
  perk: { ground: '#E2EDE7', ink: '#0E4534', sign: '+' },
  know: { ground: '#F2F2F2', ink: '#5E5E5E', sign: '•' },
  heads_up: { ground: '#F6E7D6', ink: '#96551A', sign: '!' },
} as const satisfies Record<FactTier, { ground: string; ink: string; sign: string }>;

export function PlaceFacts({ facts, w }: { facts: CommunityFacts; w: Words }) {
  const [open, setOpen] = useState(false);
  const tiers = factTiers(facts);
  const title: Record<FactTier, string> = {
    perk: w.perks,
    know: w.goodToKnow,
    heads_up: w.headsUp,
  };
  // A head with no line is not drawn, and the half beside it takes the width.
  const halves = (['perk', 'know'] as const).filter((t) => tiers[t].length > 0);
  const few = (tier: FactTier) => (
    <>
      <h4 className="mb-1.5 text-[12px] font-bold" style={{ color: TONE[tier].ink }}>
        {title[tier]}
      </h4>
      <ul className="space-y-1.5">
        {tiers[tier].slice(0, SHOWN).map((f) => (
          <li key={f.line} className="flex gap-1.5 text-[14px] leading-[1.28]">
            <Mark tier={tier} size={16} />
            <span className="min-w-0 flex-1">{f.line}</span>
          </li>
        ))}
      </ul>
    </>
  );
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
          style={{ background: TONE.perk.ground, color: TONE.perk.ink }}
        >
          {open ? w.less : w.allFacts(facts.good.length + facts.watch.length)}
        </button>
      </div>
      {open ? (
        <div className="border-t border-[#E9E9E5] px-3.5 pb-1 pt-3">
          {/* Heads up second, before the long list of what is only good to know. */}
          {(['perk', 'heads_up', 'know'] as const).map((tier) =>
            tiers[tier].length > 0 ? (
              <div key={tier} className="mb-2">
                <h4 className="text-[12px] font-bold" style={{ color: TONE[tier].ink }}>
                  {title[tier]}
                </h4>
                {tiers[tier].map((f) => (
                  <div
                    key={f.line}
                    className="flex gap-2.5 border-b border-[#EFEFEB] py-2.5 last:border-0"
                  >
                    <Mark tier={tier} size={20} />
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
        <>
          {halves.length > 0 ? (
            <div className="flex border-t border-[#E9E9E5]">
              {halves.map((tier, i) => (
                <div
                  key={tier}
                  className={`min-w-0 flex-1 px-3.5 py-2.5 ${i > 0 ? 'border-l border-[#E9E9E5]' : ''}`}
                >
                  {few(tier)}
                </div>
              ))}
            </div>
          ) : null}
          {tiers.heads_up.length > 0 ? (
            <div className="border-t border-[#E9E9E5] bg-[#FFFAF4] px-3.5 py-2.5">
              {few('heads_up')}
            </div>
          ) : null}
        </>
      )}
    </section>
  );
}

function Mark({ tier, size }: { tier: FactTier; size: number }) {
  const { ground, ink, sign } = TONE[tier];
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
