import "server-only";
import { readFile } from "node:fs/promises";
import path from "node:path";
import fontkit from "@pdf-lib/fontkit";
import { PDFDocument, rgb, type PDFFont, type PDFPage } from "pdf-lib";

/**
 * Shared PDF helpers. Noto Sans (SIL Open Font License, assets/fonts) is
 * embedded so names with accents and non-English Latin, Greek or Cyrillic
 * letters print correctly; the standard PDF fonts cannot encode them.
 */

export const COLORS = {
  navy: rgb(0.059, 0.11, 0.2),
  blue: rgb(0.114, 0.306, 0.847),
  ink: rgb(0.067, 0.094, 0.153),
  muted: rgb(0.392, 0.443, 0.522),
  line: rgb(0.886, 0.91, 0.941),
  band: rgb(0.973, 0.98, 0.988),
  danger: rgb(0.725, 0.11, 0.11),
};

let fontBytes: Promise<[Buffer, Buffer]> | null = null;
function loadFontBytes() {
  fontBytes ??= Promise.all([
    readFile(path.join(process.cwd(), "assets/fonts/NotoSans-Regular.ttf")),
    readFile(path.join(process.cwd(), "assets/fonts/NotoSans-Bold.ttf")),
  ]);
  return fontBytes;
}

export interface Fonts {
  regular: PDFFont;
  bold: PDFFont;
}

/**
 * pdf-lib lays out every string it draws (about 0.2 ms per call). Report cells
 * repeat a great deal (dates, statuses, titles, names), so reuse the encoding of
 * a string already drawn with this font. The first call still registers the
 * glyphs, so the embedded font and the output are unchanged.
 */
function memoizeEncoding(font: PDFFont): PDFFont {
  const encode = font.encodeText.bind(font);
  const cache = new Map<string, ReturnType<PDFFont["encodeText"]>>();
  font.encodeText = (text: string) => {
    let encoded = cache.get(text);
    if (!encoded) {
      encoded = encode(text);
      if (cache.size < 100_000) cache.set(text, encoded);
    }
    return encoded;
  };
  return font;
}

export async function newDocument(title: string): Promise<{ doc: PDFDocument; fonts: Fonts }> {
  const doc = await PDFDocument.create();
  doc.registerFontkit(fontkit);
  const [regular, bold] = await loadFontBytes();
  // Full embedding: fontkit's subsetter drops most glyphs of Noto Sans, so the
  // whole font is embedded (about 280 KB per face, compressed).
  // Ligatures are off so each character is drawn as its own glyph; textWidth()
  // then measures exactly what is drawn.
  const options = { subset: false, features: { liga: false, clig: false, dlig: false } };
  const fonts = {
    regular: memoizeEncoding(await doc.embedFont(regular, options)),
    bold: memoizeEncoding(await doc.embedFont(bold, options)),
  };
  doc.setTitle(title);
  doc.setCreator("GRC Academy");
  doc.setProducer("GRC Academy");
  doc.setCreationDate(new Date());
  return { doc, fonts };
}

/** Remove control characters that cannot be drawn. */
export function clean(text: string | null | undefined): string {
  return (text ?? "").replace(/[\u0000-\u001f\u007f]+/g, " ");
}

const glyphWidths = new WeakMap<PDFFont, Map<string, number>>();

/**
 * Width of `text` in points. font.widthOfTextAtSize runs a full text layout on
 * every call, which made 18k-row reports take close to a minute. This sums
 * cached per-character advance widths instead. pdf-lib also sums advances
 * without kerning, and newDocument() turns ligatures off, so the two agree.
 */
export function textWidth(font: PDFFont, text: string, size: number): number {
  let cache = glyphWidths.get(font);
  if (!cache) glyphWidths.set(font, (cache = new Map()));
  let units = 0;
  for (const ch of text) {
    let w = cache.get(ch);
    if (w === undefined) cache.set(ch, (w = font.widthOfTextAtSize(ch, 1000)));
    units += w;
  }
  return (units * size) / 1000;
}

/** Shorten text with an ellipsis so it fits `width` points. */
export function fit(text: string, font: PDFFont, size: number, width: number): string {
  const t = clean(text);
  if (textWidth(font, t, size) <= width) return t;
  let lo = 0;
  let hi = t.length;
  while (lo < hi) {
    const mid = Math.ceil((lo + hi) / 2);
    if (textWidth(font, t.slice(0, mid) + "…", size) <= width) lo = mid;
    else hi = mid - 1;
  }
  return t.slice(0, lo).trimEnd() + "…";
}

/** Greedy word wrap to `width` points. */
export function wrap(text: string, font: PDFFont, size: number, width: number): string[] {
  const lines: string[] = [];
  for (const para of clean(text).split(/\s*\n\s*/)) {
    let line = "";
    for (const word of para.split(/\s+/).filter(Boolean)) {
      const next = line ? `${line} ${word}` : word;
      if (textWidth(font, next, size) <= width || !line) line = next;
      else {
        lines.push(line);
        line = word;
      }
    }
    if (line) lines.push(fit(line, font, size, width));
  }
  return lines;
}

export function centered(page: PDFPage, text: string, y: number, font: PDFFont, size: number, color = COLORS.ink) {
  const t = fit(text, font, size, page.getWidth() - 120);
  page.drawText(t, { x: (page.getWidth() - textWidth(font, t, size)) / 2, y, size, font, color });
}

// ------------------------------------------------------------ table reports

export interface TableColumn<T> {
  header: string;
  /** Relative width. */
  width: number;
  align?: "left" | "right";
  value: (row: T) => string;
}

export interface Section<T> {
  title: string;
  columns: TableColumn<T>[];
  rows: T[];
  empty?: string;
}

const A4_LANDSCAPE: [number, number] = [841.89, 595.28];
const MARGIN = 36;

/**
 * A landscape A4 report: a heading block, key figures, then tables that
 * continue across pages with repeated headers and page numbers.
 */
export async function tableReport(opts: {
  title: string;
  subtitle: string;
  meta: string[];
  figures: { label: string; value: string }[];
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  sections: Section<any>[];
  footer: string;
}): Promise<Uint8Array> {
  const { doc, fonts } = await newDocument(opts.title);
  const [W, H] = A4_LANDSCAPE;
  const inner = W - MARGIN * 2;
  let page = doc.addPage(A4_LANDSCAPE);
  let y = H - MARGIN;

  const newPage = () => {
    page = doc.addPage(A4_LANDSCAPE);
    y = H - MARGIN;
  };

  page.drawText(fit(opts.title, fonts.bold, 18, inner), { x: MARGIN, y: y - 18, size: 18, font: fonts.bold, color: COLORS.navy });
  y -= 36;
  page.drawText(fit(opts.subtitle, fonts.regular, 10, inner), { x: MARGIN, y, size: 10, font: fonts.regular, color: COLORS.muted });
  y -= 14;
  for (const m of opts.meta) {
    page.drawText(fit(m, fonts.regular, 9, inner), { x: MARGIN, y, size: 9, font: fonts.regular, color: COLORS.muted });
    y -= 12;
  }
  y -= 8;

  // Key figures in a row of boxes.
  if (opts.figures.length) {
    const gap = 8;
    const bw = (inner - gap * (opts.figures.length - 1)) / opts.figures.length;
    opts.figures.forEach((f, i) => {
      const x = MARGIN + i * (bw + gap);
      page.drawRectangle({ x, y: y - 46, width: bw, height: 46, borderColor: COLORS.line, borderWidth: 1, color: COLORS.band });
      page.drawText(fit(f.label, fonts.regular, 8, bw - 16), { x: x + 8, y: y - 15, size: 8, font: fonts.regular, color: COLORS.muted });
      page.drawText(fit(f.value, fonts.bold, 15, bw - 16), { x: x + 8, y: y - 37, size: 15, font: fonts.bold, color: COLORS.ink });
    });
    y -= 64;
  }

  const ROW = 16;
  const SIZE = 8;
  for (const s of opts.sections) {
    if (y < MARGIN + 80) newPage();
    page.drawText(s.title, { x: MARGIN, y: y - 12, size: 12, font: fonts.bold, color: COLORS.navy });
    y -= 22;
    const total = s.columns.reduce((a, c) => a + c.width, 0);
    const widths = s.columns.map((c) => (c.width / total) * inner);
    // A left-aligned cell after a right-aligned one gets extra space so the two don't touch.
    const pads = s.columns.map((c, i) => (c.align !== "right" && i > 0 && s.columns[i - 1].align === "right" ? 14 : 4));
    const header = () => {
      page.drawRectangle({ x: MARGIN, y: y - ROW + 4, width: inner, height: ROW, color: COLORS.navy });
      let x = MARGIN;
      s.columns.forEach((c, i) => {
        const t = fit(c.header, fonts.bold, SIZE, widths[i] - 4 - pads[i]);
        const tx = c.align === "right" ? x + widths[i] - 4 - textWidth(fonts.bold, t, SIZE) : x + pads[i];
        page.drawText(t, { x: tx, y: y - 8, size: SIZE, font: fonts.bold, color: rgb(1, 1, 1) });
        x += widths[i];
      });
      y -= ROW;
    };
    header();
    if (!s.rows.length) {
      page.drawText(s.empty ?? "No data for these filters.", { x: MARGIN + 4, y: y - 8, size: SIZE, font: fonts.regular, color: COLORS.muted });
      y -= ROW;
    }
    s.rows.forEach((row, ri) => {
      if (y < MARGIN + ROW + 14) {
        newPage();
        header();
      }
      if (ri % 2 === 1) page.drawRectangle({ x: MARGIN, y: y - ROW + 4, width: inner, height: ROW, color: COLORS.band });
      let x = MARGIN;
      s.columns.forEach((c, i) => {
        const t = fit(c.value(row), fonts.regular, SIZE, widths[i] - 4 - pads[i]);
        const tx = c.align === "right" ? x + widths[i] - 4 - textWidth(fonts.regular, t, SIZE) : x + pads[i];
        page.drawText(t, { x: tx, y: y - 8, size: SIZE, font: fonts.regular, color: COLORS.ink });
        x += widths[i];
      });
      y -= ROW;
    });
    y -= 18;
  }

  const pages = doc.getPages();
  pages.forEach((p, i) => {
    p.drawText(fit(opts.footer, fonts.regular, 7, inner - 80), { x: MARGIN, y: 18, size: 7, font: fonts.regular, color: COLORS.muted });
    const label = `Page ${i + 1} of ${pages.length}`;
    p.drawText(label, { x: W - MARGIN - textWidth(fonts.regular, label, 7), y: 18, size: 7, font: fonts.regular, color: COLORS.muted });
  });
  return doc.save();
}
