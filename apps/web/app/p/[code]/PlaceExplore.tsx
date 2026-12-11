'use client';

/**
 * Highlights · Map · Tools under a card's figures (phase920; owner:
 * 「网页上有没有可能显示我们app里卡片结束后的highlights 地图和tools？」) — the
 * three tabs of the page the app shows after a film, closed until one is
 * tapped, and then opened in the card, never over the page.
 *
 * Nothing is read until a tab is first opened (`/api/picks/<code>/explore/<id>`),
 * so the list loads as fast as it did. The Map tab is there only once the
 * MapKit JS token is set (`NEXT_PUBLIC_MAPKIT_TOKEN`).
 */
import type { PickExplore } from '@/lib/picks/explore';
import { useRef, useState } from 'react';
import { ExploreMap } from './ExploreMap';

type Tab = 'highlights' | 'map' | 'tools';
type Load = { status: 'idle' | 'loading' | 'failed' } | { status: 'ready'; data: PickExplore };

const GREEN = '#0E4534';
const MAPKIT_TOKEN = process.env.NEXT_PUBLIC_MAPKIT_TOKEN ?? '';

export function PlaceExplore({ code, placeId }: { code: string; placeId: string }) {
  const [tab, setTab] = useState<Tab | null>(null);
  const [load, setLoad] = useState<Load>({ status: 'idle' });
  const asked = useRef(false);

  const read = () => {
    if (asked.current) return;
    asked.current = true;
    setLoad({ status: 'loading' });
    fetch(`/api/picks/${code}/explore/${encodeURIComponent(placeId)}`)
      .then((r) => (r.ok ? (r.json() as Promise<PickExplore>) : Promise.reject(r.status)))
      .then((data) => setLoad({ status: 'ready', data }))
      .catch(() => {
        asked.current = false;
        setLoad({ status: 'failed' });
      });
  };
  const open = (t: Tab) => {
    setTab((cur) => (cur === t ? null : t));
    read();
  };

  const data = load.status === 'ready' ? load.data : null;
  // As the app: no Tools tab for a place with no links.
  const tabs: { key: Tab; label: string }[] = [
    { key: 'highlights', label: 'Highlights' },
    ...(MAPKIT_TOKEN ? [{ key: 'map' as const, label: 'Map' }] : []),
    ...(data && data.tools.length === 0 ? [] : [{ key: 'tools' as const, label: 'Tools' }]),
  ];

  return (
    <div className="mt-3">
      <div className="flex rounded-[10px] bg-[#F2F2F2] p-[3px]">
        {tabs.map((t) => (
          <button
            key={t.key}
            type="button"
            onClick={() => open(t.key)}
            aria-expanded={tab === t.key}
            className={`flex-1 rounded-lg py-[7px] text-[15px] font-semibold ${tab === t.key ? 'bg-white shadow-[0_1px_2px_rgba(0,0,0,0.12)]' : 'text-[#5E5E5E]'}`}
            style={tab === t.key ? { color: GREEN } : undefined}
          >
            {t.label}
          </button>
        ))}
      </div>

      {tab === null ? null : load.status === 'failed' ? (
        <button
          type="button"
          onClick={read}
          className="block w-full py-6 text-center text-[13px] text-[#5E5E5E]"
        >
          That didn’t load. Tap to try again.
        </button>
      ) : !data ? (
        <p className="py-6 text-center text-[13px] text-[#737373]">Loading…</p>
      ) : tab === 'highlights' ? (
        <Highlights rows={data.highlights} />
      ) : tab === 'map' ? (
        <div className="mt-3 h-[300px] overflow-hidden rounded-[14px] bg-[#EEF0EE]">
          <ExploreMap token={MAPKIT_TOKEN} map={data.map} />
        </div>
      ) : (
        <Tools groups={data.tools} />
      )}
    </div>
  );
}

/**
 * A row of photos a kind, scrolling sideways to the card's edges — the film's
 * own places first in their kind (`groupAround`). No title and no count
 * (phase715: the tab says what it is).
 */
function Highlights({ rows }: { rows: PickExplore['highlights'] }) {
  if (rows.length === 0)
    return <p className="py-6 text-center text-[13px] text-[#737373]">No highlights here yet.</p>;
  return (
    <div className="mt-3 space-y-3.5">
      {rows.map((row) => (
        <section key={row.kind}>
          <p className="mb-1.5 text-[12px] font-semibold uppercase tracking-[0.6px] text-[#5E5E5E]">
            {row.kind}
          </p>
          <div className="-mx-3.5 flex snap-x gap-2 overflow-x-auto px-3.5 pb-1 [scrollbar-width:none]">
            {row.places.map((p) => (
              <div key={p.id} className="w-[132px] shrink-0 snap-start">
                <img
                  src={p.photo}
                  alt=""
                  loading="lazy"
                  className="aspect-[4/3] w-full rounded-[10px] bg-[#F2F2F2] object-cover"
                />
                <p className="mt-1 truncate text-[13px] font-semibold">{p.name}</p>
                {p.distance ? <p className="text-[12px] text-[#5E5E5E]">{p.distance}</p> : null}
                {p.alsoHere ? (
                  <p className="truncate text-[12px] text-[#5E5E5E]">{p.alsoHere}</p>
                ) : null}
              </div>
            ))}
          </div>
        </section>
      ))}
    </div>
  );
}

/** The place's links as the app's grid of site icons, four across, under their headings. */
function Tools({ groups }: { groups: PickExplore['tools'] }) {
  if (groups.length === 0)
    return <p className="py-6 text-center text-[13px] text-[#737373]">No tools for this place.</p>;
  return (
    <div className="mt-3 space-y-3.5">
      {groups.map((g) => (
        <section key={g.group}>
          <p className="mb-2 text-[12px] font-semibold uppercase tracking-[0.6px] text-[#5E5E5E]">
            {g.group}
          </p>
          <div className="grid grid-cols-4 gap-y-3">
            {g.links.map((l) => (
              <a
                key={l.url}
                href={l.url}
                target="_blank"
                rel="noopener noreferrer"
                className="flex flex-col items-center gap-1.5 px-0.5 active:opacity-60"
              >
                <Logo icon={l.icon} label={l.label} />
                <span className="line-clamp-2 text-center text-[12px] font-medium leading-[15px]">
                  {l.label}
                </span>
              </a>
            ))}
          </div>
        </section>
      ))}
    </div>
  );
}

/** A site's icon; with none, or when it fails to load, its label's initial on the green. */
function Logo({ icon, label }: { icon: string | null; label: string }) {
  const [failed, setFailed] = useState(false);
  if (!icon || failed)
    return (
      <span
        className="flex h-12 w-12 items-center justify-center rounded-[13px] text-[21px] font-bold text-white"
        style={{ background: GREEN }}
      >
        {label.trim().charAt(0).toUpperCase()}
      </span>
    );
  return (
    <span className="flex h-12 w-12 items-center justify-center rounded-[13px] border border-[#E2E2E2] bg-white">
      <img
        src={icon}
        alt=""
        width={32}
        height={32}
        loading="lazy"
        onError={() => setFailed(true)}
        className="h-8 w-8 rounded-md"
      />
    </span>
  );
}
