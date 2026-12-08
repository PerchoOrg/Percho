import { VISION } from '@/lib/copy/site';
import { TECHNICAL_ENTITY_STATEMENT } from '@percho/shared/fmls';
import Link from 'next/link';
import { AppLink } from './AppLink';

/**
 * The site's footer. The last line is FMLS IDX rule 13.8's Technical Entity
 * statement (phase307) — it has to be on every page that can lead to a home.
 */
export function Footer() {
  return (
    <footer>
      <div className="wrap">
        <div className="fcols">
          <div className="fbrand">
            <b>Percho</b>
            {VISION}
          </div>
          <div>
            <h4>Percho</h4>
            <Link href="/#tours">Tours</Link>
            <Link href="/#where">All neighborhoods</Link>
            <AppLink source="landing-footer">Get the iPhone app</AppLink>
          </div>
          <div>
            <h4>For professionals</h4>
            <Link href="/agents">Agents</Link>
            <Link href="/builders">Builders</Link>
            <Link href="/login">Sign in</Link>
          </div>
          <div>
            <h4>Company</h4>
            <Link href="/about">About</Link>
            <Link href="/contact">Contact</Link>
            <Link href="/credits">Photo credits</Link>
          </div>
          <div>
            <h4>Legal</h4>
            <Link href="/privacy">Privacy</Link>
            <Link href="/terms">Terms</Link>
            <Link href="/fair-housing">Fair Housing</Link>
          </div>
        </div>
        <p className="legal">
          © 2026 Percho. All rights reserved. Percho is a home-discovery platform, not a licensed
          real estate broker. Equal Housing Opportunity.
          <br />
          {TECHNICAL_ENTITY_STATEMENT}
        </p>
      </div>
    </footer>
  );
}
