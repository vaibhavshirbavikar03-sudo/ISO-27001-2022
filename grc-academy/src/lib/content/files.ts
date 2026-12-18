/**
 * Upload rules for training files: an allow-list by extension, the MIME type
 * stored with the object, a per-kind size cap and a magic-byte signature that
 * the uploaded bytes must match. Pure functions — shared by server and client
 * (the client check is only a convenience; the server re-checks everything).
 */
export type AssetKind = "pdf" | "presentation" | "document" | "video" | "image";

const MB = 1024 * 1024;

interface FileRule {
  kind: AssetKind;
  mime: string;
  maxBytes: number;
}

export const FILE_RULES: Record<string, FileRule> = {
  pdf: { kind: "pdf", mime: "application/pdf", maxBytes: 25 * MB },
  pptx: { kind: "presentation", mime: "application/vnd.openxmlformats-officedocument.presentationml.presentation", maxBytes: 50 * MB },
  docx: { kind: "document", mime: "application/vnd.openxmlformats-officedocument.wordprocessingml.document", maxBytes: 25 * MB },
  mp4: { kind: "video", mime: "video/mp4", maxBytes: 200 * MB },
  webm: { kind: "video", mime: "video/webm", maxBytes: 200 * MB },
  png: { kind: "image", mime: "image/png", maxBytes: 5 * MB },
  jpg: { kind: "image", mime: "image/jpeg", maxBytes: 5 * MB },
  jpeg: { kind: "image", mime: "image/jpeg", maxBytes: 5 * MB },
  webp: { kind: "image", mime: "image/webp", maxBytes: 5 * MB },
};

export const ACCEPT_ATTRIBUTE = Object.keys(FILE_RULES)
  .map((e) => `.${e}`)
  .join(",");

export const ASSET_KIND_LABELS: Record<AssetKind, string> = {
  pdf: "PDF",
  presentation: "PowerPoint",
  document: "Word document",
  video: "Video",
  image: "Image",
};

export function extensionOf(fileName: string): string {
  const m = /\.([A-Za-z0-9]{2,5})$/.exec(fileName);
  return m ? m[1].toLowerCase() : "";
}

/** Strip any path, control characters and markup; keep a readable, bounded name. */
export function sanitizeFileName(name: string): string {
  const base = name.split(/[\\/]/).pop() ?? "";
  const clean = base.replace(/[\u0000-\u001f\u007f<>:"|?*]/g, "").replace(/\s+/g, " ").trim();
  if (clean.length <= 200) return clean;
  const ext = extensionOf(clean);
  return `${clean.slice(0, 190 - ext.length).trim()}.${ext}`;
}

export type FileCheck = { ok: true; ext: string; rule: FileRule } | { ok: false; error: string };

export function checkFileMeta(fileName: string, size: number): FileCheck {
  const ext = extensionOf(fileName);
  const rule = FILE_RULES[ext];
  if (!rule) return { ok: false, error: "This file type is not allowed. Use PDF, PowerPoint (.pptx), Word (.docx), MP4/WebM video or PNG/JPEG/WebP images." };
  if (!Number.isFinite(size) || size <= 0) return { ok: false, error: "The file is empty." };
  if (size > rule.maxBytes) return { ok: false, error: `${ASSET_KIND_LABELS[rule.kind]} files can be at most ${Math.round(rule.maxBytes / MB)} MB.` };
  return { ok: true, ext, rule };
}

const ascii = (s: string) => Array.from(s, (c) => c.charCodeAt(0));
const startsWith = (bytes: Uint8Array, sig: number[], offset = 0) => sig.every((b, i) => bytes[offset + i] === b);

/** Does the file's leading content match what its extension claims? */
export function signatureMatches(ext: string, head: Uint8Array): boolean {
  switch (ext) {
    case "pdf":
      return startsWith(head, ascii("%PDF-"));
    case "pptx":
    case "docx":
      return startsWith(head, [0x50, 0x4b, 0x03, 0x04]); // ZIP (Office Open XML)
    case "mp4":
      return startsWith(head, ascii("ftyp"), 4);
    case "webm":
      return startsWith(head, [0x1a, 0x45, 0xdf, 0xa3]);
    case "png":
      return startsWith(head, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
    case "jpg":
    case "jpeg":
      return startsWith(head, [0xff, 0xd8, 0xff]);
    case "webp":
      return startsWith(head, ascii("RIFF")) && startsWith(head, ascii("WEBP"), 8);
    default:
      return false;
  }
}

export function formatBytes(n: number): string {
  if (n < 1024) return `${n} B`;
  if (n < MB) return `${(n / 1024).toFixed(0)} KB`;
  return `${(n / MB).toFixed(1)} MB`;
}
