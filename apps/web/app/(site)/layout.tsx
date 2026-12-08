import './site.css';
import type { ReactNode } from 'react';
import { Footer } from './_components/Footer';
import { Header } from './_components/Header';
import { PlayerProvider } from './_components/Player';

/**
 * The public site (phase811): the pages a visitor who is not in the iOS app
 * reads — Buyers (`/`), Agents, Builders, About, and the legal pages — under
 * one top bar, one footer and one stylesheet (`site.css`, scoped to `.site`).
 */
export default function SiteLayout({ children }: { children: ReactNode }) {
  return (
    <div className="site">
      <PlayerProvider>
        <Header />
        <main>{children}</main>
        <Footer />
      </PlayerProvider>
    </div>
  );
}
