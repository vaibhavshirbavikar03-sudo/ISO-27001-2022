// @vitest-environment node
import { describe, expect, it } from "vitest";
import { chunk, fetchRows, PAGE_SIZE } from "@/lib/supabase/paginate";
import { newDocument, textWidth, fit } from "@/lib/pdf/document";

/** A fake PostgREST source that, like Supabase, never returns more than max_rows per request. */
function source(total: number, maxRows = PAGE_SIZE) {
  const calls: [number, number][] = [];
  const page = async (from: number, to: number) => {
    calls.push([from, to]);
    const end = Math.min(to + 1, total, from + maxRows);
    return { data: Array.from({ length: Math.max(0, end - from) }, (_, i) => from + i), error: null };
  };
  return { page, calls };
}

describe("fetchRows", () => {
  it("reads past the server's per-request cap, in order and without gaps", async () => {
    const { page, calls } = source(4321);
    const { data, error } = await fetchRows(page, 20000);
    expect(error).toBeNull();
    expect(data).toHaveLength(4321);
    expect(data.every((v, i) => v === i)).toBe(true);
    expect(calls[0]).toEqual([0, PAGE_SIZE - 1]);
  });

  it("makes one request when the data fits in a page", async () => {
    const { page, calls } = source(12);
    expect((await fetchRows(page, 20000)).data).toHaveLength(12);
    expect(calls).toHaveLength(1);
  });

  it("stops at the limit, so callers can detect truncation with limit + 1", async () => {
    const { page, calls } = source(50000);
    const { data } = await fetchRows(page, 2501);
    expect(data).toHaveLength(2501);
    expect(Math.max(...calls.map(([, to]) => to))).toBe(2500);
  });

  it("handles an exact multiple of the page size", async () => {
    const { page } = source(PAGE_SIZE * 2);
    expect((await fetchRows(page, 20000)).data).toHaveLength(PAGE_SIZE * 2);
  });

  it("returns the error and the rows read so far", async () => {
    let n = 0;
    const res = await fetchRows(async (from, to) => (++n === 2 ? { data: null, error: { message: "boom" } } : { data: Array.from({ length: to - from + 1 }, () => 1), error: null }), 5000);
    expect(res.error?.message).toBe("boom");
    expect(res.data).toHaveLength(PAGE_SIZE);
  });

  it("splits long id lists for .in() filters", () => {
    expect(chunk(Array.from({ length: 450 }, (_, i) => i)).map((c) => c.length)).toEqual([200, 200, 50]);
    expect(chunk([])).toEqual([]);
  });
});

describe("PDF text measurement", () => {
  it("measures text exactly as pdf-lib draws it, so fitted text cannot overflow", async () => {
    const { fonts } = await newDocument("t");
    for (const t of ["Employee 1234", "Zoë Łukasz Ърмак", "GRC-2026-AAAAA-BBBBB", "office fluff affinity", "Avg. score 87.5%", ""]) {
      for (const font of [fonts.regular, fonts.bold]) {
        expect(textWidth(font, t, 8)).toBeCloseTo(font.widthOfTextAtSize(t, 8), 6);
      }
    }
    const fitted = fit("A very long training assignment title that cannot fit", fonts.regular, 8, 60);
    expect(fitted.endsWith("…")).toBe(true);
    expect(fonts.regular.widthOfTextAtSize(fitted, 8)).toBeLessThanOrEqual(60);
  });
});
