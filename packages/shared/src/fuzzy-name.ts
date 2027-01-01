/**
 * A misspelt place name (phase657). A buyer typed "harvesr" and "harvesr
 * past" on 2026-12-03 and got nothing, though Harvest Park has a film; the
 * search matched names only as substrings. `searchEntities` falls back to
 * this when the exact read finds no city and no community.
 *
 * Word by word: every word of the query must sit close to some word of the
 * name — or to its start, since a name is often half typed ("harve"). Close
 * means a few edits (insert, delete, substitute, swap two neighbours), more
 * for longer words; one- and two-letter words must match exactly.
 */

/** Damerau–Levenshtein (optimal string alignment) distance. */
export function editDistance(a: string, b: string): number {
  const d: number[][] = Array.from({ length: a.length + 1 }, (_, i) =>
    Array.from({ length: b.length + 1 }, (_, j) => (i === 0 ? j : j === 0 ? i : 0)),
  );
  const at = (i: number, j: number) => d[i]?.[j] ?? Number.POSITIVE_INFINITY;
  for (let i = 1; i <= a.length; i++) {
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      let v = Math.min(at(i - 1, j) + 1, at(i, j - 1) + 1, at(i - 1, j - 1) + cost);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) {
        v = Math.min(v, at(i - 2, j - 2) + 1);
      }
      const row = d[i];
      if (row) row[j] = v;
    }
  }
  return at(a.length, b.length);
}

/**
 * Edits a query word of this length may carry. Loose enough for "harvesr",
 * tight enough that "milton" or "golf" pull in no filmed name: a match here
 * hides the "Request this city/community" answer.
 */
function tolerance(len: number): number {
  if (len <= 2) return 0;
  if (len <= 5) return 1;
  return len <= 9 ? 2 : 3;
}

function words(s: string): string[] {
  return s
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter(Boolean);
}

/**
 * A word's distance from a name word, or from as much of it as was typed.
 * The first letter is taken as typed: slips are rarely there, and without
 * it "milton" is two edits from the start of "hamilton".
 */
function closeness(w: string, n: string): number {
  if (w[0] !== n[0]) return Number.POSITIVE_INFINITY;
  return Math.min(editDistance(w, n), editDistance(w, n.slice(0, w.length)));
}

/**
 * How far `q` is from `name` — the sum of each query word's best distance —
 * or null when some word is not close to any word of the name left over.
 * `q` is the folded search string (`[a-z0-9 -]`).
 */
export function fuzzyNameDistance(q: string, name: string): number | null {
  const qs = words(q);
  const ns = words(name);
  if (qs.length === 0 || ns.length === 0) return null;
  // Each query word takes a name word of its own: "harvesr park" is not
  // Harvest Grove because "park" is close to the start of "harvest".
  const free = [...ns];
  let total = 0;
  for (const w of qs) {
    let best = Number.POSITIVE_INFINITY;
    let at = -1;
    free.forEach((n, i) => {
      const d = closeness(w, n);
      if (d < best) [best, at] = [d, i];
    });
    if (best > tolerance(w.length)) return null;
    free.splice(at, 1);
    total += best;
  }
  return total;
}

/** The items whose name is close to `q`, nearest first. */
export function fuzzyMatches<T>(q: string, items: T[], name: (item: T) => string): T[] {
  return items
    .flatMap((item) => {
      const dist = fuzzyNameDistance(q, name(item));
      return dist === null ? [] : [{ item, dist }];
    })
    .sort((a, b) => a.dist - b.dist || name(a.item).localeCompare(name(b.item)))
    .map((m) => m.item);
}

/**
 * Whether `name` may be what was meant by `q` (phase1500): close word by word,
 * or close when both are run together ("rivewalk", "River Walk"). The database's
 * own likeness (`community_name_candidates`) is looser: it answers "zzyx farms"
 * with every Farms.
 */
export function mayMean(q: string, name: string): boolean {
  if (fuzzyNameDistance(q, name) !== null) return true;
  const typed = words(q).join('');
  return editDistance(typed, words(name).join('')) <= tolerance(typed.length);
}
