'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { AppLink } from './AppLink';

const TABS = [
  { href: '/buyers', label: 'Buyers' },
  { href: '/', label: 'Agents', also: '/agents' },
  { href: '/builders', label: 'Builders' },
  { href: '/about', label: 'About' },
];

/**
 * The site's top bar: who Percho is for, as tabs (owner, 2026-12-08: 「buyer是
 * 第一位 agents builders在另外tabs」). The order stands; the address itself
 * opens on Agents since 2026-12-29 (owner: 「把 Agent 作为一个默认的页面」), and
 * `percho.co/agents` still answers with the same page. A legal page marks no tab.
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
              aria-current={pathname === tab.href || pathname === tab.also ? 'page' : undefined}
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
