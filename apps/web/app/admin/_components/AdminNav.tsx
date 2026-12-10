'use client';

/**
 * AdminNav — the one bar above every /admin page (phase603).
 *
 * A slim line of words in place of the agent hub's round chips: those took
 * ~110px above every table on pages whose standing ask is "everything on one
 * screen". Each tab is a real route, so the active one is read off the
 * pathname. `match` lists further prefixes a tab owns (a detail page that
 * lives under another folder).
 */

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import type { ReactNode } from 'react';

export type AdminNavTab = {
  id: string;
  label: string;
  href: string;
  icon: ReactNode;
  match?: string[];
};

export function AdminNav({ tabs }: { tabs: AdminNavTab[] }) {
  const pathname = usePathname() ?? '';
  const owns = (t: AdminNavTab) =>
    [t.href, ...(t.match ?? [])].some((p) => pathname === p || pathname.startsWith(`${p}/`));
  const active = tabs.find(owns) ?? tabs[0];

  return (
    <header className="sticky top-0 z-20 border-line border-b bg-white/95 backdrop-blur">
      {/* The console's whole bar since phase816: the site's sidebar and top bar are gone. */}
      <div className="mx-auto flex max-w-screen-2xl items-stretch px-1 sm:px-4">
        <Link
          href="/"
          className="flex shrink-0 items-center pr-2 pl-1.5 font-semibold text-[#0E4534] text-sm sm:pr-4"
        >
          Percho admin
        </Link>
        <nav
          className="-mb-px flex min-w-0 items-stretch gap-1 overflow-x-auto [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
          aria-label="Admin sections"
        >
          {tabs.map((t) => {
            const isActive = t.id === active?.id;
            return (
              <Link
                key={t.id}
                href={t.href}
                // Fetched when clicked, never ahead: a list read early is a
                // list read stale (phase871 — the City tab showed 8 cities
                // until a reload showed 10).
                prefetch={false}
                aria-current={isActive ? 'page' : undefined}
                className={`flex shrink-0 items-center gap-1.5 border-b-2 px-2.5 py-3 text-sm transition sm:px-3 ${
                  isActive
                    ? 'border-[#0E4534] font-semibold text-[#0E4534]'
                    : 'border-transparent text-ink2 hover:text-ink'
                }`}
              >
                {t.icon}
                {t.label}
              </Link>
            );
          })}
        </nav>
        <form
          action="/api/auth/signout"
          method="post"
          className="ml-auto flex shrink-0 items-center pl-3"
        >
          <button type="submit" className="text-ink2 text-sm hover:text-ink">
            Sign out
          </button>
        </form>
      </div>
    </header>
  );
}
