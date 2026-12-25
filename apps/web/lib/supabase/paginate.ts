/**
 * Read every row of a query, a page at a time.
 *
 * PostgREST caps each response at 1000 rows, and `.range(0, 9999)` does not
 * lift the cap — it silently returns the first thousand. A whole-table read
 * that skips this looks right until the table grows past it. The caller
 * supplies the query with a stable `.order()`; this supplies the range.
 *
 *   const rows = await readAllPages((from, to) =>
 *     sb.from('listings').select('id, community_id').order('id').range(from, to));
 *
 * Throws on the first failed page: a partial read is worse than none for every
 * caller that needs "all" (a stream cleanup reading a short live set would
 * offer live videos for deletion).
 */
export const PAGE_ROWS = 1000;

export async function readAllPages<T>(
  page: (
    from: number,
    to: number,
  ) => PromiseLike<{ data: T[] | null; error: { message: string } | null }>,
): Promise<T[]> {
  const out: T[] = [];
  for (let from = 0; ; from += PAGE_ROWS) {
    const { data, error } = await page(from, from + PAGE_ROWS - 1);
    if (error) throw new Error(`paged read failed at row ${from}: ${error.message}`);
    const rows = data ?? [];
    out.push(...rows);
    if (rows.length < PAGE_ROWS) return out;
  }
}

/**
 * How many ids one request carries. They travel in its address, 39 characters
 * each: the database refuses it between 600 and 700 (27 KB), and Node on the
 * Mac fails from about 395 (measured 2026-12-25, phase1284).
 */
export const BATCH_IDS = 100;

/**
 * Every row `read` finds for a list of ids that grows with the catalogue: a
 * batch of ids at a time, each batch in pages. The query needs a stable
 * `.order()`, as for `readAllPages`; the answers follow the ids' batches, so
 * an order across all of them is the caller's to make. Throws like it too.
 */
export async function readByIds<T>(
  ids: readonly string[],
  read: (
    batch: string[],
    from: number,
    to: number,
  ) => PromiseLike<{ data: T[] | null; error: { message: string } | null }>,
): Promise<T[]> {
  const batches: string[][] = [];
  for (let i = 0; i < ids.length; i += BATCH_IDS) batches.push(ids.slice(i, i + BATCH_IDS));
  const rows = await Promise.all(
    batches.map((batch) => readAllPages((from, to) => read(batch, from, to))),
  );
  return rows.flat();
}
