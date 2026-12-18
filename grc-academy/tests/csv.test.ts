import { describe, expect, it } from "vitest";
import { csvSafe, parseCsv, rowsToRecords } from "@/lib/csv";

describe("parseCsv", () => {
  it("parses quoted fields, escaped quotes, commas and CRLF", () => {
    const rows = parseCsv('a,b,c\r\n"x, y","say ""hi""",z\n');
    expect(rows).toEqual([
      ["a", "b", "c"],
      ["x, y", 'say "hi"', "z"],
    ]);
  });

  it("strips a UTF-8 BOM and skips blank lines", () => {
    expect(parseCsv("\uFEFFname\n\nAsha\n")).toEqual([["name"], ["Asha"]]);
  });

  it("handles a final row without newline and empty trailing fields", () => {
    expect(parseCsv("a,b\n1,")).toEqual([
      ["a", "b"],
      ["1", ""],
    ]);
  });
});

describe("rowsToRecords", () => {
  it("normalises headers and maps rows", () => {
    const { records, error } = rowsToRecords(parseCsv("Full Name,Email,Employee-Code\nAsha,a@x.test,E1"), ["full_name", "email"]);
    expect(error).toBeUndefined();
    expect(records).toEqual([{ full_name: "Asha", email: "a@x.test", employee_code: "E1" }]);
  });

  it("reports missing required columns", () => {
    expect(rowsToRecords(parseCsv("name\nAsha"), ["full_name", "email"]).error).toBe("Missing required column(s): full_name, email.");
  });
});

describe("csvSafe", () => {
  it.each(["=SUM(A1)", "+1", "-1", "@cmd"])("neutralises formula-like value %s", (v) => {
    expect(csvSafe(v)).toBe(`'${v}`);
  });
  it("leaves ordinary values untouched", () => {
    expect(csvSafe("Asha Rao")).toBe("Asha Rao");
  });
});
