'use client';

/**
 * Add a city to the film pipeline (phase843): its name and state, checked
 * against the Census Bureau's incorporated places, then straight to its page.
 */
import { useRouter } from 'next/navigation';
import { useState } from 'react';

export function AddCity() {
  const router = useRouter();
  const [name, setName] = useState('');
  const [state, setState] = useState('GA');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function add() {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch('/api/admin/city-tour', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name, state }),
      });
      const body = (await res.json().catch(() => ({}))) as {
        city?: { id: string };
        message?: string;
        error?: string;
      };
      if (!res.ok || !body.city) {
        setError(body.message ?? body.error ?? `HTTP ${res.status}`);
        return;
      }
      router.push(`/admin/pipeline/city-tours/${body.city.id}`);
    } finally {
      setBusy(false);
    }
  }

  return (
    <form
      className="flex flex-wrap items-center gap-2 text-sm"
      onSubmit={(e) => {
        e.preventDefault();
        void add();
      }}
    >
      <input
        value={name}
        onChange={(e) => setName(e.target.value)}
        placeholder="City — Roswell"
        className="w-48 rounded-lg border border-line bg-surface px-3 py-1.5"
      />
      <input
        value={state}
        onChange={(e) => setState(e.target.value.toUpperCase().slice(0, 2))}
        aria-label="State"
        className="w-14 rounded-lg border border-line bg-surface px-3 py-1.5"
      />
      <button
        type="submit"
        disabled={busy || name.trim().length < 2}
        className="rounded-full bg-ink px-4 py-1.5 font-medium text-surface disabled:opacity-50"
      >
        {busy ? 'Adding…' : 'Add city'}
      </button>
      {error ? <span className="text-red-700">{error}</span> : null}
    </form>
  );
}
