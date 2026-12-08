'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { AppLink } from './AppLink';

const TABS = [
  { href: '/', label: 'Buyers' },
  { href: '/agents', label: 'Agents' },
  { href: '/builders', label: 'Builders' },
  { href: '/about', label: 'About' },
] as const;

/**
 * The site's top bar: who Percho is for, as tabs (owner, 2026-12-08: 「buyer是
 * 第一位 agents builders在另外tabs」). Each tab is a page of its own, so
 * `percho.co/agents` can be handed to an agent. A legal page marks no tab.
 */
export function Header() {
  const pathname = usePathname();
  return (
    <header className="bar">
      <div className="wrap">
        <Link className="brand" href="/">
          <img src="/site/icon.png" alt="" />
          Percho
        </Link>
        <nav className="tabs" aria-label="Who Percho is for">
          {TABS.map((tab) => (
            <Link
              key={tab.href}
              href={tab.href}
              aria-current={pathname === tab.href ? 'page' : undefined}
            >
              {tab.label}
            </Link>
          ))}
        </nav>
        <AppLink source="landing-bar" className="btn">
          Get the app
        </AppLink>
      </div>
    </header>
  );
}
