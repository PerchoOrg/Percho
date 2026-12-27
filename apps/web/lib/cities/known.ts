/**
 * The places a city is known for, as its research names them (phase726) —
 * read defensively: a model wrote this.
 */
import { extractJsonObject } from '@/lib/utils/extract-json';

export interface KnownPlace {
  name: string;
  /** One sentence on what it is: what its own sentence is written from (`place-lines.ts`). */
  highlight: string | null;
}

/** As many as five of five kinds, and no more whatever the answer holds. */
export const KNOWN_MAX = 25;
const NOTE_MAX_CHARS = 160;

/** `{ known: [...] }`, or a research answer that carries one. PURE. */
export function parseKnownPlaces(answer: unknown): KnownPlace[] {
  let parsed: unknown = answer;
  if (typeof answer === 'string') {
    const json = extractJsonObject(answer);
    if (!json) return [];
    try {
      parsed = JSON.parse(json);
    } catch {
      return [];
    }
  }
  const list = (parsed as { known?: unknown } | null)?.known;
  if (!Array.isArray(list)) return [];
  const out: KnownPlace[] = [];
  const seen = new Set<string>();
  for (const item of list as Array<{ name?: unknown; highlight?: unknown } | null>) {
    const name = typeof item?.name === 'string' ? item.name.trim() : '';
    const key = name.toLowerCase();
    if (!name || seen.has(key)) continue;
    seen.add(key);
    const line =
      typeof item?.highlight === 'string' ? item.highlight.trim().replace(/\s+/g, ' ') : '';
    out.push({ name, highlight: line && line.length <= NOTE_MAX_CHARS ? line : null });
    if (out.length >= KNOWN_MAX) break;
  }
  return out;
}
