'use client';

/**
 * Reviews on the Requests page: the ones waiting to be read first, then newest.
 *
 * A review is shown to nobody until someone here presses Approve (phase631).
 * Hide sets `rejected`, which buyers never see and the writer cannot edit
 * back; Show puts a hidden one back.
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
  /** Written or edited, and not yet approved: no buyer sees it. */
  waiting: boolean;
  /** Formatted on the server: a browser's own time zone would not match its HTML. */
  dateLabel: string;
  place: { name: string; detail: string; href: string } | null;
};

export function ReviewList({ rows }: { rows: ReviewListRow[] }) {
  const router = useRouter();
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function setStatus(id: string, status: 'approved' | 'rejected') {
    setError(null);
    setBusy(id);
    try {
      const res = await fetch('/api/admin/reviews', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id, status }),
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
                  <span className="text-ink2">· {r.dateLabel}</span>
                  {r.hidden && (
                    <span className="rounded-full border border-line px-2 py-0.5 text-ink2">
                      hidden
                    </span>
                  )}
                  {r.waiting && (
                    <span className="rounded-full border border-ink px-2 py-0.5 font-medium text-ink">
                      waiting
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
              <div className="flex shrink-0 items-start gap-2">
                <button
                  type="button"
                  disabled={busy === r.id}
                  onClick={() => setStatus(r.id, r.hidden || r.waiting ? 'approved' : 'rejected')}
                  className="inline-flex items-center gap-1.5 rounded-full border border-line bg-bg px-3 py-1 font-medium text-ink text-xs transition hover:border-ink2 disabled:opacity-60"
                >
                  {busy === r.id ? (
                    <Loader2 size={12} className="animate-spin" />
                  ) : r.hidden || r.waiting ? (
                    <Eye size={12} />
                  ) : (
                    <EyeOff size={12} />
                  )}
                  {r.waiting ? 'Approve' : r.hidden ? 'Show' : 'Hide'}
                </button>
                {r.waiting && (
                  <button
                    type="button"
                    disabled={busy === r.id}
                    onClick={() => setStatus(r.id, 'rejected')}
                    className="inline-flex items-center gap-1.5 rounded-full border border-line bg-bg px-3 py-1 font-medium text-ink2 text-xs transition hover:text-ink disabled:opacity-50"
                  >
                    <EyeOff size={12} />
                    Hide
                  </button>
                )}
              </div>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
