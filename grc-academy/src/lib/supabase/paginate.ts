/**
 * PostgREST returns at most `max_rows` rows per request (1000 on Supabase, set in
 * supabase/config.jsonc and in the hosted project's API settings), whatever
 * `.limit()` asks for. Without paging, larger reads are silently truncated.
 *
 * PAGE_SIZE must not exceed the server's max_rows: a short page is taken to mean
 * the end of the data.
 */
export const PAGE_SIZE = 1000;
const CONCURRENCY = 4;

type PageResult<T> = { data: T[] | null; error: { message: string } | null };

/**
 * Read up to `limit` rows in pages of PAGE_SIZE. `page(from, to)` must apply
 * `.range(from, to)` to a query with a total order (end with a unique column),
 * or rows can repeat or go missing between pages.
 */
export async function fetchRows<T>(
  page: (from: number, to: number) => PromiseLike<PageResult<T>>,
  limit: number,
): Promise<PageResult<T> & { data: T[] }> {
  const rows: T[] = [];
  // The first page is read alone, since most reads fit in it. After a full page,
  // later pages are read CONCURRENCY at a time and appended in order.
  let batch = 1;
  while (rows.length < limit) {
    const ranges: [number, number][] = [];
    for (let k = 0, from = rows.length; k < batch && from < limit; k++, from += PAGE_SIZE) {
      ranges.push([from, Math.min(from + PAGE_SIZE, limit) - 1]);
    }
    const results = await Promise.all(ranges.map(([from, to]) => page(from, to)));
    for (let k = 0; k < results.length; k++) {
      const { data, error } = results[k];
      if (error) return { data: rows, error };
      const got = data ?? [];
      rows.push(...got);
      const [from, to] = ranges[k];
      if (got.length < to - from + 1) return { data: rows, error: null };
    }
    batch = CONCURRENCY;
  }
  return { data: rows, error: null };
}

/** Split values for `.in()` filters so request URLs stay well under proxy limits. */
export function chunk<T>(values: T[], size = 200): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < values.length; i += size) out.push(values.slice(i, i + size));
  return out;
}
