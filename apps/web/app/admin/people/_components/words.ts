/** How the people pages say a time, a stretch and a person (phase1264). */
import { USAGE_TIME_ZONE } from '@/lib/usage/summary';

const WHEN = new Intl.DateTimeFormat('en-US', {
  timeZone: USAGE_TIME_ZONE,
  month: 'short',
  day: 'numeric',
  hour: 'numeric',
  minute: '2-digit',
});
const DAY = new Intl.DateTimeFormat('en-US', {
  timeZone: USAGE_TIME_ZONE,
  month: 'short',
  day: 'numeric',
});
const CLOCK = new Intl.DateTimeFormat('en-US', {
  timeZone: USAGE_TIME_ZONE,
  hour: 'numeric',
  minute: '2-digit',
});

export const when = (iso: string): string => WHEN.format(new Date(iso));
export const day = (iso: string): string => DAY.format(new Date(iso));
export const clock = (iso: string): string => CLOCK.format(new Date(iso));

export const minutes = (m: number): string =>
  m < 1 ? 'under 1 min' : m < 90 ? `${Math.round(m)} min` : `${(m / 60).toFixed(1)} h`;

export const hours = (h: number | null): string =>
  h === null ? '—' : h < 1 ? `${Math.max(1, Math.round(h * 60))} min` : `${h.toFixed(1)} h`;

/** A person as a row names them: their name, or the phone nobody signed in on. */
export const called = (p: { key: string; name: string | null }): string =>
  p.name ?? `Phone ${p.key.slice(0, 6)}`;
