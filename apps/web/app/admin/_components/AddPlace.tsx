'use client';

/**
 * The place box above the Community and City lists (phase871; replaces the
 * City tab's name-and-state form of phase843). Type a name, and the cities and
 * communities in the library that match are listed; one the pipeline has not
 * started on gets "Start film", which makes its run and leaves the whole film
 * for the Mac (`film`, cut off air), then opens its page. A city the pipeline
 * has no row for is added first (`addCity`).
 */
import type { PlaceMatch } from '@/lib/communities/place-search';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';

const pageOf = (kind: PlaceMatch['kind'], id: string) =>
  kind === 'city' ? `/admin/pipeline/city-tours/${id}` : `/admin/pipeline/community-nearby/${id}`;

async function post(url: string, body?: unknown): Promise<Record<string, unknown>> {
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
  const out = (await res.json().catch(() => ({}))) as Record<string, unknown>;
  if (!res.ok) {
    const why = out.message ?? out.error;
    throw new Error(typeof why === 'string' ? why : `HTTP ${res.status}`);
  }
  return out;
}

export function AddPlace() {
  const router = useRouter();
  const [q, setQ] = useState('');
  const [places, setPlaces] = useState<PlaceMatch[]>([]);
  const [loading, setLoading] = useState(false);
  const [starting, setStarting] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const query = q.trim();
    if (query.length < 2) {
      setPlaces([]);
      return;
    }
    const ctrl = new AbortController();
    const t = setTimeout(() => {
      setLoading(true);
      fetch(`/api/admin/place-search?q=${encodeURIComponent(query)}`, { signal: ctrl.signal })
        .then((r) => r.json() as Promise<{ places?: PlaceMatch[]; error?: string }>)
        .then((body) => {
          setPlaces(body.places ?? []);
          setError(body.error ?? null);
        })
        .catch(() => {
          /* aborted by the next keystroke */
        })
        .finally(() => setLoading(false));
    }, 200);
    return () => {
      clearTimeout(t);
      ctrl.abort();
    };
  }, [q]);

  async function start(p: PlaceMatch) {
    const key = `${p.kind}:${p.id ?? p.name}`;
    setStarting(key);
    setError(null);
    try {
      const base = p.kind === 'city' ? '/api/admin/city-tour' : '/api/admin/community-tour';
      let id = p.id;
      if (!id) {
        const added = await post(base, { name: p.name, state: p.state ?? '' });
        id = (added.city as { id: string }).id;
      }
      const created = await post(`${base}/${id}/runs`);
      const runId = (created.run as { id: string }).id;
      await post(`${base}/${id}/mac-step`, { step: 'film', runId });
      router.push(pageOf(p.kind, id));
    } catch (e) {
      setError(`${p.name}: ${e instanceof Error ? e.message : 'could not start'}`);
      setStarting(null);
    }
  }

  const query = q.trim();
  return (
    <div className="rounded-2xl border border-line bg-surface p-3">
      <input
        value={q}
        onChange={(e) => setQ(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Escape') setQ('');
        }}
        placeholder="Add a city or community — type its name"
        aria-label="Find a city or community"
        className="w-full rounded-lg border border-line bg-bg px-3 py-2 text-sm"
      />
      {query.length >= 2 ? (
        <ul className="mt-2 divide-y divide-line text-sm">
          {places.map((p) => {
            const key = `${p.kind}:${p.id ?? p.name}`;
            const where =
              p.kind === 'city'
                ? [p.state, p.communities ? `${p.communities} communities` : null]
                : [p.city, p.state];
            return (
              <li key={key} className="flex items-center gap-3 py-1.5">
                <span className="w-20 shrink-0 text-ink2 text-xs">
                  {p.kind === 'city' ? 'City' : 'Community'}
                </span>
                <span className="min-w-0 flex-1 truncate">
                  <span className="font-medium">{p.name}</span>
                  <span className="text-ink2"> · {where.filter(Boolean).join(' · ')}</span>
                </span>
                {p.started && p.id ? (
                  <Link
                    href={pageOf(p.kind, p.id)}
                    className="shrink-0 text-blue-500 text-sm hover:underline"
                  >
                    In pipeline · Open →
                  </Link>
                ) : (
                  <button
                    type="button"
                    disabled={starting !== null}
                    onClick={() => void start(p)}
                    className="shrink-0 rounded-full bg-ink px-3 py-1 font-medium text-surface text-xs disabled:opacity-50"
                  >
                    {starting === key ? 'Starting…' : 'Start film'}
                  </button>
                )}
              </li>
            );
          })}
          {!loading && places.length === 0 ? (
            <li className="py-1.5 text-ink2">Nothing in the library matches “{query}”.</li>
          ) : null}
        </ul>
      ) : null}
      {error ? <p className="mt-2 text-red-700 text-sm">{error}</p> : null}
      {query.length >= 2 ? (
        <p className="mt-2 text-ink2 text-xs">
          Start film runs the whole pipeline on the Mac — research, photos, script, render — and
          cuts the film off air for your review.
        </p>
      ) : null}
    </div>
  );
}
