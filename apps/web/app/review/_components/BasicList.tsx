'use client';

/**
 * Basic cards on /review (phase1546): each place with all of its photographs,
 * the card's cover first and marked. A tap on another makes it the cover
 * (phase1567; owner 2026-12-30: 「保留所有照片同时让我可以选择哪一张当做封面」); a
 * photograph that should not be used is taken off, and can be put back.
 */
import type { BasicPhoto, BasicPlace } from '@/lib/review/basic-cards';
import type { BasicPhotoBody } from '@/lib/zod/film-board';
import { useState } from 'react';
import { useWords } from './lang';

export function BasicList({ places }: { places: BasicPlace[] }) {
  return (
    <>
      {places.map((p) => (
        <Place key={p.id} place={p} />
      ))}
    </>
  );
}

function Place({ place: p }: { place: BasicPlace }) {
  const w = useWords();
  const [cover, setCover] = useState(p.photos.find((x) => !x.out)?.id ?? null);
  return (
    <section className="mb-3 rounded-[12px] border border-line bg-surface px-3 pt-2.5 pb-3">
      <div className="mb-2 text-sm">
        <span className="font-semibold">{p.name}</span>
        <span className="ml-1.5 rounded border border-line px-1 align-[1px] text-[11px] text-ink2">
          {w.levels[p.level].one}
        </span>
        <span className="text-ink2"> {p.where}</span>
      </div>
      <div className="grid grid-cols-3 gap-x-1.5 gap-y-2.5 sm:grid-cols-5 lg:max-w-4xl">
        {p.photos.map((x) => (
          <Photo key={x.id} photo={x} isCover={x.id === cover} onCover={setCover} />
        ))}
      </div>
    </section>
  );
}

function Photo({
  photo,
  isCover,
  onCover,
}: {
  photo: BasicPhoto;
  isCover: boolean;
  onCover: (id: string | null) => void;
}) {
  const w = useWords();
  const [out, setOut] = useState(photo.out);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const label = photo.name ?? w.basicKind(photo.kind);

  const change = async (body: BasicPhotoBody) => {
    setBusy(true);
    setFailed(false);
    const done: { cover: string | null } | null = await fetch(
      `/api/review/basic-photos/${photo.id}`,
      {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(body),
      },
    )
      .then((res) => (res.ok ? res.json() : null))
      .catch(() => null);
    setBusy(false);
    if (!done) return setFailed(true);
    if ('out' in body) setOut(body.out);
    onCover(done.cover);
  };

  return (
    <div className={`self-start ${busy ? 'opacity-60' : ''}`}>
      <button
        type="button"
        disabled={busy || out || isCover}
        aria-pressed={isCover}
        onClick={() => change({ cover: true })}
        className="relative block w-full text-left"
      >
        <img
          src={photo.thumb}
          alt={label}
          loading="lazy"
          className={`aspect-[4/3] w-full rounded bg-line object-cover ${out ? 'opacity-25' : ''} ${isCover ? 'ring-[3px] ring-green' : ''}`}
        />
        {out || isCover ? (
          <span
            className={`absolute top-1.5 left-1.5 rounded px-1.5 py-0.5 font-semibold text-[11px] text-white ${out ? 'bg-red-700' : 'bg-green'}`}
          >
            {out ? w.basicOut : w.basicCover}
          </span>
        ) : (
          <span className="absolute bottom-1.5 left-1.5 rounded bg-white/90 px-1.5 py-0.5 font-semibold text-[11px] text-ink">
            {w.basicMakeCover}
          </span>
        )}
      </button>
      <div className="mt-1 text-[12px] text-ink2 leading-tight">
        {failed ? <b className="text-red-700">{w.failed}</b> : label}
        {photo.miles !== null ? ` · ${photo.miles} mi` : ''}
      </div>
      <button
        type="button"
        disabled={busy}
        onClick={() => change({ out: !out })}
        className="py-1 text-[12px] text-ink2 underline"
      >
        {out ? w.basicPutBack : w.basicTakeOff}
      </button>
    </div>
  );
}
