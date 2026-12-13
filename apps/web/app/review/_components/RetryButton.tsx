'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { boardAction } from './board-api';

/** Ask the Mac again for a board's work that stopped. */
export function RetryButton({ id }: { id: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  return (
    <div className="mt-3 flex items-center gap-3">
      <button
        type="button"
        disabled={busy}
        onClick={async () => {
          setBusy(true);
          const r = await boardAction(id, { action: 'retry' });
          setBusy(false);
          if (r.ok) router.refresh();
          else setError(r.error ?? 'failed');
        }}
        className="rounded-lg border border-line bg-surface px-4 py-2 disabled:opacity-50"
      >
        Try again
      </button>
      {error ? <span className="text-red-700 text-sm">{error}</span> : null}
    </div>
  );
}
