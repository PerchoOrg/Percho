'use client';

/**
 * Counts each page shown on percho.co (phase1038) — `POST /api/site/view`,
 * one per path the visitor lands on, including moves inside the site.
 *
 * What it sends: the path (no query), the referring site's host when the
 * visitor came from elsewhere, the `?s=` source, and a random id this tab
 * keeps in sessionStorage so visits can be told from page views. No cookie,
 * nothing kept after the tab closes. The console and the review queue are
 * not counted (`NOT_COUNTED`).
 *
 * A film an agent shared (`?agent=<slug>`) is counted under `share-<slug>`
 * (phase1155), the name its button to the App Store already carries
 * (`watchCta`), so the Dashboard can set an agent's views beside their taps.
 */
import { NOT_COUNTED } from '@/lib/zod/site-view';
import { usePathname, useSearchParams } from 'next/navigation';
import { useEffect } from 'react';

const VISIT_KEY = 'percho-visit';

function visitId(): string | undefined {
  try {
    let id = sessionStorage.getItem(VISIT_KEY);
    if (!id) {
      id = crypto.randomUUID().replace(/-/g, '').slice(0, 16);
      sessionStorage.setItem(VISIT_KEY, id);
    }
    return id;
  } catch {
    // Storage blocked: the view still counts, without a visit.
    return undefined;
  }
}

function referrerHost(): string | undefined {
  try {
    if (!document.referrer) return undefined;
    const host = new URL(document.referrer).host;
    return host === window.location.host ? undefined : host.slice(0, 100);
  } catch {
    return undefined;
  }
}

export function PageViewBeacon() {
  const path = usePathname();
  const params = useSearchParams();
  const agent = params.get('agent');
  const source = params.get('s') ?? (agent ? `share-${agent}`.slice(0, 40) : undefined);

  useEffect(() => {
    if (!path || NOT_COUNTED.test(path)) return;
    const body = JSON.stringify({
      path: path.slice(0, 200),
      visit: visitId(),
      referrer: referrerHost(),
      source: source?.toLowerCase(),
    });
    if (!navigator.sendBeacon?.('/api/site/view', body)) {
      void fetch('/api/site/view', { method: 'POST', body, keepalive: true }).catch(() => {});
    }
  }, [path, source]);

  return null;
}
