import { describe, expect, it } from "vitest";
import { checkFileMeta, extensionOf, formatBytes, sanitizeFileName, signatureMatches } from "@/lib/content/files";
import { moduleDetailsSchema, orgModuleSchema, parseBlocks, reviewSchema, safeBlocks } from "@/lib/validation/content";

const bytes = (...b: (number | string)[]) => new Uint8Array(b.flatMap((x) => (typeof x === "string" ? Array.from(x, (c) => c.charCodeAt(0)) : [x])));
const ID = "a0000000-0000-4000-a000-000000000001";

describe("file rules", () => {
  it("allows only listed extensions", () => {
    expect(checkFileMeta("policy.pdf", 1000).ok).toBe(true);
    expect(checkFileMeta("deck.PPTX", 1000).ok).toBe(true);
    for (const name of ["run.exe", "page.html", "image.svg", "macro.docm", "old.ppt", "noext"]) expect(checkFileMeta(name, 10).ok).toBe(false);
  });
  it("enforces per-kind size limits", () => {
    expect(checkFileMeta("photo.png", 6 * 1024 * 1024).ok).toBe(false);
    expect(checkFileMeta("intro.mp4", 150 * 1024 * 1024).ok).toBe(true);
    expect(checkFileMeta("intro.mp4", 201 * 1024 * 1024).ok).toBe(false);
    expect(checkFileMeta("empty.pdf", 0).ok).toBe(false);
  });
  it("sanitizes names", () => {
    expect(sanitizeFileName("../../etc/passwd.pdf")).toBe("passwd.pdf");
    expect(sanitizeFileName("C:\\Users\\me\\report.pdf")).toBe("report.pdf");
    expect(sanitizeFileName('my <script>"plan"?.pdf')).toBe("my scriptplan.pdf");
    expect(sanitizeFileName(`${"a".repeat(300)}.pdf`).length).toBeLessThanOrEqual(200);
    expect(extensionOf(sanitizeFileName(`${"a".repeat(300)}.pdf`))).toBe("pdf");
  });
  it("checks file signatures against the extension", () => {
    expect(signatureMatches("pdf", bytes("%PDF-1.7"))).toBe(true);
    expect(signatureMatches("pdf", bytes("<html>"))).toBe(false);
    expect(signatureMatches("docx", bytes(0x50, 0x4b, 0x03, 0x04))).toBe(true);
    expect(signatureMatches("mp4", bytes(0, 0, 0, 0x18, "ftypmp42"))).toBe(true);
    expect(signatureMatches("png", bytes(0x89, "PNG", 0x0d, 0x0a, 0x1a, 0x0a))).toBe(true);
    expect(signatureMatches("jpg", bytes(0xff, 0xd8, 0xff, 0xe0))).toBe(true);
    expect(signatureMatches("webp", bytes("RIFF", 0, 0, 0, 0, "WEBP"))).toBe(true);
    expect(signatureMatches("png", bytes(0xff, 0xd8, 0xff))).toBe(false);
    expect(signatureMatches("exe", bytes("MZ"))).toBe(false);
  });
  it("formats sizes", () => {
    expect(formatBytes(512)).toBe("512 B");
    expect(formatBytes(2048)).toBe("2 KB");
    expect(formatBytes(5 * 1024 * 1024)).toBe("5.0 MB");
  });
});

describe("lesson blocks", () => {
  it("accepts every block type", () => {
    const r = parseBlocks(
      JSON.stringify([
        { type: "heading", text: "Intro" },
        { type: "paragraph", text: "Hello\n\nWorld" },
        { type: "list", items: ["a", "b"] },
        { type: "example", text: "e" },
        { type: "scenario", title: "S", text: "s" },
        { type: "takeaways", items: ["t"] },
        { type: "note", text: "n" },
        { type: "asset", assetId: ID, caption: "c" },
      ]),
    );
    expect(r.ok).toBe(true);
  });
  it("rejects unknown types, markup and bad JSON with a located message", () => {
    expect(parseBlocks('[{"type":"html","text":"x"}]').ok).toBe(false);
    const markup = parseBlocks('[{"type":"paragraph","text":"ok"},{"type":"paragraph","text":"<script>"}]');
    expect(markup.ok).toBe(false);
    if (!markup.ok) expect(markup.error).toMatch(/^Block 2:/);
    expect(parseBlocks("{not json").ok).toBe(false);
    expect(parseBlocks('[{"type":"list","items":[]}]').ok).toBe(false);
    expect(parseBlocks(JSON.stringify(Array.from({ length: 61 }, () => ({ type: "note", text: "x" })))).ok).toBe(false);
  });
  it("safeBlocks drops invalid stored blocks instead of failing", () => {
    expect(safeBlocks([{ type: "paragraph", text: "ok" }, { type: "evil" }, "junk"])).toHaveLength(1);
    expect(safeBlocks(null)).toEqual([]);
  });
});

describe("module and review schemas", () => {
  const base = { title: "Policy", summary: "", learningObjectives: "", estimatedMinutes: "" };
  it("parses the AI-assisted checkbox and module type", () => {
    expect(moduleDetailsSchema.parse({ ...base, aiAssisted: "on", moduleType: "policy" })).toMatchObject({ aiAssisted: true, moduleType: "policy" });
    expect(moduleDetailsSchema.parse(base)).toMatchObject({ aiAssisted: false, moduleType: "course" });
    expect(moduleDetailsSchema.safeParse({ ...base, moduleType: "quiz" }).success).toBe(false);
  });
  it("treats an empty framework as none", () => {
    expect(orgModuleSchema.parse({ ...base, frameworkId: "" }).frameworkId).toBeNull();
    expect(orgModuleSchema.safeParse({ ...base, frameworkId: "x" }).success).toBe(false);
  });
  it("validates review actions", () => {
    expect(reviewSchema.safeParse({ moduleId: ID, action: "approved", aiAttested: "on" }).success).toBe(true);
    expect(reviewSchema.safeParse({ moduleId: ID, action: "published" }).success).toBe(false);
    expect(reviewSchema.safeParse({ moduleId: ID, action: "submitted", comment: "<b>" }).success).toBe(false);
  });
});
