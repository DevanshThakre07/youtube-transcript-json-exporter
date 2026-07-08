"use client";

import { useRef, useState } from "react";
import type { StartupExtraction } from "@/lib/startup-extraction";
import type { TranscriptExport } from "@/lib/youtube";

type SelectionMode = "single" | "folder";

interface ProcessedResult {
  filename: string;
  outputFile: string;
  extraction: StartupExtraction;
}

interface BatchProgress {
  total: number;
  completed: number;
  currentFile: string;
  failed: number;
}

async function readFileAsJson(file: File): Promise<TranscriptExport> {
  const text = await file.text();
  return JSON.parse(text) as TranscriptExport;
}

async function processTranscript(
  transcript: TranscriptExport,
): Promise<{ outputFile: string; extraction: StartupExtraction }> {
  const response = await fetch("/api/extraction/process", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ transcript }),
  });

  const data = await response.json();

  if (!response.ok) {
    throw new Error(data.error ?? "Extraction failed.");
  }

  return data as { outputFile: string; extraction: StartupExtraction };
}

function downloadJson(content: StartupExtraction, filename: string) {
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

export default function ExtractionExporter() {
  const [mode, setMode] = useState<SelectionMode>("single");
  const [selectedFiles, setSelectedFiles] = useState<File[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const [singleResult, setSingleResult] = useState<ProcessedResult | null>(null);
  const [batchResults, setBatchResults] = useState<ProcessedResult[]>([]);
  const [progress, setProgress] = useState<BatchProgress | null>(null);

  const singleInputRef = useRef<HTMLInputElement>(null);
  const folderInputRef = useRef<HTMLInputElement>(null);

  function handleModeChange(newMode: SelectionMode) {
    setMode(newMode);
    setSelectedFiles([]);
    setSingleResult(null);
    setBatchResults([]);
    setError(null);
    setInfo(null);
    setProgress(null);
  }

  function handleSingleFileChange(event: React.ChangeEvent<HTMLInputElement>) {
    const files = event.target.files;
    if (!files || files.length === 0) return;

    const file = files[0];
    if (!file.name.endsWith(".json")) {
      setError("Please select a .json file.");
      return;
    }

    setSelectedFiles([file]);
    setSingleResult(null);
    setError(null);
    setInfo(null);
  }

  function handleFolderChange(event: React.ChangeEvent<HTMLInputElement>) {
    const files = event.target.files;
    if (!files || files.length === 0) return;

    const jsonFiles = Array.from(files).filter((f) => f.name.endsWith(".json"));

    if (jsonFiles.length === 0) {
      setError("No JSON files found in the selected folder.");
      return;
    }

    setSelectedFiles(jsonFiles);
    setBatchResults([]);
    setError(null);
    setInfo(null);
  }

  async function handleStartProcessing() {
    if (selectedFiles.length === 0) {
      setError(
        mode === "single"
          ? "Please select a JSON file first."
          : "Please select a folder first.",
      );
      return;
    }

    setLoading(true);
    setError(null);
    setInfo(null);
    setSingleResult(null);
    setBatchResults([]);
    setProgress(null);

    if (mode === "single") {
      try {
        const transcript = await readFileAsJson(selectedFiles[0]);
        const result = await processTranscript(transcript);

        setSingleResult({
          filename: selectedFiles[0].name,
          outputFile: result.outputFile,
          extraction: result.extraction,
        });
        setInfo(`Saved to specific-info/${result.outputFile}`);
      } catch (err) {
        setError(
          err instanceof Error ? err.message : "Processing failed.",
        );
      } finally {
        setLoading(false);
      }
    } else {
      const results: ProcessedResult[] = [];
      let failed = 0;

      setProgress({
        total: selectedFiles.length,
        completed: 0,
        currentFile: "",
        failed: 0,
      });

      for (const [index, file] of selectedFiles.entries()) {
        setProgress({
          total: selectedFiles.length,
          completed: index,
          currentFile: file.name,
          failed,
        });

        try {
          const transcript = await readFileAsJson(file);
          const result = await processTranscript(transcript);

          results.push({
            filename: file.name,
            outputFile: result.outputFile,
            extraction: result.extraction,
          });
        } catch {
          failed++;
        }
      }

      setBatchResults(results);
      setProgress({
        total: selectedFiles.length,
        completed: selectedFiles.length,
        currentFile: "",
        failed,
      });
      setInfo(
        `Done. ${results.length} files saved to specific-info/. ${failed > 0 ? `${failed} failed.` : ""}`,
      );
      setLoading(false);
    }
  }

  const progressPercent =
    progress && progress.total > 0
      ? Math.round((progress.completed / progress.total) * 100)
      : 0;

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
          Select a single JSON transcript file to test, or select an entire
          folder to process all files at once.
        </p>
      </header>

      {/* Mode toggle */}
      <div className="flex rounded-lg border border-zinc-200 bg-zinc-50 p-1 w-fit gap-1">
        <button
          type="button"
          onClick={() => handleModeChange("single")}
          className={`rounded-md px-4 py-2 text-sm font-medium transition ${
            mode === "single"
              ? "bg-white text-zinc-900 shadow-sm"
              : "text-zinc-500 hover:text-zinc-700"
          }`}
        >
          Single File
        </button>
        <button
          type="button"
          onClick={() => handleModeChange("folder")}
          className={`rounded-md px-4 py-2 text-sm font-medium transition ${
            mode === "folder"
              ? "bg-white text-zinc-900 shadow-sm"
              : "text-zinc-500 hover:text-zinc-700"
          }`}
        >
          Folder
        </button>
      </div>

      {/* File pickers */}
      {mode === "single" ? (
        <div className="space-y-2">
          <label className="block text-sm font-medium text-zinc-700">
            Select a transcript JSON file
          </label>
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => singleInputRef.current?.click()}
              className="inline-flex items-center rounded-lg border border-zinc-300 bg-white px-4 py-2 text-sm font-medium text-zinc-700 transition hover:bg-zinc-50"
            >
              Choose File
            </button>
            <span className="text-sm text-zinc-500">
              {selectedFiles[0]?.name ?? "No file selected"}
            </span>
          </div>
          <input
            ref={singleInputRef}
            type="file"
            accept=".json"
            onChange={handleSingleFileChange}
            className="hidden"
          />
        </div>
      ) : (
        <div className="space-y-2">
          <label className="block text-sm font-medium text-zinc-700">
            Select a folder containing JSON files
          </label>
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => folderInputRef.current?.click()}
              className="inline-flex items-center rounded-lg border border-zinc-300 bg-white px-4 py-2 text-sm font-medium text-zinc-700 transition hover:bg-zinc-50"
            >
              Choose Folder
            </button>
            <span className="text-sm text-zinc-500">
              {selectedFiles.length > 0
                ? `${selectedFiles.length} JSON file${selectedFiles.length > 1 ? "s" : ""} selected`
                : "No folder selected"}
            </span>
          </div>
          <input
            ref={folderInputRef}
            type="file"
            /* @ts-expect-error webkitdirectory is not in types */
            webkitdirectory="true"
            multiple
            onChange={handleFolderChange}
            className="hidden"
          />
        </div>
      )}

      {/* Action buttons */}
      <div className="flex flex-col gap-3 sm:flex-row">
        <button
          type="button"
          onClick={handleStartProcessing}
          disabled={loading || selectedFiles.length === 0}
          className="inline-flex items-center justify-center rounded-lg bg-red-600 px-5 py-3 text-sm font-medium text-white transition hover:bg-red-700 disabled:cursor-not-allowed disabled:bg-zinc-300"
        >
          {loading ? "Processing..." : "Start Processing"}
        </button>

        {mode === "single" && singleResult && (
          <button
            type="button"
            onClick={() =>
              downloadJson(singleResult.extraction, singleResult.outputFile)
            }
            className="inline-flex items-center justify-center rounded-lg border border-zinc-300 bg-white px-5 py-3 text-sm font-medium text-zinc-900 transition hover:bg-zinc-50"
          >
            Download
          </button>
        )}
      </div>

      {/* Batch progress */}
      {mode === "folder" && progress && (
        <section className="space-y-3 rounded-lg border border-zinc-200 bg-white p-4">
          <div className="flex items-center justify-between text-sm text-zinc-700">
            <span>
              {progress.completed < progress.total
                ? `Processing ${progress.completed + 1} of ${progress.total}`
                : `Completed ${progress.total} files`}
            </span>
            <span>{progressPercent}%</span>
          </div>

          <div className="h-2 overflow-hidden rounded-full bg-zinc-100">
            <div
              className="h-full rounded-full bg-red-600 transition-all duration-300"
              style={{ width: `${progressPercent}%` }}
            />
          </div>

          {progress.currentFile && (
            <p className="truncate text-sm text-zinc-500">
              {progress.currentFile}
            </p>
          )}

          <div className="grid grid-cols-3 gap-3 text-center text-sm">
            <div className="rounded-md bg-zinc-50 px-3 py-2">
              <p className="font-medium text-zinc-900">{progress.total}</p>
              <p className="text-zinc-500">Total</p>
            </div>
            <div className="rounded-md bg-zinc-50 px-3 py-2">
              <p className="font-medium text-zinc-900">{batchResults.length}</p>
              <p className="text-zinc-500">Saved</p>
            </div>
            <div className="rounded-md bg-zinc-50 px-3 py-2">
              <p className="font-medium text-zinc-900">{progress.failed}</p>
              <p className="text-zinc-500">Failed</p>
            </div>
          </div>
        </section>
      )}

      {/* Errors and info */}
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

      {/* Single file preview */}
      {mode === "single" && singleResult && (
        <section className="space-y-3">
          <div>
            <h2 className="text-lg font-semibold text-zinc-900">Preview</h2>
            <p className="text-sm text-zinc-500">
              {singleResult.extraction.title}
            </p>
          </div>
          <pre className="max-h-[420px] overflow-auto rounded-lg border border-zinc-200 bg-zinc-50 p-4 text-xs leading-relaxed text-zinc-800">
            {JSON.stringify(singleResult.extraction, null, 2)}
          </pre>
        </section>
      )}

      {/* Batch completed list */}
      {mode === "folder" && batchResults.length > 0 && progress?.completed === progress?.total && (
        <section className="space-y-3">
          <h2 className="text-lg font-semibold text-zinc-900">
            Saved files ({batchResults.length})
          </h2>
          <ul className="divide-y divide-zinc-100 rounded-lg border border-zinc-200 bg-white text-sm">
            {batchResults.map((r) => (
              <li
                key={r.outputFile}
                className="flex items-center justify-between gap-3 px-4 py-2"
              >
                <span className="truncate text-zinc-700">{r.extraction.title}</span>
                <button
                  type="button"
                  onClick={() => downloadJson(r.extraction, r.outputFile)}
                  className="shrink-0 text-xs text-red-600 hover:underline"
                >
                  Download
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}
    </>
  );
}
