/**
 * The facts a reviewer has marked to leave out, by board, until the board is
 * answered (phase1288). Kept in the browser as the photos' marks are, so a
 * reload loses none. PURE.
 */
export type FactMarks = ReadonlyMap<string, ReadonlySet<string>>;

/** A fact marked, or its mark taken back. */
export function tapFact(all: FactMarks, board: string, line: string): FactMarks {
  const mine = new Set(all.get(board));
  if (!mine.delete(line)) mine.add(line);
  return new Map(all).set(board, mine);
}

export const packFacts = (all: FactMarks): string =>
  JSON.stringify([...all].flatMap(([id, lines]) => (lines.size > 0 ? [[id, [...lines]]] : [])));

export function unpackFacts(text: string | null): FactMarks {
  const out = new Map<string, ReadonlySet<string>>();
  let raw: unknown;
  try {
    raw = JSON.parse(text ?? '[]');
  } catch {
    return out;
  }
  for (const entry of Array.isArray(raw) ? raw : []) {
    const [id, list] = Array.isArray(entry) ? entry : [];
    if (typeof id !== 'string' || !Array.isArray(list)) continue;
    const lines = list.filter((l): l is string => typeof l === 'string');
    if (lines.length > 0) out.set(id, new Set(lines));
  }
  return out;
}
