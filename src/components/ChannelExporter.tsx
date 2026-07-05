"use client";

import { useState } from "react";
import type { TranscriptExport } from "@/lib/youtube";
import {
  downloadFilesAsZip,
  getFolderAccessErrorMessage,
  pickDirectory,
  saveFileToDirectory,
  supportsDirectoryPicker,
  type SavedFile,
} from "@/lib/folder-save";

interface ChannelVideo {
  videoId: string;
  title: string;
}

interface ChannelProgress {
  phase: "idle" | "listing" | "folder" | "processing" | "complete";
  totalVideos: number;
  processedVideos: number;
  savedCount: number;
  skippedCount: number;
  currentTitle: string;
}

const initialProgress: ChannelProgress = {
  phase: "idle",
  totalVideos: 0,
  processedVideos: 0,
  savedCount: 0,
  skippedCount: 0,
  currentTitle: "",
};

export default function ChannelExporter() {
  const [channelUrl, setChannelUrl] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const [progress, setProgress] = useState<ChannelProgress>(initialProgress);

  async function fetchTranscriptForVideo(
    video: ChannelVideo,
  ): Promise<TranscriptExport | null> {
    const response = await fetch("/api/transcript", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        url: `https://www.youtube.com/watch?v=${video.videoId}`,
        channelMode: true,
      }),
    });

    if (!response.ok) return null;

    const data = (await response.json()) as TranscriptExport;
    if (!data.content?.length) return null;

    return data;
  }

  async function handleDownloadAll(event: React.FormEvent) {
    event.preventDefault();
    setLoading(true);
    setError(null);
    setInfo(null);
    setProgress({
      ...initialProgress,
      phase: "listing",
    });

    try {
      const listResponse = await fetch("/api/channel/videos", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ url: channelUrl }),
      });

      const listData = await listResponse.json();

      if (!listResponse.ok) {
        setError(listData.error ?? "Failed to fetch channel videos.");
        setProgress(initialProgress);
        return;
      }

      const videos = listData.videos as ChannelVideo[];
      let savedCount = 0;
      let skippedCount = 0;
      const zipFiles: SavedFile[] = [];
      let directoryHandle: FileSystemDirectoryHandle | null = null;
      const usedNames = new Set<string>();
      let useZipFallback = !supportsDirectoryPicker();

      setProgress({
        phase: "folder",
        totalVideos: videos.length,
        processedVideos: 0,
        savedCount: 0,
        skippedCount: 0,
        currentTitle: "",
      });

      if (supportsDirectoryPicker()) {
        try {
          directoryHandle = await pickDirectory();
        } catch (folderError) {
          if (
            folderError instanceof DOMException &&
            folderError.name === "AbortError"
          ) {
            setError(getFolderAccessErrorMessage(folderError));
            setProgress(initialProgress);
            return;
          }

          if (
            folderError instanceof DOMException &&
            folderError.name === "NotAllowedError"
          ) {
            setError(getFolderAccessErrorMessage(folderError));
            setProgress(initialProgress);
            return;
          }

          useZipFallback = true;
          setInfo(
            `${getFolderAccessErrorMessage(folderError)} Downloading a ZIP file instead.`,
          );
        }
      } else {
        setInfo(
          "Your browser does not support folder selection. Downloading a ZIP file instead.",
        );
      }

      setProgress({
        phase: "processing",
        totalVideos: videos.length,
        processedVideos: 0,
        savedCount: 0,
        skippedCount: 0,
        currentTitle: "",
      });

      for (const [index, video] of videos.entries()) {
        setProgress((current) => ({
          ...current,
          currentTitle: video.title,
        }));

        const payload = await fetchTranscriptForVideo(video);

        if (!payload) {
          skippedCount++;
          setProgress((current) => ({
            ...current,
            processedVideos: index + 1,
            skippedCount,
          }));
          continue;
        }

        if (directoryHandle) {
          await saveFileToDirectory(directoryHandle, payload, usedNames);
        } else {
          zipFiles.push({ filename: "", payload });
        }

        savedCount++;
        setProgress((current) => ({
          ...current,
          processedVideos: index + 1,
          savedCount,
          skippedCount,
        }));
      }

      if (savedCount === 0) {
        setError(
          "No transcripts could be exported. All videos were skipped because they are unavailable or have no captions.",
        );
        setProgress(initialProgress);
        return;
      }

      if (useZipFallback) {
        const channelName =
          channelUrl.match(/@([^/?]+)/)?.[1] ??
          channelUrl.match(/channel\/([^/?]+)/)?.[1] ??
          "channel-transcripts";

        await downloadFilesAsZip(zipFiles, channelName);
      }

      setProgress({
        phase: "complete",
        totalVideos: videos.length,
        processedVideos: videos.length,
        savedCount,
        skippedCount,
        currentTitle: "",
      });
      setInfo(
        `Done. Found ${videos.length} videos, saved ${savedCount} JSON files, skipped ${skippedCount}.`,
      );
    } catch {
      setError("Network error. Check your connection and try again.");
      setProgress(initialProgress);
    } finally {
      setLoading(false);
    }
  }

  const progressPercent =
    progress.totalVideos > 0
      ? Math.round((progress.processedVideos / progress.totalVideos) * 100)
      : 0;

  return (
    <>
      <header className="space-y-2">
        <p className="text-sm font-medium uppercase tracking-wide text-red-600">
          YouTube Channel
        </p>
        <h1 className="text-3xl font-semibold tracking-tight text-zinc-900">
          Channel Transcript Exporter
        </h1>
        <p className="text-base leading-relaxed text-zinc-600">
          Paste a channel URL to export one JSON file per regular video into a
          folder you choose. Shorts, live streams, and playlists are skipped.
        </p>
      </header>

      <form onSubmit={handleDownloadAll} className="space-y-4">
        <div className="space-y-2">
          <label
            htmlFor="youtube-channel-url"
            className="block text-sm font-medium text-zinc-700"
          >
            YouTube channel URL
          </label>
          <input
            id="youtube-channel-url"
            type="url"
            value={channelUrl}
            onChange={(event) => setChannelUrl(event.target.value)}
            placeholder="https://www.youtube.com/@channelname"
            className="w-full rounded-lg border border-zinc-300 bg-white px-4 py-3 text-zinc-900 outline-none transition focus:border-red-500 focus:ring-2 focus:ring-red-100"
            required
          />
        </div>

        <button
          type="submit"
          disabled={loading || !channelUrl.trim()}
          className="inline-flex items-center justify-center rounded-lg bg-red-600 px-5 py-3 text-sm font-medium text-white transition hover:bg-red-700 disabled:cursor-not-allowed disabled:bg-zinc-300"
        >
          {loading ? "Processing..." : "Download All"}
        </button>
      </form>

      {loading && progress.phase !== "idle" && (
        <section className="space-y-3 rounded-lg border border-zinc-200 bg-white p-4">
          <div className="flex items-center justify-between text-sm text-zinc-700">
            <span>
              {progress.phase === "listing" && "Finding channel videos..."}
              {progress.phase === "folder" && "Choose a folder to save JSON files..."}
              {progress.phase === "processing" &&
                `Processing video ${Math.min(progress.processedVideos + 1, progress.totalVideos)} of ${progress.totalVideos}`}
              {progress.phase === "complete" && "Export complete"}
            </span>
            {progress.totalVideos > 0 && progress.phase !== "folder" && (
              <span>{progressPercent}%</span>
            )}
          </div>

          {progress.totalVideos > 0 && progress.phase !== "folder" && (
            <div className="h-2 overflow-hidden rounded-full bg-zinc-100">
              <div
                className="h-full rounded-full bg-red-600 transition-all duration-300"
                style={{ width: `${progressPercent}%` }}
              />
            </div>
          )}

          {progress.currentTitle && (
            <p className="truncate text-sm text-zinc-500">
              Current: {progress.currentTitle}
            </p>
          )}

          <div className="grid grid-cols-3 gap-3 text-center text-sm">
            <div className="rounded-md bg-zinc-50 px-3 py-2">
              <p className="font-medium text-zinc-900">
                {progress.totalVideos || "—"}
              </p>
              <p className="text-zinc-500">Found</p>
            </div>
            <div className="rounded-md bg-zinc-50 px-3 py-2">
              <p className="font-medium text-zinc-900">{progress.savedCount}</p>
              <p className="text-zinc-500">Saved</p>
            </div>
            <div className="rounded-md bg-zinc-50 px-3 py-2">
              <p className="font-medium text-zinc-900">
                {progress.skippedCount}
              </p>
              <p className="text-zinc-500">Skipped</p>
            </div>
          </div>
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
    </>
  );
}
