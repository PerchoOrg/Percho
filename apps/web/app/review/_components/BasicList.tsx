'use client';

/**
 * Basic cards on /review (phase1546): each place with the photographs its card
 * plays, in order. A tap takes one off the card, a second puts it back.
 */
import type { BasicPhoto, BasicPlace } from '@/lib/review/basic-cards';
import { useState } from 'react';
import { useWords } from './lang';

export function BasicList({ places }: { places: BasicPlace[] }) {
  const w = useWords();
  return (
    <>
      {places.map((p) => (
        <section
          key={p.id}
          className="mb-3 rounded-[12px] border border-line bg-surface px-3 pt-2.5 pb-3"
        >
          <div className="mb-2 text-sm">
            <span className="font-semibold">{p.name}</span>
            <span className="ml-1.5 rounded border border-line px-1 align-[1px] text-[11px] text-ink2">
              {w.levels[p.level].one}
            </span>
            <span className="text-ink2"> {p.where}</span>
          </div>
          <div className="grid grid-cols-3 gap-1.5 sm:grid-cols-5 lg:max-w-4xl">
            {p.photos.map((x) => (
              <Photo key={x.id} photo={x} />
            ))}
          </div>
        </section>
      ))}
    </>
  );
}

function Photo({ photo }: { photo: BasicPhoto }) {
  const w = useWords();
  const [out, setOut] = useState(photo.out);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const label = photo.name ?? w.basicKind(photo.kind);

  const tap = async () => {
    setBusy(true);
    setFailed(false);
    const res = await fetch(`/api/review/basic-photos/${photo.id}`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ out: !out }),
    }).catch(() => null);
    setBusy(false);
    if (res?.ok) setOut(!out);
    else setFailed(true);
  };

  return (
    <button
      type="button"
      disabled={busy}
      aria-pressed={out}
      onClick={tap}
      className="relative self-start text-left disabled:opacity-60"
    >
      <img
        src={photo.thumb}
        alt=""
        loading="lazy"
        className={`aspect-[4/3] w-full rounded bg-line object-cover ${out ? 'opacity-25' : ''}`}
      />
      {out ? (
        <span className="absolute top-1.5 left-1.5 rounded bg-red-700 px-1.5 py-0.5 font-semibold text-[11px] text-white">
          {w.basicOut}
        </span>
      ) : null}
      <span className="mt-0.5 block text-[12px] text-ink2 leading-tight">
        {failed ? <b className="text-red-700">{w.failed}</b> : label}
        {photo.miles !== null ? ` · ${photo.miles} mi` : ''}
      </span>
    </button>
  );
}
