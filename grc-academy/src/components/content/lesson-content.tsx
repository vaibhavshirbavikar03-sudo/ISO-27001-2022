import { FileText, Lightbulb, ListChecks, MessageSquareWarning, Presentation, Info } from "lucide-react";
import type { ReactNode } from "react";
import { ASSET_KIND_LABELS, formatBytes, type AssetKind } from "@/lib/content/files";
import type { LessonBlock } from "@/lib/validation/content";

export interface LessonAsset {
  id: string;
  kind: AssetKind;
  file_name: string;
  size_bytes: number;
}

export const assetHref = (id: string) => `/api/assets/${id}`;

function Callout({ icon, title, tone, children }: { icon: ReactNode; title: string; tone: "blue" | "amber" | "slate" | "emerald"; children: ReactNode }) {
  const tones = {
    blue: "border-blue-200 bg-blue-50/60",
    amber: "border-amber-200 bg-amber-50/60",
    slate: "border-slate-200 bg-slate-50",
    emerald: "border-emerald-200 bg-emerald-50/60",
  };
  return (
    <aside className={`rounded-md border px-4 py-3 ${tones[tone]}`}>
      <p className="mb-1 flex items-center gap-2 text-sm font-semibold text-ink">
        {icon}
        {title}
      </p>
      <div className="text-sm text-slate-700">{children}</div>
    </aside>
  );
}

const paragraphs = (text: string) =>
  text.split(/\n{2,}/).map((p, i) => (
    <p key={i} className="whitespace-pre-line">
      {p}
    </p>
  ));

export function AssetView({ asset, caption }: { asset: LessonAsset; caption?: string }) {
  const href = assetHref(asset.id);
  if (asset.kind === "image") {
    return (
      <figure>
        {/* Private, signed, same-origin redirect: next/image optimisation does not apply. */}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={href} alt={caption ?? ""} className="max-h-[480px] w-auto max-w-full rounded-md border border-border" loading="lazy" />
        {caption && <figcaption className="mt-1 text-xs text-muted">{caption}</figcaption>}
      </figure>
    );
  }
  if (asset.kind === "video") {
    return (
      <figure>
        <video controls preload="metadata" className="w-full max-w-3xl rounded-md border border-border bg-black" src={href}>
          <a href={href}>Download the video</a>
        </video>
        {caption && <figcaption className="mt-1 text-xs text-muted">{caption}</figcaption>}
      </figure>
    );
  }
  const Icon = asset.kind === "presentation" ? Presentation : FileText;
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      className="flex items-center gap-3 rounded-md border border-border bg-white px-4 py-3 hover:bg-slate-50"
    >
      <Icon aria-hidden className="size-5 shrink-0 text-brand" />
      <span className="min-w-0">
        <span className="block truncate text-sm font-medium text-ink">{caption || asset.file_name}</span>
        <span className="block text-xs text-muted">
          {ASSET_KIND_LABELS[asset.kind]} · {formatBytes(asset.size_bytes)} · {asset.kind === "pdf" ? "opens in a new tab" : "download"}
        </span>
      </span>
    </a>
  );
}

/** Renders validated lesson blocks. Plain text only: every value is escaped by React. */
export function LessonContent({ blocks, assets }: { blocks: LessonBlock[]; assets: LessonAsset[] }) {
  const byId = new Map(assets.map((a) => [a.id, a]));
  if (blocks.length === 0) return <p className="text-sm text-muted">This lesson has no content yet.</p>;
  return (
    <div className="space-y-4 text-[15px] leading-relaxed text-slate-800">
      {blocks.map((b, i) => {
        switch (b.type) {
          case "heading":
            return (
              <h3 key={i} className="pt-2 text-lg font-semibold text-ink">
                {b.text}
              </h3>
            );
          case "paragraph":
            return (
              <div key={i} className="space-y-3">
                {paragraphs(b.text)}
              </div>
            );
          case "list":
            return (
              <ul key={i} className="list-disc space-y-1 pl-6">
                {b.items.map((it, j) => (
                  <li key={j}>{it}</li>
                ))}
              </ul>
            );
          case "example":
            return (
              <Callout key={i} tone="blue" icon={<Lightbulb aria-hidden className="size-4 text-blue-700" />} title={b.title || "Practical example"}>
                {paragraphs(b.text)}
              </Callout>
            );
          case "scenario":
            return (
              <Callout key={i} tone="amber" icon={<MessageSquareWarning aria-hidden className="size-4 text-amber-700" />} title={b.title || "Real-world scenario"}>
                {paragraphs(b.text)}
              </Callout>
            );
          case "takeaways":
            return (
              <Callout key={i} tone="emerald" icon={<ListChecks aria-hidden className="size-4 text-emerald-700" />} title="Key takeaways">
                <ul className="list-disc space-y-1 pl-5">
                  {b.items.map((it, j) => (
                    <li key={j}>{it}</li>
                  ))}
                </ul>
              </Callout>
            );
          case "note":
            return (
              <Callout key={i} tone="slate" icon={<Info aria-hidden className="size-4 text-slate-600" />} title="Note">
                {paragraphs(b.text)}
              </Callout>
            );
          case "asset": {
            const asset = byId.get(b.assetId);
            return asset ? <AssetView key={i} asset={asset} caption={b.caption} /> : null;
          }
        }
      })}
    </div>
  );
}
