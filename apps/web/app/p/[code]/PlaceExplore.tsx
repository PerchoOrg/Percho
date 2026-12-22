'use client';

/**
 * Highlights · Map · Tools at the foot of a card (phase923; owner:
 * 「网页上有没有可能显示我们app里卡片结束后的highlights 地图和tools？」) — what
 * the app shows after a film, opened in the card, never over the page.
 *
 * Since phase1063.7 (owner on a buyer's page: 「highlights直接显示一行 点击more看
 * 更多 先别急着让人下载app 先把内容做好了再想着引流」) the highlights are there
 * without a tap: one strip under its own word — "Nearby" for a community,
 * "Highlights" for a city (owner, on the first look: 「显示highlights或者nearby。
 * 不然有点突兀」) — a kind at a time, and More opens the rest in the card. Map and Tools stay two buttons under it. Nothing here sends anyone to
 * the app — what did ("More in the Percho app") now opens here.
 *
 * A card reads its places when it comes near the screen
 * (`/api/picks/<code>/explore/<id>`), so a long list still loads as fast as
 * its first card. The Map button is there only once the MapKit JS token is
 * set (`NEXT_PUBLIC_MAPKIT_TOKEN`).
 */
import { type PickExplore, takeTurns } from '@/lib/picks/explore';
import type { Lang } from '@percho/shared/lang';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ExploreMap } from './ExploreMap';
import type { Words } from './words';

type Tab = 'map' | 'tools';
type Load = { status: 'idle' | 'loading' | 'failed' } | { status: 'ready'; data: PickExplore };

const GREEN = '#0E4534';
const MAPKIT_TOKEN = process.env.NEXT_PUBLIC_MAPKIT_TOKEN ?? '';
/** One strip of highlights; two rows of tools. More opens the rest. */
const HIGHLIGHTS_SHOWN = 8;
const TOOLS_SHOWN = 8;
/** How far below the screen a card starts reading its places. */
const NEAR = '600px';

export function PlaceExplore({
  code,
  placeId,
  lang,
  w,
}: {
  code: string;
  placeId: string;
  lang: Lang;
  /** The page's words in the reader's language. */
  w: Words;
}) {
  const [tab, setTab] = useState<Tab | null>(null);
  const [load, setLoad] = useState<Load>({ status: 'idle' });
  const asked = useRef(false);
  const box = useRef<HTMLDivElement | null>(null);

  const read = useCallback(() => {
    if (asked.current) return;
    asked.current = true;
    setLoad({ status: 'loading' });
    fetch(`/api/picks/${code}/explore/${encodeURIComponent(placeId)}?lang=${lang}`)
      .then((r) => (r.ok ? (r.json() as Promise<PickExplore>) : Promise.reject(r.status)))
      .then((data) => setLoad({ status: 'ready', data }))
      .catch(() => {
        asked.current = false;
        setLoad({ status: 'failed' });
      });
  }, [code, placeId, lang]);

  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const seen = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          seen.disconnect();
          read();
        }
      },
      { rootMargin: NEAR },
    );
    seen.observe(el);
    return () => seen.disconnect();
  }, [read]);

  const data = load.status === 'ready' ? load.data : null;
  // As the app: no Tools for a place with no links.
  const tabs: { key: Tab; label: string }[] = [
    ...(MAPKIT_TOKEN ? [{ key: 'map' as const, label: w.map }] : []),
    ...(data && data.tools.length === 0 ? [] : [{ key: 'tools' as const, label: w.tools }]),
  ];

  return (
    <div ref={box} className="mt-4">
      {load.status === 'failed' ? (
        <button
          type="button"
          onClick={read}
          className="block w-full py-6 text-center text-[13px] text-[#5E5E5E]"
        >
          {w.loadFailed}
        </button>
      ) : !data ? (
        // The strip's own height, so the card does not jump when its places arrive.
        <div className="h-[176px]" />
      ) : (
        // A community's places are the ones around it, each with its distance; a city's are its own.
        <Highlights rows={data.highlights} title={data.map.home ? w.nearby : w.highlights} w={w} />
      )}

      {tabs.length > 0 ? (
        <div className="mt-3 flex gap-2">
          {tabs.map((t) => (
            <button
              key={t.key}
              type="button"
              onClick={() => setTab((cur) => (cur === t.key ? null : t.key))}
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
      ) : null}

      {tab === null || !data ? null : tab === 'map' ? (
        <div className="mt-3 h-[300px] overflow-hidden rounded-[14px] bg-[#EEF0EE]">
          <ExploreMap token={MAPKIT_TOKEN} map={data.map} failedLine={w.mapFailed} />
        </div>
      ) : (
        <Tools groups={data.tools} w={w} />
      )}
    </div>
  );
}

/** "More" under a strip, "Less" once it is open. */
function MoreButton({ open, onClick, w }: { open: boolean; onClick: () => void; w: Words }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-expanded={open}
      className="mt-1 block w-full py-2 text-center text-[14px] font-semibold"
      style={{ color: GREEN }}
    >
      {open ? w.less : w.more}
    </button>
  );
}

/**
 * One strip of photos, a kind at a time — the first place of each kind, then
 * the second… (`takeTurns`), the film's own places first in their kind. Each
 * tile says its kind. More lays every place out under it, three across.
 */
function Highlights({
  rows,
  title,
  w,
}: {
  rows: PickExplore['highlights'];
  title: string;
  w: Words;
}) {
  const [more, setMore] = useState(false);
  if (rows.length === 0) return null;
  const all = rows.reduce((n, r) => n + r.places.length, 0);
  const tiles = takeTurns(
    rows.map((r) => r.places.map((p) => ({ ...p, kind: r.kind }))),
    more ? all : HIGHLIGHTS_SHOWN,
  );
  return (
    <div>
      <h3 className="mb-2 text-[15px] font-bold">{title}</h3>
      <div
        className={
          more
            ? 'grid grid-cols-3 gap-x-2 gap-y-3'
            : 'flex snap-x gap-2 overflow-x-auto pb-1 [scrollbar-width:none]'
        }
      >
        {tiles.map((p) => (
          <div key={p.id} className={more ? 'min-w-0' : 'w-[132px] shrink-0 snap-start'}>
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
      {all > HIGHLIGHTS_SHOWN ? (
        <MoreButton open={more} onClick={() => setMore((m) => !m)} w={w} />
      ) : null}
    </div>
  );
}

/**
 * The place's links as the app's site icons, four across, two rows: a link
 * from each group in turn, so every kind is there. More shows the rest.
 */
function Tools({ groups, w }: { groups: PickExplore['tools']; w: Words }) {
  const [more, setMore] = useState(false);
  if (groups.length === 0)
    return <p className="py-6 text-center text-[13px] text-[#737373]">{w.noTools}</p>;
  const all = groups.reduce((n, g) => n + g.links.length, 0);
  const links = takeTurns(
    groups.map((g) => g.links),
    more ? all : TOOLS_SHOWN,
  );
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
      {all > TOOLS_SHOWN ? (
        <MoreButton open={more} onClick={() => setMore((m) => !m)} w={w} />
      ) : null}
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
