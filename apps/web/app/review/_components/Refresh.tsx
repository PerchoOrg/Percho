'use client';

/**
 * Re-reads the queue every twenty seconds while the tab is in view: boards
 * move on their own as the Mac re-plans and renders, and another reviewer
 * may take one.
 */
import { useRouter } from 'next/navigation';
import { useEffect } from 'react';

export function Refresh({ every = 20_000 }: { every?: number }) {
  const router = useRouter();
  useEffect(() => {
    const tick = () => {
      if (document.visibilityState === 'visible') router.refresh();
    };
    const t = setInterval(tick, every);
    document.addEventListener('visibilitychange', tick);
    return () => {
      clearInterval(t);
      document.removeEventListener('visibilitychange', tick);
    };
  }, [router, every]);
  return null;
}
