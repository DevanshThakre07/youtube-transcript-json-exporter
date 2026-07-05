"use client";

import { useState } from "react";
import {
  getDownloadFilename,
  type TranscriptExport,
} from "@/lib/youtube";

export default function SingleVideoExporter() {
  const [url, setUrl] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<TranscriptExport | null>(null);

  async function handleGenerate(event: React.FormEvent) {
    event.preventDefault();
    setLoading(true);
    setError(null);
    setResult(null);

    try {
      const response = await fetch("/api/transcript", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ url }),
      });

      const data = await response.json();

      if (!response.ok) {
        setError(data.error ?? "Failed to generate transcript JSON.");
        return;
      }

      setResult(data as TranscriptExport);
    } catch {
      setError("Network error. Check your connection and try again.");
    } finally {
      setLoading(false);
    }
  }

  function handleDownload() {
    if (!result) return;

    const json = JSON.stringify(result, null, 2);
    const blob = new Blob([json], { type: "application/json" });
    const objectUrl = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = objectUrl;
    anchor.download = getDownloadFilename(result.title);
    anchor.click();
    URL.revokeObjectURL(objectUrl);
  }

  return (
    <>
      <header className="space-y-2">
        <p className="text-sm font-medium uppercase tracking-wide text-red-600">
          YouTube
        </p>
        <h1 className="text-3xl font-semibold tracking-tight text-zinc-900">
          Transcript to JSON Exporter
        </h1>
        <p className="text-base leading-relaxed text-zinc-600">
          Paste a YouTube URL to extract the title, transcript language, and
          paragraph-grouped captions as downloadable JSON.
        </p>
      </header>

      <form onSubmit={handleGenerate} className="space-y-4">
        <div className="space-y-2">
          <label
            htmlFor="youtube-url"
            className="block text-sm font-medium text-zinc-700"
          >
            YouTube video URL
          </label>
          <input
            id="youtube-url"
            type="url"
            value={url}
            onChange={(event) => setUrl(event.target.value)}
            placeholder="https://www.youtube.com/watch?v=dQw4w9WgXcQ"
            className="w-full rounded-lg border border-zinc-300 bg-white px-4 py-3 text-zinc-900 outline-none transition focus:border-red-500 focus:ring-2 focus:ring-red-100"
            required
          />
        </div>

        <button
          type="submit"
          disabled={loading || !url.trim()}
          className="inline-flex items-center justify-center rounded-lg bg-red-600 px-5 py-3 text-sm font-medium text-white transition hover:bg-red-700 disabled:cursor-not-allowed disabled:bg-zinc-300"
        >
          {loading ? "Generating..." : "Generate JSON"}
        </button>
      </form>

      {error && (
        <div
          role="alert"
          className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800"
        >
          {error}
        </div>
      )}

      {result && (
        <section className="space-y-4">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="text-lg font-semibold text-zinc-900">Preview</h2>
              <p className="text-sm text-zinc-600">
                {result.title} · {result.language} · {result.content.length}{" "}
                paragraphs
              </p>
            </div>
            <button
              type="button"
              onClick={handleDownload}
              className="inline-flex items-center justify-center rounded-lg border border-zinc-300 bg-white px-4 py-2 text-sm font-medium text-zinc-900 transition hover:bg-zinc-50"
            >
              Download JSON
            </button>
          </div>

          <pre className="max-h-[420px] overflow-auto rounded-lg border border-zinc-200 bg-zinc-50 p-4 text-xs leading-relaxed text-zinc-800">
            {JSON.stringify(result, null, 2)}
          </pre>
        </section>
      )}
    </>
  );
}
