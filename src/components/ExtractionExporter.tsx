"use client";

import { useEffect, useState } from "react";
import type { StartupExtraction } from "@/lib/startup-extraction";

interface ExtractionResult {
  sourceFile: string;
  outputFile: string;
  extraction: StartupExtraction;
}

interface ExtractionFilesResponse {
  sourceFiles: string[];
  extractedFiles: string[];
  sourceCount: number;
  extractedCount: number;
}

export default function ExtractionExporter() {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const [fileInfo, setFileInfo] = useState<ExtractionFilesResponse | null>(null);
  const [result, setResult] = useState<ExtractionResult | null>(null);

  useEffect(() => {
    async function loadFiles() {
      try {
        const response = await fetch("/api/extraction/files");
        const data = await response.json();

        if (response.ok) {
          setFileInfo(data as ExtractionFilesResponse);
        }
      } catch {
        // Ignore initial load errors in the UI.
      }
    }

    loadFiles();
  }, []);

  async function handleStartProcessing() {
    setLoading(true);
    setError(null);
    setInfo(null);
    setResult(null);

    try {
      const response = await fetch("/api/extraction/process", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ limit: 1 }),
      });

      const data = await response.json();

      if (!response.ok) {
        setError(data.error ?? "Failed to process extraction.");
        return;
      }

      const firstResult = data.results?.[0] as ExtractionResult | undefined;

      if (!firstResult) {
        setError("No extraction result was returned.");
        return;
      }

      setResult(firstResult);
      setInfo(
        `Processed 1 test file (${firstResult.sourceFile}). Saved to specific-info/${firstResult.outputFile}.`,
      );

      const filesResponse = await fetch("/api/extraction/files");
      const filesData = await filesResponse.json();
      if (filesResponse.ok) {
        setFileInfo(filesData as ExtractionFilesResponse);
      }
    } catch {
      setError("Network error. Check your connection and try again.");
    } finally {
      setLoading(false);
    }
  }

  function handleDownload() {
    if (!result?.outputFile) return;

    const anchor = document.createElement("a");
    anchor.href = `/api/extraction/download?file=${encodeURIComponent(result.outputFile)}`;
    anchor.download = result.outputFile;
    anchor.click();
  }

  return (
    <>
      <header className="space-y-2">
        <p className="text-sm font-medium uppercase tracking-wide text-red-600">
          Startup Insights
        </p>
        <h1 className="text-3xl font-semibold tracking-tight text-zinc-900">
          Extraction
        </h1>
        <p className="text-base leading-relaxed text-zinc-600">
          Process Starter Story transcript JSON files and extract structured
          startup insights for your dashboard.
        </p>
      </header>

      <section className="rounded-lg border border-zinc-200 bg-white p-4 text-sm text-zinc-600">
        <p>
          Source folder:{" "}
          <span className="font-medium text-zinc-900">
            all-transcripts/Starter-Storys
          </span>
        </p>
        <p>
          Output folder:{" "}
          <span className="font-medium text-zinc-900">specific-info</span>
        </p>
        <p className="mt-2">
          Test mode: processes{" "}
          <span className="font-medium text-zinc-900">1 file</span> per run.
        </p>
        {fileInfo && (
          <p className="mt-2">
            Available source files: {fileInfo.sourceCount} · Extracted files:{" "}
            {fileInfo.extractedCount}
          </p>
        )}
      </section>

      <div className="flex flex-col gap-3 sm:flex-row">
        <button
          type="button"
          onClick={handleStartProcessing}
          disabled={loading}
          className="inline-flex items-center justify-center rounded-lg bg-red-600 px-5 py-3 text-sm font-medium text-white transition hover:bg-red-700 disabled:cursor-not-allowed disabled:bg-zinc-300"
        >
          {loading ? "Processing..." : "Start Processing"}
        </button>

        <button
          type="button"
          onClick={handleDownload}
          disabled={!result}
          className="inline-flex items-center justify-center rounded-lg border border-zinc-300 bg-white px-5 py-3 text-sm font-medium text-zinc-900 transition hover:bg-zinc-50 disabled:cursor-not-allowed disabled:opacity-50"
        >
          Download
        </button>
      </div>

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
        <section className="space-y-4">
          <div>
            <h2 className="text-lg font-semibold text-zinc-900">Preview</h2>
            <p className="text-sm text-zinc-600">
              {result.extraction.title} · {result.outputFile}
            </p>
          </div>

          <pre className="max-h-[420px] overflow-auto rounded-lg border border-zinc-200 bg-zinc-50 p-4 text-xs leading-relaxed text-zinc-800">
            {JSON.stringify(result.extraction, null, 2)}
          </pre>
        </section>
      )}
    </>
  );
}
