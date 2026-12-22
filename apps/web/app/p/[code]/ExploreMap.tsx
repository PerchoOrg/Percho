'use client';

/**
 * The Map tab of a card (phase923; owner: 「按你说的推荐方案」 — Apple's MapKit
 * JS, on the free quota of the Apple developer account the app already has).
 * Drawn as the app's map after a film (`AroundMap`): Apple's muted map with
 * its own places left on, the community a white round badge with a small red
 * heart, its places small round photos; a city its limits and its places, no
 * heart (phase715: 「边界就够了」). The app's City | Region switch is left out.
 *
 * MapKit JS is loaded from Apple's CDN the first time a Map tab opens, never
 * with the page. Tapping a place shows its name.
 */
import type { PickExplore } from '@/lib/picks/explore';
import { useEffect, useRef, useState } from 'react';

// The few parts of MapKit JS used here, typed by hand rather than adding a
// types package for them.
type MkCoordinate = { readonly latitude: number; readonly longitude: number };
type MkItem = object;
type MkMap = {
  addAnnotations(items: MkItem[]): void;
  addOverlays(items: MkItem[]): void;
  showItems(items: MkItem[], options: { animate: boolean; padding: MkItem }): void;
  destroy(): void;
};
type MapKit = {
  init(options: { authorizationCallback: (done: (token: string) => void) => void }): void;
  addEventListener(type: 'error', listener: () => void): void;
  Coordinate: new (latitude: number, longitude: number) => MkCoordinate;
  Padding: new (top: number, right: number, bottom: number, left: number) => MkItem;
  Style: new (options: {
    strokeColor: string;
    lineWidth: number;
    fillColor: string;
    fillOpacity: number;
  }) => MkItem;
  Annotation: new (
    at: MkCoordinate,
    factory: () => Element,
    options: { title?: string; anchorOffset: DOMPoint; displayPriority?: number },
  ) => MkItem;
  PolygonOverlay: new (points: MkCoordinate[], options: { style: MkItem }) => MkItem;
  Map: (new (
    parent: Element,
    options: {
      mapType: string;
      showsCompass: string;
      showsMapTypeControl: boolean;
      showsZoomControl: boolean;
      isRotationEnabled: boolean;
      showsPointsOfInterest: boolean;
    },
  ) => MkMap) & { MapTypes: { MutedStandard: string } };
  FeatureVisibility: { Hidden: string };
};

declare global {
  interface Window {
    mapkit?: MapKit;
    perchoMapKitReady?: () => void;
  }
}

/** Apple's loader for MapKit JS 5, its newest release, with only what this map draws. */
const MAPKIT_SRC = 'https://cdn.apple-mapkit.com/mk/5.x.x/mapkit.core.js';
const MAPKIT_LIBRARIES = 'map,annotations,overlays';

/** The heart's red and the badge's size, as the app's `HomeHeart`. */
const HEART_RED = '#E5484D';
const HEART = 36;
/** A place's photo pin, as the app's `PhotoPin`. */
const PIN = 26;
/** A numbered pin of the page's map of its picks. */
const NUMBER = 28;
const GREEN = '#0E4534';

let loading: Promise<MapKit> | null = null;
/** MapKit reports a refused token (or an over-quota one) once, for every map on the page. */
let refused = false;
const onRefused = new Set<() => void>();

function loadMapKit(token: string): Promise<MapKit> {
  if (loading) return loading;
  loading = new Promise<MapKit>((resolve, reject) => {
    window.perchoMapKitReady = () => {
      const mk = window.mapkit;
      if (!mk) {
        reject(new Error('mapkit missing'));
        return;
      }
      mk.init({ authorizationCallback: (done) => done(token) });
      mk.addEventListener('error', () => {
        refused = true;
        for (const f of onRefused) f();
      });
      resolve(mk);
    };
    const script = document.createElement('script');
    script.src = MAPKIT_SRC;
    script.crossOrigin = 'anonymous';
    script.async = true;
    script.dataset.callback = 'perchoMapKitReady';
    script.dataset.libraries = MAPKIT_LIBRARIES;
    script.onerror = () => {
      loading = null;
      script.remove();
      reject(new Error('mapkit script failed'));
    };
    document.head.appendChild(script);
  });
  return loading;
}

/** The community: a white round badge with a small red heart in it (the app's pick "2"). */
function heartBadge(): Element {
  const el = document.createElement('div');
  el.innerHTML = `<svg width="${HEART}" height="${HEART}" viewBox="0 0 24 24" style="display:block;filter:drop-shadow(0 1px 2px rgba(0,0,0,.25))"><circle cx="12" cy="12" r="10.5" fill="#fff" stroke="${HEART_RED}" stroke-width="1.2"/><path d="M12 17.8C11.3 17.2 6 14 6 10.2 6 8.2 7.5 6.8 9.3 6.8c1.1 0 2.1.6 2.7 1.5.6-.9 1.6-1.5 2.7-1.5 1.8 0 3.3 1.4 3.3 3.4 0 3.8-5.3 7-6 7.6z" fill="${HEART_RED}"/></svg>`;
  return el;
}

/** A place as its own photo in a small white-ringed circle. */
function photoPin(photo: string): Element {
  const el = document.createElement('div');
  el.style.cssText = `width:${PIN}px;height:${PIN}px;border-radius:50%;border:2px solid #fff;overflow:hidden;background:#F2F2F2;box-shadow:0 1px 3px rgba(0,0,0,.3);box-sizing:border-box`;
  const img = document.createElement('img');
  img.src = photo;
  img.alt = '';
  img.style.cssText = 'width:100%;height:100%;object-fit:cover;display:block';
  el.appendChild(img);
  return el;
}

export function ExploreMap({
  token,
  map,
  failedLine,
}: {
  token: string;
  map: PickExplore['map'];
  /** What it says when the map will not load, in the page's language. */
  failedLine: string;
}) {
  const ref = useRef<HTMLDivElement | null>(null);
  const [failed, setFailed] = useState(refused);

  useEffect(() => {
    let gone = false;
    let view: MkMap | null = null;
    const fail = () => {
      if (!gone) setFailed(true);
    };
    onRefused.add(fail);
    loadMapKit(token)
      .then((mk) => {
        const el = ref.current;
        if (gone || !el || refused) return;
        view = new mk.Map(el, {
          mapType: mk.Map.MapTypes.MutedStandard,
          showsCompass: mk.FeatureVisibility.Hidden,
          showsMapTypeControl: false,
          showsZoomControl: true,
          isRotationEnabled: false,
          showsPointsOfInterest: true,
        });
        // The element's centre on the point: MapKit hangs it from its bottom centre.
        const centred = (size: number) => new DOMPoint(0, size / 2);
        const pins = map.pins.map(
          (p) =>
            new mk.Annotation(new mk.Coordinate(p.lat, p.lng), () => photoPin(p.photo), {
              title: p.name,
              anchorOffset: centred(PIN),
            }),
        );
        const home = map.home
          ? [
              new mk.Annotation(new mk.Coordinate(map.home.lat, map.home.lng), heartBadge, {
                anchorOffset: centred(HEART),
                displayPriority: 1000,
              }),
            ]
          : [];
        const limits =
          map.limits.length > 2
            ? [
                new mk.PolygonOverlay(
                  map.limits.map((p) => new mk.Coordinate(p.lat, p.lng)),
                  {
                    style: new mk.Style({
                      strokeColor: GREEN,
                      lineWidth: 2,
                      fillColor: GREEN,
                      fillOpacity: 0.12,
                    }),
                  },
                ),
              ]
            : [];
        view.addOverlays(limits);
        view.addAnnotations([...pins, ...home]);
        view.showItems([...limits, ...pins, ...home], {
          animate: false,
          padding: new mk.Padding(40, 40, 40, 40),
        });
      })
      .catch(fail);
    return () => {
      gone = true;
      onRefused.delete(fail);
      view?.destroy();
    };
  }, [token, map]);

  if (failed)
    return (
      <p className="flex h-full items-center justify-center text-[13px] text-[#737373]">
        {failedLine}
      </p>
    );
  return <div ref={ref} className="h-full w-full" />;
}

/** A pick on the page's map of its picks: its card's number in a green circle. */
function numberPin(n: number, onTap: () => void): Element {
  const el = document.createElement('button');
  el.type = 'button';
  el.textContent = String(n);
  el.style.cssText = `width:${NUMBER}px;height:${NUMBER}px;border-radius:50%;border:2px solid #fff;background:${GREEN};color:#fff;font:700 13px/1 system-ui,sans-serif;box-shadow:0 1px 3px rgba(0,0,0,.35);cursor:pointer;padding:0`;
  el.addEventListener('click', onTap);
  return el;
}

/**
 * Every community of a list on one map (phase1063), each a numbered pin that
 * brings its card into view — where the picks sit against each other and the
 * roads is the first thing a buyer asks of a shortlist. `id` is the card's.
 */
/** The place the buyer wants to stay near: a dark pin with its name, apart from the numbered ones. */
function anchorPin(name: string): Element {
  const el = document.createElement('div');
  el.textContent = name;
  el.style.cssText =
    'padding:3px 8px;border-radius:12px;border:2px solid #fff;background:#111;color:#fff;font:700 12px/1.2 system-ui,sans-serif;box-shadow:0 1px 3px rgba(0,0,0,.35);white-space:nowrap';
  return el;
}

export function PicksMap({
  token,
  points,
  anchor,
  outlines,
  failedLine,
}: {
  token: string;
  points: readonly { id: string; name: string; n: number; lat: number; lng: number }[];
  /** "Duluth", "Windermere": where the brief's drive is measured to; null when it names none. */
  anchor: { name: string; lat: number; lng: number } | null;
  /** The limits of the cities the page holds, drawn under the pins. */
  outlines: readonly { name: string; ring: readonly { lat: number; lng: number }[] }[];
  failedLine: string;
}) {
  const ref = useRef<HTMLDivElement | null>(null);
  const [failed, setFailed] = useState(refused);

  useEffect(() => {
    let gone = false;
    let view: MkMap | null = null;
    const fail = () => {
      if (!gone) setFailed(true);
    };
    onRefused.add(fail);
    loadMapKit(token)
      .then((mk) => {
        const el = ref.current;
        if (gone || !el || refused) return;
        view = new mk.Map(el, {
          mapType: mk.Map.MapTypes.MutedStandard,
          showsCompass: mk.FeatureVisibility.Hidden,
          showsMapTypeControl: false,
          showsZoomControl: true,
          isRotationEnabled: false,
          showsPointsOfInterest: false,
        });
        const pins = points.map(
          (p) =>
            new mk.Annotation(
              new mk.Coordinate(p.lat, p.lng),
              () =>
                numberPin(p.n, () =>
                  document.getElementById(p.id)?.scrollIntoView({ behavior: 'smooth' }),
                ),
              { title: p.name, anchorOffset: new DOMPoint(0, NUMBER / 2), displayPriority: 1000 },
            ),
        );
        const near = anchor
          ? [
              new mk.Annotation(
                new mk.Coordinate(anchor.lat, anchor.lng),
                () => anchorPin(anchor.name),
                { anchorOffset: new DOMPoint(0, 12), displayPriority: 900 },
              ),
            ]
          : [];
        const limits = outlines
          .filter((o) => o.ring.length > 2)
          .map(
            (o) =>
              new mk.PolygonOverlay(
                o.ring.map((p) => new mk.Coordinate(p.lat, p.lng)),
                {
                  style: new mk.Style({
                    strokeColor: GREEN,
                    lineWidth: 2,
                    fillColor: GREEN,
                    fillOpacity: 0.08,
                  }),
                },
              ),
          );
        view.addOverlays(limits);
        view.addAnnotations([...pins, ...near]);
        view.showItems([...limits, ...pins, ...near], {
          animate: false,
          padding: new mk.Padding(48, 40, 40, 40),
        });
      })
      .catch(fail);
    return () => {
      gone = true;
      onRefused.delete(fail);
      view?.destroy();
    };
  }, [token, points, anchor, outlines]);

  if (failed)
    return (
      <p className="flex h-full items-center justify-center text-[13px] text-[#737373]">
        {failedLine}
      </p>
    );
  return <div ref={ref} className="h-full w-full" />;
}
