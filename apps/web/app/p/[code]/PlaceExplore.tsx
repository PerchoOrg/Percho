'use client';

/**
 * Highlights · Map · Tools at the foot of a card (phase923; owner:
 * 「网页上有没有可能显示我们app里卡片结束后的highlights 地图和tools？」) — the
 * three tabs of the page the app shows after a film, closed until one is
 * tapped, and then opened in the card, never over the page.
 *
 * Since phase926 (owner: 「highlights 和tool太占地方了 能不能短一些 … 或者放到
 * 最底下 并且这三个在网页里做成button 不要混在一起」) they are three buttons
 * of their own under the answers, and short: one strip of highlights, a kind
 * at a time, and two rows of tools; the rest is the app's, a link away.
 *
 * Nothing is read until a tab is first opened (`/api/picks/<code>/explore/<id>`),
 * so the list loads as fast as it did. The Map tab is there only once the
 * MapKit JS token is set (`NEXT_PUBLIC_MAPKIT_TOKEN`).
 */
import { type PickExplore, takeTurns } from '@/lib/picks/explore';
import { useRef, useState } from 'react';
import { ExploreMap } from './ExploreMap';

type Tab = 'highlights' | 'map' | 'tools';
type Load = { status: 'idle' | 'loading' | 'failed' } | { status: 'ready'; data: PickExplore };

const GREEN = '#0E4534';
const MAPKIT_TOKEN = process.env.NEXT_PUBLIC_MAPKIT_TOKEN ?? '';
/** One strip of highlights; two rows of tools. */
const HIGHLIGHTS_SHOWN = 8;
const TOOLS_SHOWN = 8;

export function PlaceExplore({
  code,
  placeId,
  appHref,
}: {
  code: string;
  placeId: string;
  /** Where "More in the Percho app" goes: the page's own app link. */
  appHref: string;
}) {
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
    <div className="mt-4">
      <div className="flex gap-2">
        {tabs.map((t) => (
          <button
            key={t.key}
            type="button"
            onClick={() => open(t.key)}
            aria-expanded={tab === t.key}
            className="min-h-[44px] flex-1 rounded-xl border-[1.5px] text-[15px] font-semibold"
            style={
              tab === t.key
                ? { background: GREEN, borderColor: GREEN, color: '#FFFFFF' }
                : { borderColor: GREEN, color: GREEN }
            }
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
        <Highlights rows={data.highlights} appHref={appHref} />
      ) : tab === 'map' ? (
        <div className="mt-3 h-[300px] overflow-hidden rounded-[14px] bg-[#EEF0EE]">
          <ExploreMap token={MAPKIT_TOKEN} map={data.map} />
        </div>
      ) : (
        <Tools groups={data.tools} appHref={appHref} />
      )}
    </div>
  );
}

/**
 * One strip of photos, a kind at a time — the first place of each kind, then
 * the second… (`takeTurns`), the film's own places first in their kind. Each
 * tile says its kind. The rest are in the app.
 */
function Highlights({ rows, appHref }: { rows: PickExplore['highlights']; appHref: string }) {
  if (rows.length === 0)
    return <p className="py-6 text-center text-[13px] text-[#737373]">No highlights here yet.</p>;
  const tiles = takeTurns(
    rows.map((r) => r.places.map((p) => ({ ...p, kind: r.kind }))),
    HIGHLIGHTS_SHOWN,
  );
  const all = rows.reduce((n, r) => n + r.places.length, 0);
  return (
    <div className="mt-3">
      <div className="-mx-3.5 flex snap-x gap-2 overflow-x-auto px-3.5 pb-1 [scrollbar-width:none]">
        {tiles.map((p) => (
          <div key={p.id} className="w-[132px] shrink-0 snap-start">
            <img
              src={p.photo}
              alt=""
              loading="lazy"
              className="aspect-[4/3] w-full rounded-[10px] bg-[#F2F2F2] object-cover"
            />
            <p className="mt-1 truncate text-[13px] font-semibold">{p.name}</p>
            <p className="truncate text-[12px] text-[#5E5E5E]">
              {p.distance ? `${p.kind} · ${p.distance}` : p.kind}
            </p>
          </div>
        ))}
      </div>
      {all > tiles.length ? <MoreInApp href={appHref} /> : null}
    </div>
  );
}

/** The way to the rest: the place's whole page is in the app. */
function MoreInApp({ href }: { href: string }) {
  return (
    <a
      href={href}
      className="mt-2 block py-2 text-center text-[14px] font-semibold"
      style={{ color: GREEN }}
    >
      More in the Percho app ›
    </a>
  );
}

/**
 * The place's links as the app's site icons, four across, two rows: a link
 * from each group in turn, so every kind is there. The rest are in the app.
 */
function Tools({ groups, appHref }: { groups: PickExplore['tools']; appHref: string }) {
  if (groups.length === 0)
    return <p className="py-6 text-center text-[13px] text-[#737373]">No tools for this place.</p>;
  const links = takeTurns(
    groups.map((g) => g.links),
    TOOLS_SHOWN,
  );
  const all = groups.reduce((n, g) => n + g.links.length, 0);
  return (
    <div className="mt-3">
      <section>
        <div className="grid grid-cols-4 gap-y-3">
          {links.map((l) => (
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
      {all > links.length ? <MoreInApp href={appHref} /> : null}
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
