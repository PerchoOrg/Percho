'use client';

/** The queue narrowed to one city, or to the names that hold what is typed (phase1264); no `cities`, the name alone. */
import { type QueueParams, queueHref } from '@/lib/review/queue-view';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { useWords } from './lang';

export function QueueFind({
  params,
  cities,
}: { params: QueueParams; cities?: [string, number][] }) {
  const router = useRouter();
  const w = useWords();
  const [name, setName] = useState(params.name ?? '');
  const field = 'rounded-full border border-line bg-surface px-3 py-1 text-[13px]';
  return (
    <>
      {cities ? (
        <select
          aria-label={w.city}
          value={params.city ?? ''}
          onChange={(e) => router.push(queueHref(params, { city: e.target.value || undefined }))}
          className={field}
        >
          <option value="">{w.everyCity}</option>
          {params.city && !cities.some(([c]) => c === params.city) ? (
            <option value={params.city}>{params.city} (0)</option>
          ) : null}
          {cities.map(([c, n]) => (
            <option key={c} value={c}>
              {c} ({n})
            </option>
          ))}
        </select>
      ) : null}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          router.push(queueHref(params, { name: name.trim() || undefined }));
        }}
      >
        <input
          type="search"
          aria-label={w.findByName}
          placeholder={w.findByName}
          value={name}
          onChange={(e) => setName(e.target.value)}
          className={`${field} w-36`}
        />
      </form>
    </>
  );
}
