'use client';

/**
 * The people pages' tabs and the box that finds one of them (phase1264).
 * Typing lists everybody whose name, email or company holds it; Enter opens
 * the first, or with none goes to the buyers whose places or searches do.
 */
import type { Named } from '@/lib/usage/people-read';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useState } from 'react';

const TABS = [
  { href: '/admin/people', words: 'Buyers', owns: /^\/admin\/people($|\/buyer)/ },
  { href: '/admin/people/agents', words: 'Agents', owns: /^\/admin\/people\/agent/ },
  { href: '/admin/people/requests', words: 'Requests', owns: /^\/admin\/people\/requests/ },
  { href: '/admin/people/pages', words: 'Client pages', owns: /^\/admin\/people\/pages/ },
  { href: '/admin/people/signups', words: 'Sign-ups', owns: /^\/admin\/people\/signups/ },
];

export function PeopleNav({
  directory,
  requests,
}: {
  directory: Named[];
  /** How many requests wait on someone, drawn on their tab. */
  requests: React.ReactNode;
}) {
  const pathname = usePathname() ?? '';
  const router = useRouter();
  const [q, setQ] = useState('');
  const typed = q.trim().toLowerCase();
  const found = typed
    ? directory.filter((d) => `${d.name} ${d.what}`.toLowerCase().includes(typed)).slice(0, 12)
    : [];
  const go = (href: string) => {
    setQ('');
    router.push(href);
  };
  return (
    <div className="flex flex-wrap items-center gap-2">
      {TABS.map((t) => (
        <Link
          key={t.href}
          href={t.href}
          className={`rounded-full border px-3.5 py-1.5 text-sm ${
            t.owns.test(pathname)
              ? 'border-green bg-green text-white'
              : 'border-line bg-surface hover:border-green'
          }`}
        >
          {t.words}
          {t.words === 'Requests' ? requests : null}
        </Link>
      ))}
      <form
        className="relative ml-auto w-full sm:w-96"
        onSubmit={(e) => {
          e.preventDefault();
          if (typed) go(found[0]?.href ?? `/admin/people?q=${encodeURIComponent(q.trim())}#people`);
        }}
      >
        <input
          type="search"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Find a buyer, an agent, a client — or a place"
          aria-label="Find a person"
          className="w-full rounded-full border border-line bg-surface px-4 py-1.5 text-sm"
        />
        {typed ? (
          <div className="absolute inset-x-0 top-full z-20 mt-1 max-h-96 overflow-y-auto rounded-xl border border-line bg-surface py-1 shadow-lg">
            {found.map((d) => (
              <button
                key={`${d.href}|${d.what}`}
                type="button"
                onClick={() => go(d.href)}
                className="block w-full px-4 py-1.5 text-left text-sm hover:bg-bg"
              >
                <span className="font-medium">{d.name}</span>
                <span className="block text-ink2 text-xs">{d.what}</span>
              </button>
            ))}
            <button
              type="submit"
              className={`block w-full px-4 py-1.5 text-left text-green text-sm hover:bg-bg ${
                found.length > 0 ? 'hidden' : ''
              }`}
            >
              Nobody by that name. Look for “{q.trim()}” in what buyers looked at and typed →
            </button>
          </div>
        ) : null}
      </form>
    </div>
  );
}
