'use client';

/**
 * Reviews on the Dashboard, newest first, each with one button.
 *
 * A review is live the moment it is written (phase603) — nobody approves it.
 * What is left for a person is taking one down: Hide sets `rejected`, which
 * buyers never see and the writer cannot edit back; Show puts it back.
 */

import { REVIEW_DIMENSION_LABELS, cleanDimensions } from '@/lib/communities/reviews';
import { Eye, EyeOff, Loader2 } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';

export type ReviewListRow = {
  id: string;
  rating: number;
  dimensions: Record<string, unknown>;
  body: string;
  hidden: boolean;
  updatedAt: string;
  place: { name: string; detail: string; href: string } | null;
};

function fmtDate(iso: string) {
  return new Date(iso).toLocaleDateString('en-US', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });
}

export function ReviewList({ rows }: { rows: ReviewListRow[] }) {
  const router = useRouter();
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function setHidden(id: string, hidden: boolean) {
    setError(null);
    setBusy(id);
    try {
      const res = await fetch('/api/admin/reviews', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id, status: hidden ? 'rejected' : 'approved' }),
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
        {rows.map((r) => {
          const dims = Object.entries(cleanDimensions(r.dimensions));
          return (
            <li
              key={r.id}
              className={`flex flex-col gap-3 px-4 py-3 sm:flex-row ${r.hidden ? 'opacity-60' : ''}`}
            >
              <div className="min-w-0 flex-1 space-y-1">
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  {r.place ? (
                    <Link
                      href={r.place.href}
                      className="font-medium text-ink underline-offset-2 hover:underline"
                    >
                      {r.place.name}
                      {r.place.detail ? `, ${r.place.detail}` : ''}
                    </Link>
                  ) : (
                    <span className="text-ink2">(place deleted)</span>
                  )}
                  <span className="text-ink2">· {fmtDate(r.updatedAt)}</span>
                  {r.hidden && (
                    <span className="rounded-full border border-line px-2 py-0.5 text-ink2">
                      hidden
                    </span>
                  )}
                </div>
                <div className="text-ink text-sm">
                  <span className="font-semibold">{r.rating}/5</span>
                  {dims.length > 0 && (
                    <span className="ml-2 text-ink2 text-xs">
                      {dims
                        .map(
                          ([k, v]) =>
                            `${REVIEW_DIMENSION_LABELS[k as keyof typeof REVIEW_DIMENSION_LABELS]} ${v}`,
                        )
                        .join(' · ')}
                    </span>
                  )}
                </div>
                <p className="whitespace-pre-wrap text-ink text-sm leading-relaxed">{r.body}</p>
              </div>
              <div className="shrink-0">
                <button
                  type="button"
                  disabled={busy === r.id}
                  onClick={() => setHidden(r.id, !r.hidden)}
                  className="inline-flex items-center gap-1.5 rounded-full border border-line bg-bg px-3 py-1 font-medium text-ink text-xs transition hover:border-ink2 disabled:opacity-60"
                >
                  {busy === r.id ? (
                    <Loader2 size={12} className="animate-spin" />
                  ) : r.hidden ? (
                    <Eye size={12} />
                  ) : (
                    <EyeOff size={12} />
                  )}
                  {r.hidden ? 'Show' : 'Hide'}
                </button>
              </div>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
