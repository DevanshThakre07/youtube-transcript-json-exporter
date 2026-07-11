"use client";

import { useRef, useState } from "react";
import type { BookExport } from "@/lib/book-extraction";

interface ProcessedResult {
  outputFile: string;
  book: BookExport;
  downloadUrl: string;
}

type ProcessingPhase = "idle" | "uploading" | "processing" | "complete";

interface ProgressState {
  phase: ProcessingPhase;
  uploadPercent: number;
}

function processBookPdf(
  file: File,
  onProgress: (uploadPercent: number) => void,
): Promise<ProcessedResult> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    const formData = new FormData();
    formData.append("file", file);

    xhr.upload.addEventListener("progress", (event) => {
      if (event.lengthComputable) {
        onProgress(Math.round((event.loaded / event.total) * 100));
      }
    });

    xhr.addEventListener("load", () => {
      try {
        const data = JSON.parse(xhr.responseText) as ProcessedResult & {
          error?: string;
        };

        if (xhr.status >= 200 && xhr.status < 300) {
          resolve(data);
        } else {
          reject(new Error(data.error ?? "Book processing failed."));
        }
      } catch {
        reject(new Error("Invalid response from server."));
      }
    });

    xhr.addEventListener("error", () => {
      reject(new Error("Network error. Check your connection and try again."));
    });

    xhr.open("POST", "/api/book/process");
    xhr.send(formData);
  });
}

function downloadFromUrl(url: string, filename: string) {
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  anchor.click();
}

function downloadJson(content: BookExport, filename: string) {
  const blob = new Blob([JSON.stringify(content, null, 2)], {
    type: "application/json",
  });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  anchor.click();
  URL.revokeObjectURL(url);
}

export default function BookExporter() {
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const [result, setResult] = useState<ProcessedResult | null>(null);
  const [progress, setProgress] = useState<ProgressState>({
    phase: "idle",
    uploadPercent: 0,
  });

  const fileInputRef = useRef<HTMLInputElement>(null);

  function handleFileChange(event: React.ChangeEvent<HTMLInputElement>) {
    const files = event.target.files;
    if (!files || files.length === 0) return;

    const file = files[0];

    if (
      file.type !== "application/pdf" &&
      !file.name.toLowerCase().endsWith(".pdf")
    ) {
      setError("Please select a PDF file.");
      return;
    }

    setSelectedFile(file);
    setResult(null);
    setError(null);
    setInfo(null);
    setProgress({ phase: "idle", uploadPercent: 0 });
  }

  async function handleStartProcessing() {
    if (!selectedFile) {
      setError("Please select a PDF file first.");
      return;
    }

    setLoading(true);
    setError(null);
    setInfo(null);
    setResult(null);
    setProgress({ phase: "uploading", uploadPercent: 0 });

    try {
      const processed = await processBookPdf(selectedFile, (uploadPercent) => {
        setProgress({ phase: "uploading", uploadPercent });
      });

      setProgress({ phase: "processing", uploadPercent: 100 });

      setResult(processed);
      setProgress({ phase: "complete", uploadPercent: 100 });
      setInfo(
        `Processed "${processed.book.title}" — ${processed.book.chapters.length} chapter${processed.book.chapters.length !== 1 ? "s" : ""} extracted.`,
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : "Processing failed.");
      setProgress({ phase: "idle", uploadPercent: 0 });
    } finally {
      setLoading(false);
    }
  }

  const progressPercent =
    progress.phase === "uploading"
      ? Math.round(progress.uploadPercent * 0.3)
      : progress.phase === "processing"
        ? 85
        : progress.phase === "complete"
          ? 100
          : 0;

  const progressLabel =
    progress.phase === "uploading"
      ? `Uploading PDF… ${progress.uploadPercent}%`
      : progress.phase === "processing"
        ? "Processing PDF and generating structure…"
        : progress.phase === "complete"
          ? "Complete"
          : null;

  return (
    <>
      <header className="space-y-2">
        <p className="text-sm font-medium uppercase tracking-wide text-red-600">
          Book Export
        </p>
        <h1 className="text-3xl font-semibold tracking-tight text-zinc-900">
          Book to JSON
        </h1>
        <p className="text-base leading-relaxed text-zinc-600">
          Upload a book PDF to extract chapters, summaries, sections, page
          ranges, and quotes into a structured JSON file.
        </p>
      </header>

      <div className="space-y-2">
        <label className="block text-sm font-medium text-zinc-700">
          Select a book PDF
        </label>
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center rounded-lg border border-zinc-300 bg-white px-4 py-2 text-sm font-medium text-zinc-700 transition hover:bg-zinc-50"
          >
            Choose PDF
          </button>
          <span className="text-sm text-zinc-500">
            {selectedFile?.name ?? "No file selected"}
          </span>
        </div>
        <input
          ref={fileInputRef}
          type="file"
          accept=".pdf,application/pdf"
          onChange={handleFileChange}
          className="hidden"
        />
      </div>

      <div className="flex flex-col gap-3 sm:flex-row">
        <button
          type="button"
          onClick={handleStartProcessing}
          disabled={loading || !selectedFile}
          className="inline-flex items-center justify-center rounded-lg bg-red-600 px-5 py-3 text-sm font-medium text-white transition hover:bg-red-700 disabled:cursor-not-allowed disabled:bg-zinc-300"
        >
          {loading ? "Processing…" : "Process PDF"}
        </button>

        {result && (
          <button
            type="button"
            onClick={() =>
              downloadFromUrl(result.downloadUrl, result.outputFile)
            }
            className="inline-flex items-center justify-center rounded-lg border border-zinc-300 bg-white px-5 py-3 text-sm font-medium text-zinc-900 transition hover:bg-zinc-50"
          >
            Download JSON
          </button>
        )}
      </div>

      {loading && progressLabel && (
        <section className="space-y-3 rounded-lg border border-zinc-200 bg-white p-4">
          <div className="flex items-center justify-between text-sm text-zinc-700">
            <span>{progressLabel}</span>
            <span>{progressPercent}%</span>
          </div>

          <div className="h-2 overflow-hidden rounded-full bg-zinc-100">
            <div
              className="h-full rounded-full bg-red-600 transition-all duration-300"
              style={{ width: `${progressPercent}%` }}
            />
          </div>

          {selectedFile && (
            <p className="truncate text-sm text-zinc-500">{selectedFile.name}</p>
          )}
        </section>
      )}

      {error && (
        <div
          role="alert"
          className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800"
        >
          {error}
        </div>
      )}

      {info && (
        <div
          role="status"
          className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800"
        >
          {info}
        </div>
      )}

      {result && (
        <section className="space-y-3">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h2 className="text-lg font-semibold text-zinc-900">Preview</h2>
              <p className="text-sm text-zinc-500">
                {result.book.title} by {result.book.author}
              </p>
            </div>
            <button
              type="button"
              onClick={() => downloadJson(result.book, result.outputFile)}
              className="shrink-0 text-sm text-red-600 hover:underline"
            >
              Download
            </button>
          </div>
          <pre className="max-h-[420px] overflow-auto rounded-lg border border-zinc-200 bg-zinc-50 p-4 text-xs leading-relaxed text-zinc-800">
            {JSON.stringify(result.book, null, 2)}
          </pre>
        </section>
      )}
    </>
  );
}
