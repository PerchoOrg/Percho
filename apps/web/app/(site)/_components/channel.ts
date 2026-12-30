'use client';

import { linkSourceSchema } from '@/lib/zod/link-source';
import { useEffect, useState } from 'react';

const KEY = 'percho-channel';

/**
 * The link that brought this visitor — the `?s=` they arrived with — kept for
 * the tab, so it is still known on the site's next page. The page's view is
 * counted under it (`PageViewBeacon`); this carries it on to the app buttons
 * and the address form, so a channel's visits, taps and addresses can be set
 * side by side.
 */
export function channel(): string | undefined {
  const asked = linkSourceSchema.safeParse(new URLSearchParams(window.location.search).get('s'));
  try {
    if (asked.success) sessionStorage.setItem(KEY, asked.data);
    return asked.data ?? sessionStorage.getItem(KEY) ?? undefined;
  } catch {
    // Storage blocked: known on the page they landed on only.
    return asked.data;
  }
}

export function useChannel(): string | undefined {
  const [found, setFound] = useState<string>();
  useEffect(() => setFound(channel()), []);
  return found;
}
