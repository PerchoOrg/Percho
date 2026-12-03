'use client';

/**
 * Re-runs the dashboard's server component every minute while the tab is in
 * view, so DAU and the other figures move without a manual reload (owner,
 * 2026-12-03). A hidden tab skips the tick and catches up when shown again.
 */

import { useRouter } from 'next/navigation';
import { useEffect } from 'react';

const REFRESH_MS = 60_000;

export function AutoRefresh() {
  const router = useRouter();

  useEffect(() => {
    const tick = () => {
      if (document.visibilityState === 'visible') router.refresh();
    };
    const t = setInterval(tick, REFRESH_MS);
    document.addEventListener('visibilitychange', tick);
    return () => {
      clearInterval(t);
      document.removeEventListener('visibilitychange', tick);
    };
  }, [router]);

  return <span className="text-muted text-xs">Refreshes every minute.</span>;
}
