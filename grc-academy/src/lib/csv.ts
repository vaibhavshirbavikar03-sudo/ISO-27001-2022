/**
 * Minimal RFC 4180 CSV parser (quoted fields, escaped quotes, CRLF/LF).
 * Used for employee bulk import; input size is capped by the caller.
 */
export function parseCsv(input: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let inQuotes = false;
  const text = input.replace(/^\uFEFF/, ""); // strip BOM (Excel exports)

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (inQuotes) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          field += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        field += ch;
      }
      continue;
    }
    if (ch === '"' && field === "") inQuotes = true;
    else if (ch === ",") {
      row.push(field);
      field = "";
    } else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && text[i + 1] === "\n") i++;
      row.push(field);
      rows.push(row);
      row = [];
      field = "";
    } else field += ch;
  }
  if (field !== "" || row.length > 0) {
    row.push(field);
    rows.push(row);
  }
  return rows.filter((r) => r.some((c) => c.trim() !== ""));
}

/**
 * Convert parsed rows to objects keyed by normalised header names
 * ("Full Name" → "full_name"). Returns an error for missing required headers.
 */
export function rowsToRecords(
  rows: string[][],
  required: readonly string[],
): { records: Record<string, string>[]; error?: string } {
  if (rows.length === 0) return { records: [], error: "The file is empty." };
  const headers = rows[0].map((h) => h.trim().toLowerCase().replace(/[\s-]+/g, "_"));
  const missing = required.filter((r) => !headers.includes(r));
  if (missing.length) return { records: [], error: `Missing required column(s): ${missing.join(", ")}.` };
  const records = rows.slice(1).map((r) => Object.fromEntries(headers.map((h, i) => [h, (r[i] ?? "").trim()])));
  return { records };
}

/** Neutralise spreadsheet formula injection when values are later exported. */
export function csvSafe(value: string): string {
  return /^[=+\-@\t\r]/.test(value) ? `'${value}` : value;
}
