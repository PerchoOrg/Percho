'use client';

/**
 * The messages on /admin/feedback, each with a Handled toggle
 * (`POST /api/admin/feedback`).
 */

import { Check, Loader2, RotateCcw } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';

export type FeedbackRow = {
  id: string;
  kind: string;
  body: string;
  email: string | null;
  signedIn: boolean;
  handled: boolean;
  /** Formatted on the server: a browser's own time zone would not match its HTML. */
  dateLabel: string;
  /** "Percho 1.1.4 (30) · iOS 18.2", or empty. */
  app: string;
  place: { name: string; detail: string; href: string } | null;
  screenshots: string[];
};

const KIND_STYLE: Record<string, string> = {
  idea: 'bg-emerald-50 text-emerald-800',
  problem: 'bg-red-50 text-red-700',
  question: 'bg-indigo-50 text-indigo-700',
};

export function FeedbackList({ rows }: { rows: FeedbackRow[] }) {
  const router = useRouter();
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function setHandled(id: string, handled: boolean) {
    setError(null);
    setBusy(id);
    try {
      const res = await fetch('/api/admin/feedback', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id, handled }),
      });
      if (!res.ok) {
        const json = await res.json().catch(() => ({}));
        throw new Error(json?.error ?? 'update failed');
      }
      router.refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(null);
    }
  }

  if (rows.length === 0) return <p className="text-ink2 text-sm">Nothing yet.</p>;

  return (
    <div className="overflow-hidden rounded-2xl border border-line bg-surface">
      {error && (
        <div className="border-red-200 border-b bg-red-50 px-4 py-2 text-red-700 text-xs">
          {error}
        </div>
      )}
      <ul className="divide-y divide-line">
        {rows.map((r) => (
          <li
            key={r.id}
            className={`flex flex-col gap-3 px-4 py-3 sm:flex-row ${r.handled ? 'opacity-60' : ''}`}
          >
            <div className="min-w-0 flex-1 space-y-1.5">
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <span
                  className={`rounded-full px-2 py-0.5 font-semibold capitalize ${KIND_STYLE[r.kind] ?? ''}`}
                >
                  {r.kind}
                </span>
                {r.place && (
                  <Link
                    href={r.place.href}
                    className="font-medium text-ink underline-offset-2 hover:underline"
                  >
                    {r.place.name}
                    {r.place.detail ? `, ${r.place.detail}` : ''}
                  </Link>
                )}
                <span className="text-ink2">· {r.dateLabel}</span>
                {r.handled && (
                  <span className="rounded-full border border-line px-2 py-0.5 text-ink2">
                    handled
                  </span>
                )}
              </div>
              <p className="whitespace-pre-wrap text-ink text-sm leading-relaxed">{r.body}</p>
              {r.screenshots.length > 0 && (
                <div className="flex gap-2 pt-1">
                  {r.screenshots.map((url) => (
                    <a key={url} href={url} target="_blank" rel="noreferrer">
                      <img
                        src={url}
                        alt="Screenshot"
                        className="h-24 w-auto rounded-lg border border-line object-cover"
                      />
                    </a>
                  ))}
                </div>
              )}
              <div className="text-ink2 text-xs">
                {r.email ? (
                  <a href={`mailto:${r.email}`} className="underline-offset-2 hover:underline">
                    {r.email}
                  </a>
                ) : (
                  'no email'
                )}
                {r.signedIn ? ' · signed in' : ' · not signed in'}
                {r.app ? ` · ${r.app}` : ''}
              </div>
            </div>
            <div className="flex shrink-0 items-start">
              <button
                type="button"
                disabled={busy === r.id}
                onClick={() => setHandled(r.id, !r.handled)}
                className="inline-flex items-center gap-1.5 rounded-full border border-line bg-bg px-3 py-1 font-medium text-ink text-xs transition hover:border-ink2 disabled:opacity-60"
              >
                {busy === r.id ? (
                  <Loader2 size={12} className="animate-spin" />
                ) : r.handled ? (
                  <RotateCcw size={12} />
                ) : (
                  <Check size={12} />
                )}
                {r.handled ? 'Reopen' : 'Handled'}
              </button>
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}
