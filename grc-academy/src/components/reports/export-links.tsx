import { FileSpreadsheet, FileText } from "lucide-react";
import { buttonClasses } from "@/components/ui";

/** Excel and PDF download links that carry the page's current filters. */
export function ExportLinks({ base, query }: { base: string; query: string }) {
  const href = (format: string) => `${base}?${query ? `${query}&` : ""}format=${format}`;
  return (
    <div className="flex flex-wrap gap-2">
      <a href={href("xlsx")} className={buttonClasses("secondary", "sm")} download>
        <FileSpreadsheet aria-hidden className="size-4" /> Export Excel
      </a>
      <a href={href("pdf")} className={buttonClasses("secondary", "sm")} download>
        <FileText aria-hidden className="size-4" /> Export PDF
      </a>
    </div>
  );
}
