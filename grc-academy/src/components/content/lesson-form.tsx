"use client";

import { ArrowDown, ArrowUp, Trash2 } from "lucide-react";
import { useActionState, useState } from "react";
import { saveLesson } from "@/actions/content";
import { TextField } from "@/components/forms/field";
import { FormMessage } from "@/components/forms/form-message";
import { SubmitButton } from "@/components/forms/submit-button";
import { Button, FormField, Input, Select, Textarea } from "@/components/ui";
import { initialActionState } from "@/lib/action-state";
import { ASSET_KIND_LABELS } from "@/lib/content/files";
import { BLOCK_LABELS, BLOCK_TYPES, type BlockType, type LessonBlock } from "@/lib/validation/content";
import type { LessonAsset } from "./lesson-content";

/** Editor-side block: lists are edited as one item per line. */
type DraftBlock = { key: number; type: BlockType; text: string; title: string; lines: string; assetId: string; caption: string };

let nextKey = 1;
function toDraft(b: LessonBlock): DraftBlock {
  const base = { key: nextKey++, type: b.type, text: "", title: "", lines: "", assetId: "", caption: "" };
  switch (b.type) {
    case "heading":
    case "paragraph":
    case "note":
      return { ...base, text: b.text };
    case "example":
    case "scenario":
      return { ...base, text: b.text, title: b.title ?? "" };
    case "list":
    case "takeaways":
      return { ...base, lines: b.items.join("\n") };
    case "asset":
      return { ...base, assetId: b.assetId, caption: b.caption ?? "" };
  }
}

function fromDraft(d: DraftBlock): Record<string, unknown> {
  switch (d.type) {
    case "heading":
    case "paragraph":
    case "note":
      return { type: d.type, text: d.text };
    case "example":
    case "scenario":
      return { type: d.type, text: d.text, ...(d.title.trim() ? { title: d.title } : {}) };
    case "list":
    case "takeaways":
      return {
        type: d.type,
        items: d.lines
          .split(/\r?\n/)
          .map((l) => l.trim())
          .filter(Boolean),
      };
    case "asset":
      return { type: "asset", assetId: d.assetId, ...(d.caption.trim() ? { caption: d.caption } : {}) };
  }
}

const HINTS: Partial<Record<BlockType, string>> = {
  example: "A concrete, everyday example of the practice.",
  scenario: "A short realistic situation the learner might face.",
  takeaways: "One takeaway per line.",
  list: "One item per line.",
  paragraph: "Leave a blank line between paragraphs.",
};

export function LessonForm({
  moduleId,
  lesson,
  assets,
}: {
  moduleId: string;
  lesson: { id: string; title: string; min_seconds: number; blocks: LessonBlock[] };
  assets: LessonAsset[];
}) {
  const [state, action] = useActionState(saveLesson, initialActionState);
  const [blocks, setBlocks] = useState<DraftBlock[]>(() => lesson.blocks.map(toDraft));
  const [newType, setNewType] = useState<BlockType>("paragraph");

  const update = (key: number, patch: Partial<DraftBlock>) => setBlocks((bs) => bs.map((b) => (b.key === key ? { ...b, ...patch } : b)));
  const move = (i: number, d: -1 | 1) =>
    setBlocks((bs) => {
      const j = i + d;
      if (j < 0 || j >= bs.length) return bs;
      const copy = [...bs];
      [copy[i], copy[j]] = [copy[j], copy[i]];
      return copy;
    });
  const add = () => setBlocks((bs) => [...bs, { key: nextKey++, type: newType, text: "", title: "", lines: "", assetId: assets[0]?.id ?? "", caption: "" }]);

  return (
    <form action={action} noValidate className="space-y-5">
      <FormMessage state={state} />
      <input type="hidden" name="moduleId" value={moduleId} />
      <input type="hidden" name="lessonId" value={lesson.id} />
      <input type="hidden" name="body" value={JSON.stringify(blocks.map(fromDraft))} />
      <div className="grid gap-4 sm:grid-cols-[minmax(0,1fr)_200px]">
        <TextField name="title" label="Lesson title" state={state} defaultValue={lesson.title} />
        <TextField
          name="minSeconds"
          type="number"
          label="Minimum time (seconds)"
          hint="Learners cannot complete the lesson sooner."
          state={state}
          defaultValue={String(lesson.min_seconds)}
        />
      </div>

      <fieldset className="space-y-3">
        <legend className="mb-2 text-sm font-semibold text-ink">Content blocks</legend>
        {blocks.length === 0 && <p className="text-sm text-muted">No content yet. Add a block below.</p>}
        {blocks.map((b, i) => {
          const id = `block-${b.key}`;
          return (
            <div key={b.key} className="space-y-3 rounded-md border border-border bg-slate-50/50 p-3" role="group" aria-label={`Block ${i + 1}: ${BLOCK_LABELS[b.type]}`}>
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-semibold uppercase tracking-wide text-muted">
                  {i + 1}. {BLOCK_LABELS[b.type]}
                </p>
                <div className="flex gap-1">
                  <Button size="sm" variant="ghost" onClick={() => move(i, -1)} disabled={i === 0} aria-label={`Move block ${i + 1} up`}>
                    <ArrowUp aria-hidden className="size-4" />
                  </Button>
                  <Button size="sm" variant="ghost" onClick={() => move(i, 1)} disabled={i === blocks.length - 1} aria-label={`Move block ${i + 1} down`}>
                    <ArrowDown aria-hidden className="size-4" />
                  </Button>
                  <Button size="sm" variant="ghost" onClick={() => setBlocks((bs) => bs.filter((x) => x.key !== b.key))} aria-label={`Remove block ${i + 1}`}>
                    <Trash2 aria-hidden className="size-4" />
                  </Button>
                </div>
              </div>
              {(b.type === "example" || b.type === "scenario") && (
                <FormField id={`${id}-title`} label="Title (optional)">
                  <Input id={`${id}-title`} value={b.title} onChange={(e) => update(b.key, { title: e.target.value })} />
                </FormField>
              )}
              {(b.type === "heading" || b.type === "note") && (
                <FormField id={`${id}-text`} label={b.type === "heading" ? "Heading text" : "Note text"}>
                  {b.type === "heading" ? (
                    <Input id={`${id}-text`} value={b.text} onChange={(e) => update(b.key, { text: e.target.value })} />
                  ) : (
                    <Textarea id={`${id}-text`} rows={2} value={b.text} onChange={(e) => update(b.key, { text: e.target.value })} />
                  )}
                </FormField>
              )}
              {(b.type === "paragraph" || b.type === "example" || b.type === "scenario") && (
                <FormField id={`${id}-text`} label="Text" hint={HINTS[b.type]}>
                  <Textarea id={`${id}-text`} rows={b.type === "paragraph" ? 5 : 4} value={b.text} onChange={(e) => update(b.key, { text: e.target.value })} />
                </FormField>
              )}
              {(b.type === "list" || b.type === "takeaways") && (
                <FormField id={`${id}-lines`} label="Items" hint={HINTS[b.type]}>
                  <Textarea id={`${id}-lines`} rows={4} value={b.lines} onChange={(e) => update(b.key, { lines: e.target.value })} />
                </FormField>
              )}
              {b.type === "asset" &&
                (assets.length === 0 ? (
                  <p className="text-sm text-amber-800">Upload a file to this lesson first, then choose it here.</p>
                ) : (
                  <div className="grid gap-3 sm:grid-cols-2">
                    <FormField id={`${id}-asset`} label="File">
                      <Select id={`${id}-asset`} value={b.assetId} onChange={(e) => update(b.key, { assetId: e.target.value })}>
                        <option value="" disabled>
                          Select a file…
                        </option>
                        {assets.map((a) => (
                          <option key={a.id} value={a.id}>
                            {a.file_name} ({ASSET_KIND_LABELS[a.kind]})
                          </option>
                        ))}
                      </Select>
                    </FormField>
                    <FormField id={`${id}-caption`} label="Caption / description" hint="Used as alternative text for images.">
                      <Input id={`${id}-caption`} value={b.caption} onChange={(e) => update(b.key, { caption: e.target.value })} />
                    </FormField>
                  </div>
                ))}
            </div>
          );
        })}
        <div className="flex flex-wrap items-end gap-2">
          <FormField id="new-block-type" label="Add a block">
            <Select id="new-block-type" value={newType} onChange={(e) => setNewType(e.target.value as BlockType)}>
              {BLOCK_TYPES.map((t) => (
                <option key={t} value={t}>
                  {BLOCK_LABELS[t]}
                </option>
              ))}
            </Select>
          </FormField>
          <Button variant="secondary" onClick={add}>
            Add block
          </Button>
        </div>
      </fieldset>

      <SubmitButton pendingText="Saving…">Save lesson</SubmitButton>
    </form>
  );
}
