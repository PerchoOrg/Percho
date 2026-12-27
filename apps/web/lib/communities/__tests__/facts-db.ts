/**
 * The PostgREST calls the facts modules make, over rows in memory — for their
 * tests (phase1307). A table is an array of rows; what a test wrote is read
 * back from `tables`.
 */
type Row = Record<string, unknown>;
export type FactsTables = Record<string, object[]>;

const KEYS: Record<string, string[]> = {
  community_facts: ['community_id', 'answer', 'side', 'place'],
  city_facts: ['city_id', 'answer', 'side', 'place'],
  metro_area_facts: ['metro_area_id', 'answer', 'side', 'place'],
};

// biome-ignore lint/suspicious/noExplicitAny: stands in for a database client
export function factsTestDb(tables: FactsTables): any {
  const from = (table: string) => {
    const all = () => {
      tables[table] ??= [];
      return tables[table] as Row[];
    };
    let filter = (_: Row) => true;
    let change: Row | null = null;
    let removing = false;
    let counting = false;
    const narrow = (next: (r: Row) => boolean) => {
      const was = filter;
      filter = (r) => was(r) && next(r);
    };
    const run = () => {
      const rows = all().filter(filter);
      if (removing) tables[table] = all().filter((r) => !rows.includes(r));
      if (change) for (const r of rows) Object.assign(r, change);
      return counting
        ? { count: rows.length, data: null, error: null }
        : { data: rows.map((r) => ({ ...r })), error: null };
    };
    const chain = {
      select: (_columns?: string, opts?: { count?: string; head?: boolean }) => {
        counting = Boolean(opts?.head);
        return chain;
      },
      eq: (k: string, v: unknown) => {
        narrow((r) => r[k] === v);
        return chain;
      },
      neq: (k: string, v: unknown) => {
        narrow((r) => r[k] !== v);
        return chain;
      },
      delete: () => {
        removing = true;
        return chain;
      },
      gte: (k: string, v: number) => {
        narrow((r) => Number(r[k]) >= v);
        return chain;
      },
      in: (k: string, v: unknown[]) => {
        narrow((r) => v.includes(r[k]));
        return chain;
      },
      order: () => chain,
      range: () => chain,
      update: (v: Row) => {
        change = v;
        return chain;
      },
      insert: (rows: Row | Row[]) => {
        all().push(...(Array.isArray(rows) ? rows : [rows]).map((r) => ({ ...r })));
        return Promise.resolve({ error: null });
      },
      upsert: (rows: Row[], opts?: { ignoreDuplicates?: boolean }) => {
        const key = KEYS[table] ?? ['id'];
        for (const row of rows) {
          const at = all().findIndex((r) => key.every((k) => r[k] === row[k]));
          if (at < 0) all().push({ ...row });
          else if (!opts?.ignoreDuplicates) all()[at] = { ...all()[at], ...row };
        }
        return Promise.resolve({ error: null });
      },
      maybeSingle: () => Promise.resolve({ data: run().data?.[0] ?? null, error: null }),
      single: () => Promise.resolve({ data: run().data?.[0] ?? null, error: null }),
      // biome-ignore lint/suspicious/noThenProperty: a PostgREST query is awaited as it stands
      then: (done: (r: unknown) => unknown) => Promise.resolve(run()).then(done),
    };
    return chain;
  };
  return { from };
}
