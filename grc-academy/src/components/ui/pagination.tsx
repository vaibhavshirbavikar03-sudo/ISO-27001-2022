import Link from "next/link";
import { buttonClasses } from "./button";

/** Previous/next pagination that preserves the current query string. */
export function Pagination({
  basePath,
  params,
  page,
  pageSize,
  total,
}: {
  basePath: string;
  params: Record<string, string>;
  page: number;
  pageSize: number;
  total: number;
}) {
  const pages = Math.max(1, Math.ceil(total / pageSize));
  if (pages <= 1) return null;
  const href = (p: number) => {
    const q = new URLSearchParams({ ...params, page: String(p) });
    for (const [k, v] of [...q.entries()]) if (!v) q.delete(k);
    return `${basePath}?${q.toString()}`;
  };
  return (
    <nav aria-label="Pagination" className="flex items-center justify-between border-t border-border px-4 py-3 text-sm">
      <p className="text-muted">
        Page {page} of {pages} · {total} total
      </p>
      <div className="flex gap-2">
        {page > 1 ? (
          <Link href={href(page - 1)} className={buttonClasses("secondary", "sm")}>Previous</Link>
        ) : null}
        {page < pages ? (
          <Link href={href(page + 1)} className={buttonClasses("secondary", "sm")}>Next</Link>
        ) : null}
      </div>
    </nav>
  );
}
