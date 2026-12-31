/**
 * What broke on phones, from the app's own `app_error` events (phase1614): one
 * row a fault, however many times and on however many phones. Pure: rows in,
 * rows out.
 */
import { z } from 'zod';

const payloadSchema = z.object({
  name: z.string().catch('Error'),
  message: z.string().catch(''),
  stack: z.string().nullable().catch(null),
  fatal: z.boolean().catch(false),
  screen: z.string().nullable().catch(null),
  version: z.string().nullable().catch(null),
});

export interface AppErrorRow {
  /** "TypeError: undefined is not an object". */
  what: string;
  times: number;
  phones: number;
  /** Times it took the app down with it. */
  fatal: number;
  /** The routes it broke, most recent first. */
  screens: string[];
  versions: string[];
  lastAt: string;
  /** The newest one's. */
  stack: string | null;
}

/** By fault, the most phones first. `rows` newest first. */
export function appErrorRows(
  rows: readonly { person_id: string | null; at: string; payload: unknown }[],
): AppErrorRow[] {
  const by = new Map<string, AppErrorRow & { seen: Set<string> }>();
  for (const r of rows) {
    const p = payloadSchema.safeParse(r.payload);
    if (!p.success) continue;
    const { name, message, stack, fatal, screen, version } = p.data;
    const what = message ? `${name}: ${message}` : name;
    const row = by.get(what) ?? {
      what,
      times: 0,
      phones: 0,
      fatal: 0,
      screens: [],
      versions: [],
      lastAt: r.at,
      stack,
      seen: new Set<string>(),
    };
    row.times += 1;
    if (fatal) row.fatal += 1;
    if (r.person_id) row.seen.add(r.person_id);
    if (screen && !row.screens.includes(screen)) row.screens.push(screen);
    if (version && !row.versions.includes(version)) row.versions.push(version);
    by.set(what, row);
  }
  return [...by.values()]
    .map(({ seen, ...row }) => ({ ...row, phones: seen.size }))
    .sort((a, b) => b.phones - a.phones || b.times - a.times || b.lastAt.localeCompare(a.lastAt));
}
