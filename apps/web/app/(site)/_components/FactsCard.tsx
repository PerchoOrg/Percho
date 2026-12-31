'use client';

import { type CommunityFacts, type FactTier, factTiers } from '@percho/shared/community-profile';
import { useState } from 'react';

/** Lines under a head before "All 14 facts". */
const SHOWN = 3;

const HEAD = {
  perk: { title: 'Perks', sign: '+' },
  know: { title: 'Good to know', sign: '•' },
  heads_up: { title: 'Heads up', sign: '!' },
} as const satisfies Record<FactTier, { title: string; sign: string }>;

/**
 * A place's Facts as the app's page has them (phase1628): Perks and Good to
 * know side by side, and Heads up across under them where there is any. It
 * stands where the page said "In its favor" and "Worth knowing" (owner,
 * 2026-12-31: 「那你肯定得把它做一下呀，先修它。」). A computer has the room for
 * each line's sentence at once; a phone shows the lines, and the sentences
 * with "All 14 facts". Every line is in the page either way.
 */
export function FactsCard({ facts }: { facts: CommunityFacts }) {
  const [open, setOpen] = useState(false);
  const tiers = factTiers(facts);
  const heads = (['perk', 'know', 'heads_up'] as const).filter((t) => tiers[t].length > 0);
  const count = heads.reduce((n, t) => n + tiers[t].length, 0);
  if (count === 0) return null;
  const more = heads.some((t) => tiers[t].length > SHOWN);
  return (
    <div className={`card facts${open ? ' open' : ''}`}>
      <div className="heads">
        {heads.map((tier) => (
          <div key={tier} className={`head ${tier}`}>
            <h3>{HEAD[tier].title}</h3>
            <ul>
              {tiers[tier].map((f, i) => (
                <li key={f.line} hidden={!open && i >= SHOWN}>
                  <span aria-hidden="true">{HEAD[tier].sign}</span>
                  <div>
                    <b>{f.line}</b>
                    <p>{f.why}</p>
                  </div>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
      <button
        type="button"
        className={more ? 'all' : 'all small-only'}
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
      >
        {open ? 'Show less' : `All ${count} facts`}
      </button>
    </div>
  );
}
