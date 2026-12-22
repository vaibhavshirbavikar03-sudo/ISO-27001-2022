"use client";

import { useRouter } from "next/navigation";
import { useId, useRef, useState } from "react";
import { finalizeUpload, prepareUpload } from "@/actions/content";
import { Alert, Button } from "@/components/ui";
import { ACCEPT_ATTRIBUTE, checkFileMeta } from "@/lib/content/files";
import { createBrowserSupabase } from "@/lib/supabase/client";

type Status = { tone: "info" | "success" | "danger"; text: string } | null;

/**
 * Upload flow: (1) the server authorizes and validates the file and returns a
 * single-use signed upload token for a random private path, (2) the browser
 * sends the bytes directly to storage, (3) the server inspects the stored
 * object (size, type, file signature) before attaching it to the lesson.
 */
export function FileUploader({ moduleId, lessonId }: { moduleId: string; lessonId: string }) {
  const router = useRouter();
  const inputId = useId();
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState<Status>(null);

  async function upload() {
    const file = input.current?.files?.[0];
    if (!file) {
      setStatus({ tone: "danger", text: "Choose a file first." });
      return;
    }
    const local = checkFileMeta(file.name, file.size);
    if (!local.ok) {
      setStatus({ tone: "danger", text: local.error });
      return;
    }
    setBusy(true);
    try {
      setStatus({ tone: "info", text: "Preparing upload…" });
      const ticket = await prepareUpload({ moduleId, lessonId, fileName: file.name, size: file.size });
      if (!ticket.ok) {
        setStatus({ tone: "danger", text: ticket.error });
        return;
      }
      setStatus({ tone: "info", text: `Uploading ${file.name}…` });
      const { error } = await createBrowserSupabase()
        .storage.from("training-content")
        .uploadToSignedUrl(ticket.path, ticket.token, file, { contentType: local.rule.mime });
      if (error) {
        setStatus({ tone: "danger", text: "The upload failed. Check the file and try again." });
        return;
      }
      setStatus({ tone: "info", text: "Checking the file…" });
      const result = await finalizeUpload({ moduleId, lessonId, path: ticket.path, fileName: file.name });
      setStatus({ tone: result.status === "success" ? "success" : "danger", text: result.message ?? "" });
      if (result.status === "success") {
        if (input.current) input.current.value = "";
        router.refresh();
      }
    } catch {
      setStatus({ tone: "danger", text: "The upload failed. Please try again." });
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-3">
      {status && <Alert tone={status.tone}>{status.text}</Alert>}
      <div>
        <label htmlFor={inputId} className="block text-sm font-medium text-slate-700">
          Upload a file
        </label>
        <input
          id={inputId}
          ref={input}
          type="file"
          accept={ACCEPT_ATTRIBUTE}
          disabled={busy}
          aria-describedby={`${inputId}-hint`}
          className="mt-1.5 block w-full text-sm text-slate-700 file:mr-3 file:rounded-md file:border file:border-border file:bg-white file:px-3 file:py-1.5 file:text-sm file:font-medium hover:file:bg-slate-50"
        />
        <p id={`${inputId}-hint`} className="mt-1 text-xs text-muted">
          PDF and Word up to 25 MB, PowerPoint (.pptx) up to 50 MB, MP4/WebM video up to 200 MB, PNG/JPEG/WebP images up to 5 MB.
          Upload only material your organization is allowed to use.
        </p>
      </div>
      <Button onClick={upload} loading={busy} variant="secondary">
        {busy ? "Uploading…" : "Upload"}
      </Button>
    </div>
  );
}
